"""Downloads my public games from Chess.com, one month at a time. Finished months are only read once."""

import json
import sys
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


def fetch(player: str) -> None:
    RAW.mkdir(exist_ok=True)
    this_month = datetime.now(UTC).strftime("%Y-%m")
    for url in get(f"{API}/{player.lower()}/games/archives")["archives"]:
        month = "-".join(url.split("/")[-2:])
        path = RAW / f"{month}.json"
        if path.exists() and month < this_month:
            continue
        games = get(url)["games"]
        # The month may have grown since it was saved, so the file is only final when the month is over.
        path.write_text(json.dumps(games), encoding="utf-8")
        print(month, len(games))


if __name__ == "__main__":
    fetch(sys.argv[1])
