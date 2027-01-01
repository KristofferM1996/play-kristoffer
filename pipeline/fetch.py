"""Downloads my public games from Chess.com, one month at a time. Finished months are only read once."""

import argparse
import json
import time
import urllib.error
import urllib.request
from datetime import UTC, datetime
from pathlib import Path

API = "https://api.chess.com/pub/player"
RAW = Path(__file__).parent.parent / "raw"


def get(url: str, tries: int = 4) -> dict:
    request = urllib.request.Request(url, headers={"User-Agent": "play-kristoffer (hobby project)"})
    for attempt in range(1, tries + 1):
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            # Only "too many requests" and server errors can go away by themselves.
            if attempt == tries or (error.code != 429 and error.code < 500):
                raise
        except (urllib.error.URLError, TimeoutError):
            if attempt == tries:
                raise
        time.sleep(10 * attempt)
    raise AssertionError("unreachable")


def finished(path: Path, month: str) -> bool:
    """Was the file saved after the month was over? If not, games may be missing from it."""
    if not path.exists():
        return False
    return datetime.fromtimestamp(path.stat().st_mtime, UTC).strftime("%Y-%m") > month


def fetch(player: str) -> None:
    RAW.mkdir(exist_ok=True)
    for url in get(f"{API}/{player.lower()}/games/archives")["archives"]:
        month = "-".join(url.split("/")[-2:])
        path = RAW / f"{month}.json"
        if finished(path, month):
            continue
        games = get(url)["games"]
        # Written beside the old file first, so a stop halfway does not leave half a file.
        new = path.with_suffix(".new")
        new.write_text(json.dumps(games), encoding="utf-8")
        new.replace(path)
        print(month, len(games))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("player", help="username on Chess.com")
    fetch(parser.parse_args().player)
