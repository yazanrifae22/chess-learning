"""Reproduce the November 2026 opening sample. Python 3.14 and chess 1.11.2."""
import hashlib
import json
import re
import sys
from collections import Counter
from compression.zstd import ZstdDecompressor
from pathlib import Path
from urllib.request import Request, urlopen

import chess

SOURCE = "https://database.lichess.org/standard/lichess_db_standard_rated_2026-11.pgn.zst"
DIGESTS = [
    "025A9108CF3A392FB36FE2AAA1BCEF0A6C94FF8F81692FAE9780257A37E357F3",
    "2EE6131F06CC6D1A8471A441DBB70F20B7D2FEFAB7358FC2FA52D79EDA57B322",
    "629529910D8EB9A181A93051C0D30E7E63CE81FF92FFB5BF953B679CFE911619",
    "DD1149155DFF53A2B3868E7DB7D310DA276C0D0465DA519B59E923CC794D0D87",
    "565C0C24449D46375D36B19A79FB2DF7013437DCBD604DBA2B5A375364D8A91A",
    "898D5E3E347A35928040004C64E3CE67B0545C2FDBC249E6FF057D93896840E8",
    "31F28D643A6F7F5CFCA273DA2E5650EC87394F7F192F67FA2F5EB385BA174FB2",
]
OUTPUT = Path(__file__).resolve().parents[1] / "data"
CACHE = Path(sys.argv[1]) if len(sys.argv)>1 else OUTPUT.parents[1] / "build"


def records(offset, digest):
    path = CACHE / f"nov-{offset}.bin"
    if path.exists():
        block = path.read_bytes()
    else:
        start = offset * 10**9
        span = f"{start}-{start+9_999_999}"
        with urlopen(Request(SOURCE, headers={"Range":"bytes="+span}), timeout=90) as r:
            if r.status != 206 or r.headers["Content-Range"] != f"bytes {span}/30885485643":
                raise ValueError("Unexpected archive range")
            block = r.read(10_000_000)
    if hashlib.sha256(block).hexdigest().upper() != digest:
        raise ValueError("Unexpected sample hash")
    if not path.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        path.write_bytes(block)
    marker = bytes.fromhex("502a4d1804000000")
    block = block[block.index(marker):]
    decoded = bytearray()
    while block.startswith(marker):
        frame = ZstdDecompressor()
        chunk = frame.decompress(block[12:])
        if not frame.eof:
            break
        decoded.extend(chunk)
        block = frame.unused_data
    if not decoded:
        raise ValueError("No complete frames")
    # Ignore partial games at both ends, including possible split Unicode characters.
    decoded = decoded[decoded.index(b'[Event "'):decoded.rindex(b'[Event "')]
    yield from re.split(r'(?=^\[Event ")', decoded.decode("utf8"), flags=re.M)


def counts():
    return dict(white=0, draws=0, black=0, sample=0)


nodes = json.loads((OUTPUT/"graph.json").read_text(encoding="utf8"))["nodes"]
data, legal, seen, speeds, dates = {}, {}, set(), Counter(), Counter()
invalid = 0
for i, digest in enumerate(DIGESTS):
    for record in records(i*5, digest):
        event = re.match(r'^\[Event "Rated (Blitz|Rapid|Classical) ', record)
        if not event:
            continue
        headers, _, body = record.partition("\n\n")
        h = dict(re.findall(r'^\[(\w+) "([^"]*)"\]', headers, re.M))
        speed = event[1].lower()
        result = {"1-0":"white","0-1":"black","1/2-1/2":"draws"}.get(h.get("Result"))
        if not result or "FEN" in h or not body.startswith("1. ") or body.split()[-1]!=h["Result"]:
            continue
        if not all(h.get(c+"Elo","").isdigit() for c in ("White","Black")):
            continue
        if h["Site"] in seen:
            raise ValueError("Duplicate game")
        seen.add(h["Site"])
        fen = chess.STARTING_FEN.rsplit(" ",2)[0]
        visited, moves = set(), []
        body = re.sub(r"\{[^}]*\}|\d+\.+|[?!]", "", body)
        for san in body.split()[:-1]:
            if fen not in nodes or fen in visited:
                break
            visited.add(fen)
            if fen not in legal:
                board = chess.Board(fen+" 0 1")
                legal[fen] = {board.san(m):m.uci() for m in board.legal_moves}
            uci = legal[fen].get(san)
            if not uci:
                invalid += 1
                moves.clear()
                break
            rating = int(h["WhiteElo" if fen.split()[1]=="w" else "BlackElo"])
            if rating >= 1000:
                lower = next(x for x in (2500,2200,2000,1800,1600,1400,1200,1000) if x<=rating)
                moves.append((fen,f"{lower}-{speed}",uci,san))
            fen = nodes[fen]["moves"].get(uci,{}).get("next")
        if moves:
            speeds[speed] += 1
            dates[h["UTCDate"]] += 1
        for fen, group, uci, san in moves:
            row = data.setdefault(fen,{}).setdefault(group, dict(**counts(),moves={}))
            edge = row["moves"].setdefault(uci,dict(**counts(),uci=uci,san=san))
            for entry in (row,edge):
                entry[result] += 1
                entry["sample"] += 1

sizes = []
for groups in data.values():
    for row in groups.values():
        sizes.append(row["sample"])
        row["moves"] = sorted(row["moves"].values(),key=lambda m:-m["sample"])
        for move in row["moves"]:
            move["frequency"] = move["sample"]/row["sample"]
        for key in ("sample","white","draws","black"):
            assert row[key]==sum(m[key] for m in row["moves"])
        for entry in [row,*row["moves"]]:
            assert entry["sample"]==entry["white"]+entry["draws"]+entry["black"]
print(speeds, dates, len(seen), invalid, len(data), len(sizes), sum(x>=30 for x in sizes))
if not all(speeds[x] for x in ("blitz","rapid","classical")):
    raise ValueError("Missing speed")
(OUTPUT/"modern.json").write_text(json.dumps(data,separators=(",",":")),encoding="utf8")
