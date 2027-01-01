// Looks ahead a few moves and gives every legal move a score in hundredths of a pawn.

import { BISHOP, inCheck, KING, KNIGHT, PAWN, play, roughMoves, type Move, type Position } from './board.ts'

const VALUES = [0, 100, 320, 330, 500, 900, 0]
export const MATE = 100_000

const middleOf = (square: number) => 3.5 - Math.max(Math.abs((square & 7) - 3.5), Math.abs((square >> 4) - 3.5))

// Material, plus a little for advanced pawns and for knights and bishops in the middle.
// Worked out once for every piece on every square, because the search asks millions of times.
const WORTH = Array.from({ length: 13 }, (_, i) => {
  const side = i > 6 ? 1 : -1
  const type = Math.abs(i - 6)
  return Float64Array.from({ length: 128 }, (_, square) => {
    const row = side === 1 ? square >> 4 : 7 - (square >> 4)
    const column = square & 7
    let value = VALUES[type]!
    if (type === PAWN) value += row * row * 2 + (column === 3 || column === 4 ? row * 6 : 0)
    if (type === KNIGHT || type === BISHOP) value += middleOf(square) * 10 - (row === 0 ? 10 : 0)
    return side * value
  })
})

export function evaluate(p: Position): number {
  const { board } = p
  let score = 0, heavy = 0, officers = 0, white = 0, black = 0, whiteKing = 0, blackKing = 0
  for (let square = 0; square < 120; square++) {
    if (square & 0x88) { square += 7; continue }
    const piece = board[square]!
    if (piece === 0) continue
    if (piece === KING) { whiteKing = square; continue }
    if (piece === -KING) { blackKing = square; continue }
    if (piece > 0) white++
    else black++
    if (piece !== PAWN && piece !== -PAWN) officers++
    if (piece > BISHOP || piece < -BISHOP) heavy += VALUES[piece > 0 ? piece : -piece]!
    score += WORTH[piece + 6]![square]!
  }
  // The king hides while there are queens and rooks, and helps when they are gone.
  score += (middleOf(whiteKing) - middleOf(blackKing)) * (heavy > 1300 ? -15 : 10)
  // Against a lone king: push it to the edge and bring my own king closer.
  if ((heavy > 0 || officers > 1) && (white === 0) !== (black === 0)) {
    const target = middleOf(white ? blackKing : whiteKing)
    const apart = Math.abs((whiteKing & 7) - (blackKing & 7)) + Math.abs((whiteKing >> 4) - (blackKing >> 4))
    score += (white ? 1 : -1) * (200 - target * 40 - apart * 10)
  }
  return Math.round(score) * p.turn
}

function captureOrder(p: Position, moves: Move[]): Move[] {
  const gain = (m: Move) =>
    VALUES[Math.abs(p.board[m.to]!)]! * 10 - VALUES[Math.abs(p.board[m.from]!)]! + VALUES[m.promotion]! * 10
  const taking = moves.filter((m) => p.board[m.to] || m.promotion).sort((a, b) => gain(b) - gain(a))
  return [...taking, ...moves.filter((m) => !p.board[m.to] && !m.promotion)]
}

/** Follows captures to the end, so the count is not taken in the middle of an exchange. */
function settle(p: Position, alpha: number, beta: number): number {
  const now = evaluate(p)
  if (now >= beta) return now
  let best = now
  for (const move of captureOrder(p, roughMoves(p, true))) {
    const next = play(p, move)
    if (inCheck(next, p.turn)) continue
    const score = -settle(next, -beta, -Math.max(alpha, best))
    if (score > best) best = score
    if (best >= beta) break
  }
  return best
}

const canMove = (p: Position) => roughMoves(p).some((m) => !inCheck(play(p, m), p.turn))

/** Stalemate almost only happens to a side with nothing but king and pawns, so only that is looked at. */
function onlyPawns({ board, turn }: Position): boolean {
  for (let square = 0; square < 120; square++) {
    const piece = board[square]! * turn
    if (piece > PAWN && piece < KING) return false
  }
  return true
}

function search(p: Position, depth: number, alpha: number, beta: number): number {
  if (depth === 0) {
    // The game may be over here, and counting pieces does not show that.
    const check = inCheck(p)
    if ((check || onlyPawns(p)) && !canMove(p)) return check ? -MATE : 0
    return settle(p, alpha, beta)
  }
  let best = -Infinity
  for (const move of captureOrder(p, roughMoves(p))) {
    const next = play(p, move)
    if (inCheck(next, p.turn)) continue
    const score = -search(next, depth - 1, -beta, -Math.max(alpha, best))
    if (score > best) best = score
    if (best >= beta) break
  }
  if (best === -Infinity) return inCheck(p) ? -MATE - depth : 0 // mate, sooner is worse, or stalemate
  return best
}

export interface ScoredMove { move: Move; next: Position; score: number }

export function scoreMoves(p: Position, depth = 2): ScoredMove[] {
  const result: ScoredMove[] = []
  for (const move of roughMoves(p)) {
    const next = play(p, move)
    if (inCheck(next, p.turn)) continue
    result.push({ move, next, score: -search(next, depth - 1, -Infinity, Infinity) })
  }
  return result
}
