// Describes a move as a list of habits, such as "knight to f3" or "takes back".
// The model has one weight for each habit. The weights of a move are added up, and a higher sum
// gives a higher chance that I would play it.

import { attacked, inCheck, KING, KNIGHT, PAWN, QUEEN, squareOf, type Position } from './board.ts'
import { scoreMoves, type ScoredMove } from './search.ts'

/** The last two moves before this one, mine and the opponent's, written like e2e4. */
export interface Recent { mine?: string | null; theirs?: string | null; captured?: boolean | null }

const LOSS_STEPS = [0, 10, 25, 50, 80, 120, 200, 300, 500, 900] // hundredths of a pawn
const VALUES = [0, 1, 3, 3, 5, 9, 100]

// Every group of habits gets its own part of the list of weights.
const SIZES = {
  'how much worse than the best move': 2 * 3 * 11, // by phase, and if I am ahead, level or behind
  'how much worse at first sight': 2 * 11,
  'piece and where it goes': 2 * 6 * 64,
  'piece and where it comes from': 2 * 6 * 64,
  'what takes what': 6 * 5, // a king is never taken
  'takes back': 6,
  'same piece again': 6,
  'distance from their last move': 2 * 8,
  'answer to their last piece': 6 * 6,
  'goes to an attacked square': 5 * 2, // the king cannot
  'leaves an attacked square': 6 * 2,
  'attacks something bigger': 5, // nothing is bigger than the king
  'check': 2,
  'castling': 2,
  'promotion': 4,
}
export type Group = keyof typeof SIZES
export const groups = {} as Record<Group, { from: number; size: number }>
export let habitCount = 0
for (const [name, size] of Object.entries(SIZES)) {
  groups[name as Group] = { from: habitCount, size }
  habitCount += size
}

const step = (loss: number) => { const i = LOSS_STEPS.findIndex((s) => loss <= s); return i < 0 ? 10 : i }
const distance = (a: number, b: number) => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 4) - (b >> 4)))

export function habits(p: Position, scored: ScoredMove[], recent: Recent): number[][] {
  const { board, turn } = p
  const enemy = -turn as 1 | -1
  // Seen from my side of the board, so White and Black share the same habits.
  const own = (square: number) => (turn === 1 ? square >> 4 : 7 - (square >> 4)) * 8 + (square & 7)
  const best = Math.max(...scored.map((s) => s.score))
  const state = best > 150 ? 0 : best < -150 ? 2 : 1
  let pieces = 0
  for (const piece of board) if (Math.abs(piece) > PAWN && Math.abs(piece) < KING) pieces++
  const late = pieces <= 6 ? 1 : 0

  const first = scoreMoves(p, 1) // in the same order
  const firstBest = Math.max(...first.map((s) => s.score))
  const theirs = recent.theirs ? squareOf(recent.theirs.slice(2, 4)) : -1
  const mine = recent.mine ? squareOf(recent.mine.slice(2, 4)) : -1
  const pawnGuards = (square: number, by: 1 | -1) =>
    [15, 17].some((d) => !((square - by * d) & 0x88) && board[square - by * d] === by * PAWN)

  return scored.map(({ move: { from, to, promotion }, next, score }, i) => {
    const type = Math.abs(board[from]!)
    const t = type - 1
    const list: number[] = []
    const add = (group: Group, index: number) => list.push(groups[group].from + index)

    add('how much worse than the best move', (late * 3 + state) * 11 + step(best - score))
    add('how much worse at first sight', late * 11 + step(firstBest - first[i]!.score))
    add('piece and where it goes', (late * 6 + t) * 64 + own(to))
    add('piece and where it comes from', (late * 6 + t) * 64 + own(from))
    if (board[to]) add('what takes what', t * 5 + Math.abs(board[to]!) - 1)
    else if (type === PAWN && to === p.enPassant) add('what takes what', t * 5 + PAWN - 1)
    if (recent.captured && to === theirs) add('takes back', t)
    if (from === mine) add('same piece again', t)
    if (theirs >= 0) {
      add('distance from their last move', (recent.captured ? 8 : 0) + distance(to, theirs))
      const piece = Math.abs(board[theirs]!)
      if (piece) add('answer to their last piece', (piece - 1) * 6 + t)
    }
    if (attacked(next.board, to, enemy)) add('goes to an attacked square', t * 2 + (attacked(next.board, to, turn) ? 1 : 0))
    if (attacked(board, from, enemy)) add('leaves an attacked square', t * 2 + (type > PAWN && pawnGuards(from, enemy) ? 1 : 0))
    const becomes = promotion || type
    for (const target of threats(next.board, to, turn)) {
      if (VALUES[Math.abs(next.board[target]!)]! > VALUES[becomes]!) { add('attacks something bigger', becomes - 1); break }
    }
    if (inCheck(next)) add('check', late)
    if (type === KING && Math.abs(to - from) === 2) add('castling', to > from ? 0 : 1)
    if (promotion) add('promotion', promotion - KNIGHT)
    return list
  })
}

/** Enemy pieces that the piece on this square could take. */
function threats(board: Int8Array, square: number, side: 1 | -1): number[] {
  const type = Math.abs(board[square]!)
  const found: number[] = []
  const look = (d: number, far: boolean) => {
    for (let to = square + d; !(to & 0x88); to += d) {
      const piece = board[to]! * side
      if (piece < 0) found.push(to)
      if (piece !== 0 || !far) return
    }
  }
  if (type === PAWN) { look(15 * side, false); look(17 * side, false) }
  else if (type === KNIGHT) for (const d of [33, 31, 18, 14, -33, -31, -18, -14]) look(d, false)
  else {
    if (type !== 4) for (const d of [17, 15, -17, -15]) look(d, type <= QUEEN)
    if (type !== 3) for (const d of [16, 1, -16, -1]) look(d, type <= QUEEN)
  }
  return found
}

export function chances(rows: number[][], weights: ArrayLike<number>): number[] {
  const sums = rows.map((row) => row.reduce((sum, habit) => sum + weights[habit]!, 0))
  const top = Math.max(...sums)
  const parts = sums.map((s) => Math.exp(s - top))
  const total = parts.reduce((a, b) => a + b, 0)
  return parts.map((x) => x / total)
}
