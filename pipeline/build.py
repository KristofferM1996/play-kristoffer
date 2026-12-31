"""Turns my games into the opening book, and into examples of moves I made outside it.

Only rapid games from 2021 are used. Older games and blitz are played at another level.
"""

import io
import json
import sys
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from pathlib import Path

import chess
import chess.pgn

ROOT = Path(__file__).parent.parent
BOOK_PLIES = 40
MIN_VISITS = 3
TREE_PLIES = 7  # how deep the map of openings goes
TREE_GAMES = 15  # and how many games a line needs to be on it
TEST_GAMES = 500  # the newest games are kept away from the training


def usable(game: dict) -> bool:
    return (
        game["rules"] == "chess"
        and game["time_class"] == "rapid"
        and game["rated"]
        and "pgn" in game
        and game["end_time"] >= 1609459200  # 1 January 2021
    )


def read_game(game: dict, player: str) -> dict | None:
    """My colour, my points (1, 0.5 or 0) and every position where I moved. No names are kept."""
    white = game["white"]["username"].lower() == player.lower()
    parsed = chess.pgn.read_game(io.StringIO(game["pgn"]))
    if parsed is None or parsed.errors:
        return None
    points = {"1-0": 1.0, "0-1": 0.0, "1/2-1/2": 0.5}.get(parsed.headers.get("Result"))
    if points is None:
        return None
    turns = []
    board = chess.Board()
    before: list[chess.Move] = []
    captured = None  # where the opponent just took something
    for ply, move in enumerate(parsed.mainline_moves()):
        if board.turn == white:
            turns.append(
                {
                    "ply": ply,
                    "key": board.epd(),
                    "move": move.uci(),
                    "previous": before[-2].uci() if ply >= 2 else None,
                    "last": before[-1].uci() if ply else None,
                    "captured": captured,
                }
            )
        captured = board.is_capture(move)
        board.push(move)
        before.append(move)
    mate = None
    if board.is_checkmate() and board.turn != white:
        piece = board.piece_at(before[-1].to_square)
        mate = {
            "king": chess.square_name(board.king(board.turn)),
            "piece": chess.piece_name(piece.piece_type),
        }
    return {
        "white": white,
        "points": points if white else 1 - points,
        "turns": turns,
        "opening": opening(parsed.headers.get("ECOUrl", "")),
        "mate": mate,
        "line": [m.uci() for m in before[:TREE_PLIES]],
        "moves": [m.uci() for m in before] if mate else None,
    }


# The family of the opening, from the address of Chess.com's page about it.
FAMILIES = {
    "Giuoco-Piano": "Italian Game",
    "Italian-Game": "Italian Game",
    "Scotch-Game": "Scotch Game",
    "Ruy-Lopez": "Ruy Lopez",
    "Bishops-Opening": "Bishop's Opening",
    "Vienna-Game": "Vienna Game",
    "Englund-Gambit": "Englund Gambit",
    "Indian-Game": "Indian Game",
    "Modern-Defense": "Modern Defense",
}


def opening(url: str) -> str | None:
    name = url.rsplit("/", 1)[-1]
    return next((family for start, family in FAMILIES.items() if name.startswith(start)), None)


def build_tree(games: list[dict]) -> dict:
    """The first moves of all my games, for the map of openings: line, games and points."""
    tree = {}
    for colour, white in (("white", True), ("black", False)):
        seen: dict[str, list] = {}
        for game in games:
            if game["white"] != white:
                continue
            for length in range(1, len(game["line"]) + 1):
                node = seen.setdefault(" ".join(game["line"][:length]), [0, 0.0])
                node[0] += 1
                node[1] += game["points"]
        tree[colour] = [[line, n, points] for line, (n, points) in seen.items() if n >= TREE_GAMES]
        tree[colour].sort(key=lambda node: (-node[1], node[0]))
    return tree


def build_facts(games: list[dict]) -> dict:
    """Things about my chess for the page. Only totals, except the moves of my fastest checkmate."""
    openings = []
    for family in sorted(set(FAMILIES.values())):
        for white in (True, False):
            points = [g["points"] for g in games if g["opening"] == family and g["white"] == white]
            if len(points) >= 100:
                score = round(sum(points) / len(points), 3)
                openings.append({"name": family, "white": white, "games": len(points), "score": score})
    mates = [g for g in games if g["mate"]]
    fastest = min(mates, key=lambda g: len(g["moves"]))
    return {
        "openings": sorted(openings, key=lambda o: -o["score"]),
        "mates": len(mates),
        "mateSquares": dict(Counter(g["mate"]["king"] for g in mates).most_common()),
        "matePieces": dict(Counter(g["mate"]["piece"] for g in mates).most_common()),
        "fastest": {"white": fastest["white"], "moves": fastest["moves"]},
    }


def build_book(games: list[dict]) -> dict:
    """Every position I have met often: my moves, how often, and my points from there."""
    seen: dict[str, dict] = {}
    for game in games:
        visited = set()
        for turn in game["turns"]:
            if turn["ply"] >= BOOK_PLIES or turn["key"] in visited:
                continue  # a repeated position counts once per game
            visited.add(turn["key"])
            entry = seen.setdefault(turn["key"], {"moves": {}, "points": 0.0})
            entry["moves"][turn["move"]] = entry["moves"].get(turn["move"], 0) + 1
            entry["points"] += game["points"]
    return {
        key: {"moves": dict(sorted(e["moves"].items(), key=lambda m: -m[1])), "points": e["points"]}
        for key, e in seen.items()
        if sum(e["moves"].values()) >= MIN_VISITS
    }


def examples(games: list[dict], book: dict) -> list[list]:
    """Every position outside the book, with the move I chose. As short lists, because there are many."""
    return [
        [t["key"], t["move"], t["previous"], t["last"], t["captured"]]
        for game in games
        for t in game["turns"]
        if t["ply"] >= 2 and t["key"] not in book
    ]


def save(path: Path, data: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8", newline="\n")


def main(player: str) -> None:
    raw = []
    for path in (ROOT / "raw").glob("20*.json"):
        raw += [g for g in json.loads(path.read_text(encoding="utf-8")) if usable(g)]
    raw.sort(key=lambda g: g["end_time"])
    with ProcessPoolExecutor() as pool:
        games = [g for g in pool.map(partial(read_game, player=player), raw, chunksize=100) if g]
    train, test = games[:-TEST_GAMES], games[-TEST_GAMES:]

    # The measurement uses a book that has not seen the test games. The website uses all games.
    old_book = build_book(train)
    save(ROOT / "raw/train.json", examples(train, old_book))
    save(ROOT / "raw/test.json", examples(test, old_book))
    save(ROOT / "raw/book-before-test.json", old_book)

    record = {}
    for colour, white in (("white", True), ("black", False)):
        points = [g["points"] for g in games if g["white"] == white]
        record[colour] = {str(p): points.count(p) for p in (1.0, 0.5, 0.0)}
    book = build_book(games)
    save(ROOT / "src/data/book.json", {"games": len(games), "record": record, "positions": book})
    save(ROOT / "src/data/tree.json", build_tree(games))
    save(ROOT / "src/data/facts.json", build_facts(games))
    known = [t["key"] in old_book for g in test for t in g["turns"]]
    print(f"{len(games)} games ({len(raw) - len(games)} unreadable), {len(book)} positions in the book")
    print(f"In the test games, {sum(known)} of my {len(known)} moves were in the book")


if __name__ == "__main__":
    main(sys.argv[1])
