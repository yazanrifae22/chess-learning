"""Verify analysis joins and report review flags, not automatic lesson grading."""
from collections import Counter
from engine import DATA, NAME, key, targets
from datetime import datetime
import chess
import json

graph = json.loads((DATA/"graph.json").read_text(encoding="utf-8"))["nodes"]
cache = json.loads((DATA/"engine.json").read_text(encoding="utf-8"))
required = targets(graph,"all")
for fen,moves in targets(graph,"polerio").items():
    required.setdefault(fen,set()).update(moves)
flags = Counter()
for fen, moves in required.items():
    data = cache[fen]
    board = chess.Board(fen + " 0 1")
    assert board.is_valid() and key(board) == fen
    assert data["engine"] == NAME and data["version"] == 1
    assert datetime.fromisoformat(data["date"]).tzinfo
    assert data["result"] == board.result()
    if board.is_game_over():
        assert not data["lines"] and not moves
        flags["terminal"] += 1
        continue
    lines = data["lines"]
    flags[f'depth {data["depth"]}'] += 1
    flags["unstable"] += data["stable"] is False
    assert len({x["uci"] for x in lines}) == len(lines)
    assert moves <= {x["uci"] for x in lines}
    assert sum(not x["restricted"] for x in lines) == min(data["budget"]["pv"],board.legal_moves.count())
    for row in lines:
        assert row["depth"] >= data["depth"] > 0 and row["nodes"] > 0 and row["seconds"] >= 0
        assert (row["cp"] is None) != (row["mate"] is None)
        assert row["uci"] == row["pv"][0] and row["san"] == board.san(board.parse_uci(row["uci"]))
        test = board.copy()
        for uci in row["pv"]:
            test.push_uci(uci)
        if row["cp"] is not None and lines[0]["cp"] is not None:
            loss = max(0,(lines[0]["cp"]-row["cp"])*(1 if board.turn else -1))
            assert row["loss"] == loss
            flags["stored moves losing >=100 cp"] += row["uci"] in moves and loss >= 100
        else:
            assert row["loss"] is None
print(len(required), "positions checked", flags)
