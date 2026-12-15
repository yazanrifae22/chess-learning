"""Reproduce the Naqla Stockfish data from data/graph.json. See ENGINE_ANALYSIS_REPORT.md."""
import argparse
import concurrent.futures
import datetime
import json
import threading
from pathlib import Path
import chess
import chess.engine

DATA = Path(__file__).resolve().parents[1] / "data"
NAME = "Stockfish 18"
LOCAL = threading.local()
ENGINES = []


def key(board):
    return board.epd()


def targets(graph, scope):
    selected = {}
    if scope == "review":
        import re
        courses=json.loads(re.sub(r"^.*?=\s*", "", (DATA/"library.js").read_text(encoding="utf-8"), count=1).strip().rstrip(";"))
        for ci,limit in {0:15,11:8,12:7,13:8,14:6,7:8,15:8,16:12,17:8,18:8}.items():
            b=chess.Board()
            for san in courses[ci]["lines"][0]["moves"][:limit]:
                selected[key(b)]=set(graph[key(b)]["moves"])
                b.push_san(san)
        baseline=json.loads((DATA/"engine.json").read_text())
        for fen,moves in targets(graph,"fried").items():
            record=baseline[fen]
            if record["depth"]<20 and record["depth"]>=16 and any(
                m["uci"] in moves and (m["mate"] is not None or (m["loss"] or 0)>=100)
                for m in record["lines"]):
                selected[fen]=moves
        return selected
    if scope in ("traps","forks"):
        import re
        cards=json.loads(re.sub(r"^.*?=\s*", "", (DATA/(scope+".js")).read_text(encoding="utf-8"), count=1).strip().rstrip(";"))
        for t in cards:
            board=chess.Board()
            for san in t["setup"][:-1]:
                board.push_san(san)
            for san in [t["setup"][-1],t["mistake"],t["answer"]]:
                selected.setdefault(key(board),set()).add(board.push_san(san).uci())
            selected.setdefault(key(board),set())
        return selected
    if scope in ("polerio","critical"):
        for tail in ["Nd3 Qxe2+ Kxe2", "O-O", "Nd3"]:
            board = chess.Board()
            for ply, san in enumerate(("e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ Bd7 "
                                       "Qe2 Be7 Nf3 Nxd5 Bxd7+ Qxd7 Nxe5 Qe6 " + tail).split()):
                fen = key(board)
                move = board.parse_san(san)
                if ply >= 9:
                    selected.setdefault(fen, set(graph.get(fen, {}).get("moves", {}))).add(move.uci())
                board.push(move)
            selected.setdefault(key(board), set(graph.get(key(board), {}).get("moves", {})))
        if scope == "critical":
            return {k:v for k,v in selected.items() if k.startswith(("r3k2r/ppp1bppp/4q3", "r2qk2r/pppbbppp/8/nB1np3"))}
        return dict(reversed(selected.items()))
    for fen, node in graph.items():
        moves = node.get("moves", {})
        if scope == "all" or any(c == 0 for edge in moves.values() for c, *_ in edge["lines"]) or any(
                c == 0 for c, _ in node.get("ends", [])):
            selected[fen] = set(moves)
    return selected


def search(engine, board, args, forced=None):
    count = 1 if forced else min(args.pv, board.legal_moves.count())
    batches = {}
    limit = chess.engine.Limit(depth=args.depth, nodes=args.nodes, time=args.seconds)
    with engine.analysis(board, limit, multipv=count, game=object(),
                         root_moves=[forced] if forced else None) as stream:
        for info in stream:
            if not info.get("pv") or "score" not in info or info.get("upperbound") or info.get("lowerbound"):
                continue
            batches.setdefault(info["depth"], {})[info["multipv"]] = info
    valid = [d for d, group in batches.items() if len(group) == count and
             len({x["pv"][0] for x in group.values()}) == count]
    if not valid:
        raise ValueError(f"No full MultiPV iteration at {board.fen()}, raise budget")
    d = max(valid)
    rows = []
    for rank in range(1, count+1):
        info = batches[d][rank]
        score = info["score"].white()
        move = info["pv"][0]
        earlier = batches.get(d-2, {}).get(rank)
        stable = None
        if earlier:
            before = earlier["score"].white()
            stable = earlier["pv"][0] == move and (
                before.mate() == score.mate() if score.is_mate() or before.is_mate()
                else abs(before.score()-score.score()) <= 30)
        rows.append(dict(uci=move.uci(), san=board.san(move), cp=score.score(), mate=score.mate(),
                         pv=[m.uci() for m in info["pv"]], depth=d, stable=stable,
                         nodes=info["nodes"], seconds=info["time"], restricted=bool(forced)))
    return rows


