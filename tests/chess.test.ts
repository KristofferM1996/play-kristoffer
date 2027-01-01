import { expect, test } from 'vitest'
import { bookKey, legalMoves, parseFen, play, squareOf, uci, type Position } from '../src/chess/board.ts'
import { choose, thinkAbout } from '../src/chess/player.ts'
import { evaluate, scoreMoves } from '../src/chess/search.ts'
import { chances, groups, habitCount, habits } from '../src/chess/style.ts'
import positions from './positions.json' with { type: 'json' }

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const after = (moves: string, fen = START) =>
  moves.split(' ').filter(Boolean).reduce((p, text) => play(p, legalMoves(p).find((m) => uci(m) === text)!), parseFen(fen))
const best = (fen: string, depth = 2) => {
  const scored = scoreMoves(parseFen(fen), depth)
  return uci(scored.reduce((a, b) => (b.score > a.score ? b : a)).move)
}

test('the moves and book keys match python-chess', () => {
  for (const { fen, key, moves } of positions) {
    const p = parseFen(fen)
    expect(legalMoves(p).map(uci).sort(), fen).toEqual(moves)
    expect(bookKey(p), fen).toBe(key)
  }
})

// Known counts, see chessprogramming.org/Perft_Results. They cover castling, en passant and promotion.
test.each([
  [START, 4, 197281],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4, 43238],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3, 9467],
])('counts every way to play from %s', (fen, depth, expected) => {
  const count = (p: Position, left: number): number =>
    left === 0 ? 1 : legalMoves(p).reduce((sum, m) => sum + count(play(p, m), left - 1), 0)
  expect(count(parseFen(fen), depth)).toBe(expected)
}, 30_000)

test('en passant is in the key only when it can be played', () => {
  expect(bookKey(after('e2e4'))).toMatch(/ -$/)
  expect(bookKey(after('e2e4 a7a6 e4e5 d7d5'))).toMatch(/ d6$/)
})

test('a move does not change the old position', () => {
  const p = parseFen(START)
  play(p, { from: squareOf('e2'), to: squareOf('e4'), promotion: 0 })
  expect(bookKey(p)).toBe(bookKey(parseFen(START)))
})

test('the start is equal, and a queen more is good for the side that has it', () => {
  expect(evaluate(parseFen(START))).toBe(0)
  expect(evaluate(parseFen('4k3/8/8/8/8/8/8/3QK3 w - - 0 1'))).toBeGreaterThan(800)
  expect(evaluate(parseFen('4k3/8/8/8/8/8/8/3QK3 b - - 0 1'))).toBeLessThan(-800)
})

test('the engine finds a mate, and does not take a protected pawn with the queen', () => {
  expect(best('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1')).toBe('a1a8')
  expect(best('4k3/2p5/3p4/8/8/8/8/3QK3 w - - 0 1')).not.toBe('d1d6')
})

test('the engine sees that a move lets the other side give mate', () => {
  const score = (fen: string, move: string) => scoreMoves(parseFen(fen)).find((s) => uci(s.move) === move)!.score
  const afterF3 = bookKey(after('f2f3 e7e5'))
  expect(score(afterF3, 'g2g4')).toBeLessThan(-50_000)
  expect(score(afterF3, 'a2a4')).toBeGreaterThan(-500)
  // Black threatens Qxg2. Only moves that stop it are any good.
  const threat = '6k1/1b3pp1/7p/8/6q1/8/3Q1PPP/R5K1 w - - 0 1'
  expect(score(threat, 'a1a7')).toBeLessThan(-50_000)
  expect(score(threat, 'f2f3')).toBeGreaterThan(-500)
})

test('the engine sees stalemate at the end of its search', () => {
  // Qb6 or Qc7 leaves the lone king without a move.
  const scored = scoreMoves(parseFen('k7/8/8/2Q5/8/8/8/4K3 w - - 0 1'), 1)
  expect(scored.find((s) => uci(s.move) === 'c5b6')!.score).toBeCloseTo(0)
})

test('without a legal move there is nothing to consider', () => {
  expect(thinkAbout('K7/P1k5/8/8/8/8/8/8 w - - 0 1', {})).toEqual({ options: [], known: null })
})

test('a new queen does not count as a pawn that attacks something bigger', () => {
  const p = parseFen('3r3k/P7/8/8/8/8/8/K7 w - - 0 1')
  const scored = scoreMoves(p)
  const row = habits(p, scored, {})[scored.findIndex((s) => uci(s.move) === 'a7a8q')]!
  const { from, size } = groups['attacks something bigger']
  expect(row.some((h) => h === from)).toBe(false)
  expect(row.every((h) => h < habitCount)).toBe(true)
  expect(size).toBe(5)
})

test('chances add up to 1 and follow the weights', () => {
  const chance = chances([[0], [1], [1]], [2, 0])
  expect(chance.reduce((a, b) => a + b)).toBeCloseTo(1)
  expect(chance[0]).toBeGreaterThan(chance[1]!)
})

test('a recapture is seen', () => {
  const p = after('e2e4 d7d5 e4d5')
  const scored = scoreMoves(p)
  const rows = habits(p, scored, { mine: 'd7d5', theirs: 'e4d5', captured: true })
  const { from, size } = groups['takes back']
  const recaptures = scored.filter((_, i) => rows[i]!.some((h) => h >= from && h < from + size))
  expect(recaptures.length).toBeGreaterThan(0)
  expect(recaptures.every((s) => uci(s.move).endsWith('d5'))).toBe(true)
})

test('the bot opens like me: d4 with White, and e5 against e4', () => {
  const first = thinkAbout(START, {})
  expect(first.options[0]!.uci).toBe('d2d4')
  expect(first.known!.visits).toBeGreaterThan(1000)
  expect(thinkAbout('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', {}).options[0]!.uci).toBe('e7e5')
})

test('the choice follows the dice', () => {
  expect(choose(START, {}, () => 0).uci).toBe('d2d4')
  expect(choose(START, {}, () => 0.999999).uci).not.toBe('d2d4')
})

test('the bot never misses a mate in one', () => {
  expect(choose('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', {}, () => 0.999).uci).toBe('a1a8')
})

test('White and Black share the same habits', () => {
  const rows = (fen: string, move: string) => {
    const p = parseFen(fen)
    const scored = scoreMoves(p)
    return habits(p, scored, {})[scored.findIndex((s) => uci(s.move) === move)]
  }
  expect(rows('4k3/8/8/8/8/2N5/8/4K3 w - - 0 1', 'c3e4')).toEqual(rows('4k3/8/2n5/8/8/8/8/4K3 b - - 0 1', 'c6e5'))
})
