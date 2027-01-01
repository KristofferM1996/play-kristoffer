import { Chess } from 'chess.js'
import { expect, test } from 'vitest'
import { readMove, toPgn } from '../src/notation.ts'

const CASTLE = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'
const BOTH = '4k3/8/8/8/8/2n5/1P1B4/4K3 w - - 0 1' // the pawn and the bishop can both take on c3

test.each([
  [undefined, 'Nf3', 'Nf3'], [undefined, 'nf3', 'Nf3'], [undefined, 'g1f3', 'Nf3'], [undefined, ' E4 ', 'e4'],
  [CASTLE, 'O-O', 'O-O'], [CASTLE, 'o-o', 'O-O'], [CASTLE, '0-0-0', 'O-O-O'],
  [BOTH, 'bxc3', 'bxc3'], [BOTH, 'Bxc3', 'Bxc3'],
  ['8/P6k/8/8/8/8/8/K7 w - - 0 1', 'a8q', 'a8=Q'],
])('in %s, "%s" is read as %s', (fen, typed, san) => {
  expect(readMove(new Chess(fen), typed)).toBe(san)
})

test.each(['--', '', 'Ke2', 'e5', 'hello'])('"%s" is not a move', (typed) => {
  expect(readMove(new Chess(), typed)).toBeNull()
})

test('the PGN can be read again, and says who won', () => {
  const pgn = toPgn(['f3', 'e5', 'g4', 'Qh4#'], 'white', false)
  expect(pgn).toContain('[Result "0-1"]')
  const again = new Chess()
  again.loadPgn(pgn)
  expect(again.history()).toEqual(['f3', 'e5', 'g4', 'Qh4#'])
  expect(toPgn(['e4', 'e5'], 'white', true)).toContain('[Result "0-1"]')
  expect(toPgn(['e4', 'e5'], 'white', false)).toContain('[Result "*"]')
})
