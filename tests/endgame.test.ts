import { expect, test } from 'vitest'
import { bookKey, inCheck, legalMoves, parseFen, play, uci } from '../src/chess/board.ts'
import { choose } from '../src/chess/player.ts'
import { scoreMoves } from '../src/chess/search.ts'

test.each(['8/8/8/4k3/8/8/8/R3K3 w - - 0 1', '8/8/8/4k3/8/8/8/Q3K3 w - - 0 1'])('the bot wins against a lone king: %s', (fen) => {
  let p = parseFen(fen)
  for (let ply = 0; ply < 100 && legalMoves(p).length; ply++) {
    // The lone king runs for the middle.
    const text = p.turn === 1 ? choose(bookKey(p), {}).uci : uci(scoreMoves(p, 2).reduce((a, b) => (b.score > a.score ? b : a)).move)
    p = play(p, legalMoves(p).find((m) => uci(m) === text)!)
  }
  expect(legalMoves(p)).toHaveLength(0)
  expect(inCheck(p)).toBe(true)
}, 60_000)
