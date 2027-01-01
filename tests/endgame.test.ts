import { Chess } from 'chess.js'
import { expect, test } from 'vitest'
import { think } from '../src/answer.ts'
import { bookKey, parseFen, uci } from '../src/chess/board.ts'
import { choose } from '../src/chess/player.ts'
import { scoreMoves } from '../src/chess/search.ts'
import { parts } from '../src/notation.ts'

/** The bot has White. The lone king runs for the middle. Ends like a real game, also when a position is repeated. */
function playOut(fen: string): Chess {
  const chess = new Chess(fen)
  const key = () => bookKey(parseFen(chess.fen()))
  const seen = [key()]
  while (!chess.isGameOver()) {
    const move = chess.turn() === 'w'
      ? choose(chess.fen(), { seen }).uci
      : uci(scoreMoves(parseFen(chess.fen()), 2).reduce((a, b) => (b.score > a.score ? b : a)).move)
    chess.move(parts(move))
    seen.push(key())
  }
  return chess
}

test.each([
  ['a queen', '8/1k6/8/8/8/8/6K1/7Q w - - 0 1'], // was a draw by repetition
  ['a queen', '8/8/8/4k3/8/8/8/Q3K3 w - - 0 1'],
  ['a rook', '8/8/8/8/3k4/8/8/3K3R w - - 0 1'], // was a draw by repetition
  ['a rook', '8/8/8/4k3/8/8/8/R3K3 w - - 0 1'],
  ['two bishops', '8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1'],
  ['a pawn', '8/8/8/8/4k3/8/P7/4K3 w - - 0 1'],
])('the bot wins with %s against a lone king: %s', (_, fen) => {
  expect(playOut(fen).isCheckmate()).toBe(true)
}, 60_000)

test('the bot is told which positions have been before', () => {
  expect(think(['d4', 'd5'], 0)).toMatchObject({ ply: 2, known: { visits: expect.any(Number) } })
})
