# Play Kristoffer

[![Tests](https://github.com/KristofferM1996/play-kristoffer/actions/workflows/tests.yml/badge.svg)](https://github.com/KristofferM1996/play-kristoffer/actions/workflows/tests.yml)

**A chess bot that plays like me. It learned from 5,967 of my own games on Chess.com.**

## [Play it in your browser](https://kristofferm1996.github.io/play-kristoffer/)

![The bot shows the moves it considers as arrows](docs/screenshot.png)

On the page you can:

- **Play me.** After each move the bot shows what it considered, as arrows on the board and in words: "I have been here 1,193 times, and scored 44%." After the game it tells you where you left the positions I know, and shows the move that cost the most on the board. You can step through the game, and copy it to Chess.com or Lichess.
- **Guess my move.** Five positions from my real games, three moves to choose from, and the bot guesses against you. Afterwards you see why I probably chose my move, and what the chess engine preferred. It takes a minute, and you do not need to know chess.
- **Explore my openings.** A map of my games, move by move, coloured by how well they go. Pick a position and play on from it.
- **See how to beat me.** My games show which opening I handle worst.

`TypeScript` · `React` · `Vite` · `Python` · `GitHub Actions`

The chess engine and the model run in the browser, beside the page in a Web Worker, so there is no server and the page never freezes.

```mermaid
flowchart LR
    api[Chess.com's public API] -->|Python| games[My games]
    games --> book[Opening book<br>1,705 positions]
    games --> model[Model of my habits<br>152,686 moves]
    games --> facts[Map, facts and quiz]
    book --> page[Page in the browser<br>React, TypeScript]
    model --> page
    facts --> page
```

## How it chooses a move

1. **If I have had the position at least three times**, it picks one of the moves I played, as often as I played it. If I answered with Nc6 in 94% of those games, so does the bot.
2. **Otherwise it guesses.** A small chess engine looks two moves ahead and scores every legal move. The model then weighs that score against my habits: where I like to put each piece, how I answer a capture, whether I notice that a piece is attacked.
3. **Against a lone king** it looks further ahead and does not guess, so it can finish the game. It also remembers the positions so far, so it does not go round in circles until the game is a draw.

It plays my inaccuracies on purpose. The best move is often not the one I would find.

## How much is it like me?

I kept my newest 500 games away from the training, and let the bot guess 13,487 of my moves in them. None of the positions were in its opening book.

| What it looks at | Guessed my move | My move in its top 3 |
|---|---|---|
| Any legal move | 7% | 18% |
| Only how good the move is | 34% | 57% |
| **How good it is, and my habits** | **42%** | **69%** |

The first version had 17 weights and learned from 5,000 moves. On a smaller test, its habits added only one point over how good the move is. This version has more habits and uses every move I have, and they add eight.

5.6% of my real moves lost two pawns or more, and 5.9% of the bot's. Both are measured with the bot's own engine, so they show that the two are similar, not how strong either is.

The table shows the bot's first guess. When it plays, it draws from its chances, so that it is not the same game every time. Then it picks exactly my move 29% of the time.

## Try it

You need Node.js 22.22 or newer.

```
git clone https://github.com/KristofferM1996/play-kristoffer.git
cd play-kristoffer
npm install
npm run dev
```

### Make one of yourself

You also need Python 3.12 or newer, and quite a few rapid games on Chess.com.

```
python -m pip install -r requirements.txt
python pipeline/fetch.py your-username
python pipeline/build.py your-username
npm run train
npm run quiz
```

Training takes about a minute with 6,000 games, and needs Node.js 24 or newer. The texts on the page are about me, so change those too.

## Choices worth explaining

- **The training uses the same code as the website.** If the two calculated a move differently, the measurement would be about another bot than the one you play.
- **The test games are newer than the training games, and the book used in the test has not seen them.** Otherwise the bot would only be remembering.
- **Only rapid games from 2021.** I played worse in 2014, and blitz is a different kind of chess.
- **The model only adds numbers.** Each habit, such as "knight to f3", has one weight, and a move gets the sum of its habits. A neural network could guess better, but it would be a much larger download and harder to explain.
- **The newest tenth of the training moves decides how long to train.** Then the model learns again from all of them. The test games are only used at the end, so the result is not tuned to them.
- **The quiz uses the test games.** The habits were not learned from those moves, so the bot is really guessing.
- **I wrote a small engine and did not use Stockfish.** Two moves ahead is close to what I see myself, it takes a few milliseconds, and there is less to download. The move generator is checked against known counts and python-chess.
- **No opponents are included.** The data has no names or dates. The only full game is my fastest checkmate.

## Where to look

| Folder | What it does |
|---|---|
| [`pipeline`](pipeline) | Downloads the games, prepares the data, trains and measures the model |
| [`src/chess`](src/chess) | The rules, the engine, the habits and the choice of move. No dependencies |
| [`src`](src) | The page: the game, the quiz, the map and the facts |
| [`tests`](tests) | Tests of all three |
| [`e2e`](e2e) | Tests of the finished page in a real browser |

## Tests

```
npm run lint
npm test
python -m pytest
npm run build && npm run test:browser
```

The tests count about 350,000 ways to play from four known positions, let the bot play 30 games against itself, make it win against a lone king, and use the page the way a person would. The last ones do that in Chrome, as on a computer and as on a phone. GitHub Actions runs everything on each change, and publishes the page only if all of it passes.

## Limits

- After the opening it knows my habits, not my plans. It does not follow an idea over several moves.
- It is weak in endgames with pawns, because it only looks two moves ahead. It can also not give mate with a bishop and a knight.
- It always finds a mate in one. I do not.
- I do not know its rating, because it has not played on Chess.com.

The code was written with AI coding agents. [MIT licence](LICENSE).
