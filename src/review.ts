// Looks back at a finished game: how long it followed my own games, and the move that cost the most.

import { Chess } from 'chess.js'
import { inCheck, legalMoves, parseFen, play, uci, type Position } from './chess/board.ts'
import { thinkAbout } from './chess/player.ts'
import { scoreMoves } from './chess/search.ts'
import type { Colour } from './outcome.ts'

export interface Review {
  known: number // how many of the bot's moves came from my own games
  worst: { number: number; san: string; better: string; pawns: number; yours: boolean } | null
}

/** The engine looks too short to see that a move lets the other side give mate at once. */
const allowsMate = (p: Position) => legalMoves(p).some((m) => {
  const next = play(p, m)
  return inCheck(next) && legalMoves(next).length === 0
})

export function review(moves: string[], you: Colour): Review {
  const chess = new Chess()
  let known = 0
  let worst: Review['worst'] = null
  moves.forEach((san, ply) => {
    const fen = chess.fen()
    const yours = (ply % 2 === 0) === (you === 'white')
    if (!yours && thinkAbout(fen, {}).known) known++
    const scored = scoreMoves(parseFen(fen), 2)
    const best = [...scored].sort((a, b) => b.score - a.score).find((s) => !allowsMate(s.next)) ?? scored[0]!
    const move = chess.move(san)
    const played = scored.find((s) => uci(s.move) === move.lan)!
    // A mate counts as at most ten pawns, so it does not hide everything else.
    const cap = (score: number) => Math.max(-1000, Math.min(1000, score))
    const value = (s: typeof played) => (allowsMate(s.next) ? -1000 : cap(s.score))
    const pawns = (value(best) - value(played)) / 100
    if (pawns >= 1 && pawns > (worst?.pawns ?? 0)) {
      const text = uci(best.move)
      const better = new Chess(fen).move({ from: text.slice(0, 2), to: text.slice(2, 4), promotion: text[4] }).san
      worst = { number: Math.floor(ply / 2) + 1, san, better, pawns, yours }
    }
  })
  return { known, worst }
}
