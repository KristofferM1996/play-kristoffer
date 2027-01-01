import json
import os
from datetime import UTC, datetime
from pathlib import Path

import chess
import pytest

from pipeline import fetch
from pipeline.build import build_book, build_facts, build_tree, examples, opening, read_game, usable

ROOT = Path(__file__).parent.parent


def game(moves: str, result: str = "1-0", white: str = "Me", black: str = "Made Up") -> dict:
    return {
        "rules": "chess",
        "time_class": "rapid",
        "rated": True,
        "end_time": 1700000000,
        "white": {"username": white},
        "black": {"username": black},
        "pgn": f'[Result "{result}"]\n\n{moves} {result}\n',
    }


def test_points_are_seen_from_my_side():
    assert read_game(game("1. e4 e5"), "me")["points"] == 1
    assert read_game(game("1. e4 e5", white="Made Up", black="ME"), "me")["points"] == 0
    assert read_game(game("1. e4 e5", "1/2-1/2"), "me")["points"] == 0.5


def test_games_by_others_are_left_out():
    assert read_game(game("1. e4 e5"), "misspelled") is None


def test_the_piece_that_gives_mate_is_not_always_the_one_that_moved():
    # Edward Lasker against Thomas, 1912. He could castle, and then the rook gives mate.
    edward = (
        "1. d4 e6 2. Nf3 f5 3. Nc3 Nf6 4. Bg5 Be7 5. Bxf6 Bxf6 6. e4 fxe4 7. Nxe4 b6 8. Ne5 O-O "
        "9. Bd3 Bb7 10. Qh5 Qe7 11. Qxh7+ Kxh7 12. Nxf6+ Kh6 13. Neg4+ Kg5 14. h4+ Kf4 15. g3+ Kf3 "
        "16. Be2+ Kg2 17. Rh2+ Kg1 18. O-O-O#"
    )
    assert read_game(game(edward), "me")["mate"] == {"king": "g1", "piece": "rook"}


@pytest.mark.parametrize(
    "page, family",
    [
        ("Giuoco-Piano-Game-Main-Line", "Italian Game"),
        ("Ruy-Lopez-Opening-Cozio-Defense", "Ruy Lopez"),
        ("Kings-Gambit-Declined-Queens-Knight-Defense", "King's Gambit"),
        ("Queens-Pawn-Opening-Accelerated-London-System-2...d5", "London System"),
        ("Scotch-Game-3...exd4-4.Nxd4", "Scotch Game"),
        ("Undefined", None),
        ("", None),
    ],
)
def test_the_family_of_an_opening(page, family):
    assert opening(f"https://www.chess.com/openings/{page}") == family


def test_a_month_that_was_saved_too_early_is_read_again(tmp_path, monkeypatch):
    games = [1]
    month = f"{fetch.API}/me/games/2026/12"
    monkeypatch.setattr(fetch, "RAW", tmp_path)
    monkeypatch.setattr(
        fetch, "get", lambda url: {"archives": [month]} if url.endswith("archives") else {"games": games}
    )

    def saved_on(year, month, day):
        fetch.fetch("me")
        time = datetime(year, month, day, tzinfo=UTC).timestamp()
        os.utime(tmp_path / "2026-12.json", (time, time))
        return json.loads((tmp_path / "2026-12.json").read_text())

    assert saved_on(2026, 12, 30) == [1]
    games.append(2)
    assert saved_on(2027, 1, 2) == [1, 2]
    games.append(3)
    assert saved_on(2027, 1, 3) == [1, 2]  # the month was over, so it is not read again


def test_facts_without_checkmates():
    facts = build_facts([read_game(game("1. e4 e5"), "me")])
    assert facts["mates"] == 0 and facts["fastest"] is None and facts["openings"] == []


def test_broken_and_unfinished_games_are_left_out():
    assert read_game(game("1. e4 Ke4"), "me") is None
    assert read_game(game("1. e4 e5", "*"), "me") is None


def test_only_rated_rapid_from_2021():
    assert usable(game("1. e4"))
    assert not usable(game("1. e4") | {"time_class": "blitz"})
    assert not usable(game("1. e4") | {"rules": "chess960"})
    assert not usable(game("1. e4") | {"end_time": 1500000000})


def test_the_book_has_my_moves_only_and_needs_three_visits():
    games = [read_game(game("1. d4 d5 2. c4", r), "me") for r in ("1-0", "0-1", "1/2-1/2")]
    book = build_book(games)
    start = chess.Board().epd()
    assert book[start] == {"moves": {"d2d4": 3}, "points": 1.5}
    assert len(book) == 2  # my first and second move, not Black's
    assert build_book(games[:2]) == {}


def test_a_repeated_position_counts_once_per_game():
    shuffle = "1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8"
    book = build_book([read_game(game(shuffle), "me")] * 3)
    assert book[chess.Board().epd()]["moves"] == {"g1f3": 3}


def test_examples_show_the_position_before_my_move():
    one = read_game(game("1. e4 d5 2. exd5 Qxd5 3. Nc3"), "me")
    found = examples([one], {})
    assert [e[1:] for e in found] == [
        ["e4d5", "e2e4", "d7d5", False],
        ["b1c3", "e4d5", "d8d5", True],
    ]


def test_facts_have_the_checkmates_i_gave_and_not_those_i_got():
    mine = read_game(game("1. f3 e5 2. g4 Qh4#", "0-1", white="Made Up", black="Me"), "me")
    theirs = read_game(game("1. f3 e5 2. g4 Qh4#", "0-1"), "me")
    facts = build_facts([mine, theirs])
    assert facts["mates"] == 1
    assert facts["mateSquares"] == {"e1": 1} and facts["matePieces"] == {"queen": 1}
    assert facts["fastest"]["moves"][-1] == "d8h4"


def test_the_published_book_is_legal_and_has_no_names():
    book = json.loads((ROOT / "src/data/book.json").read_text(encoding="utf-8"))
    facts = json.loads((ROOT / "src/data/facts.json").read_text(encoding="utf-8"))
    assert set(book) == {"positions"}
    assert sum(sum(r.values()) for r in facts["record"].values()) == facts["games"]
    for key, entry in book["positions"].items():
        board = chess.Board()
        board.set_epd(key)
        assert set(entry) == {"moves", "points"}
        assert all(chess.Move.from_uci(m) in board.legal_moves for m in entry["moves"])


def test_the_map_counts_lines_by_colour():
    games = [read_game(game("1. d4 d5 2. c4", r), "me") for r in ["1-0"] * 10 + ["0-1"] * 5]
    tree = build_tree(games)
    assert tree["white"] == [["d2d4", 15, 10.0], ["d2d4 d7d5", 15, 10.0], ["d2d4 d7d5 c2c4", 15, 10.0]]
    assert tree["black"] == []