def analyse(item, args):
    fen, required = item
    board = chess.Board(fen + " 0 1")
    if not board.is_valid() or key(board) != fen:
        raise ValueError(fen)
    if not hasattr(LOCAL, "engine"):
        engine = LOCAL.engine = chess.engine.SimpleEngine.popen_uci(str(args.engine.resolve()))
        ENGINES.append(engine)
        if engine.id["name"] != NAME:
            raise ValueError(engine.id)
        engine.configure({"Threads": 1, "Hash": 32})
    engine = LOCAL.engine
    rows = [] if board.is_game_over() else search(engine, board, args)
    nodes = max((x["nodes"] for x in rows), default=0)
    seconds = max((x["seconds"] for x in rows), default=0)
    for uci in sorted(required.difference(x["uci"] for x in rows)):
        extra, = search(engine, board, args, board.parse_uci(uci))
        nodes += extra["nodes"]
        seconds += extra["seconds"]
        rows.append(extra)
    for line in rows:
        cp, top = line["cp"], rows[0]["cp"]
        difference = None if cp is None or top is None else (top-cp)*(1 if board.turn else -1)
        line["loss"] = None if difference is None else max(0, difference)
        if difference is not None and difference < 0:
            rows[0]["stable"] = False
    return fen, dict(version=1, engine=NAME, depth=min((x["depth"] for x in rows), default=0),
                     nodes=nodes, seconds=round(seconds, 3), date=datetime.datetime.now(datetime.UTC).isoformat(),
                     stable=rows[0]["stable"] if rows else None, lines=rows, result=board.result(),
                     budget=dict(depth=args.depth, nodes=args.nodes, seconds=args.seconds, pv=args.pv))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("engine", type=Path)
    parser.add_argument("--scope", choices=["polerio","fried","all","critical","traps","forks","review"], default="polerio")
    parser.add_argument("--depth", type=int, default=20)
    parser.add_argument("--pv", type=int, choices=[3,4,5], default=3)
    parser.add_argument("--workers", type=int, default=1)
    parser.add_argument("--nodes", type=int)
    parser.add_argument("--seconds", type=float)
    parser.add_argument("--output", type=Path, default=DATA/"engine.json")
    parser.add_argument("--unstable", action="store_true")
    args = parser.parse_args()
    graph = json.loads((DATA/"graph.json").read_text(encoding="utf-8"))["nodes"]
    cache = json.loads(args.output.read_text()) if args.output.exists() else {}
    todo = []
    for fen, moves in targets(graph, args.scope).items():
        old = cache.get(fen)
        if args.unstable and old and old["stable"]:
            continue
        if old and old["engine"] == NAME and old["version"] == 1 and old["budget"]["pv"] >= args.pv:
            covered = {x["uci"] for x in old["lines"]}
            if moves <= covered and (old["depth"] >= args.depth or old["result"] != "*"):
                continue
        todo.append((fen, moves))
    print(len(todo), "to analyse", flush=True)
    try:
        with concurrent.futures.ThreadPoolExecutor(args.workers) as pool:
            for n, (fen, record) in enumerate(pool.map(lambda task: analyse(task, args), todo, buffersize=args.workers*2), 1):
                if record["depth"] >= cache.get(fen, {}).get("depth", 0):
                    cache[fen] = record
                if n % (1 if args.scope == "polerio" else 200) == 0 or n == len(todo):
                    tmp = args.output.with_suffix(".tmp")
                    tmp.write_text(json.dumps(cache, separators=(",",":")), encoding="utf-8")
                    tmp.replace(args.output)
                    print(n, record["depth"], fen, flush=True)
    finally:
        for engine in ENGINES:
            engine.quit()


if __name__ == "__main__":
    main()

