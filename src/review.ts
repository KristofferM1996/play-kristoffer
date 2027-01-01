// Looks back at a finished game: how long it followed my own games, and the move that cost the most.

import { Chess } from 'chess.js'
import { parseFen, uci } from './chess/board.ts'
import { isKnown } from './chess/player.ts'
import { scoreMoves, type ScoredMove } from './chess/search.ts'
import { sanOf } from './notation.ts'
import type { Colour } from './outcome.ts'

export interface Mistake {
  ply: number // how many moves were played before it
  san: string
  uci: string
  better: { san: string; uci: string }
  pawns: number
  yours: boolean
}
export interface Review {
  known: number // how many of the bot's moves came from my own games, before the first that did not
  left: boolean // did the game leave the positions I know?
  worst: Mistake | null
}

// A mate counts as at most ten pawns, so it does not hide everything else.
const value = ({ score }: ScoredMove) => Math.max(-1000, Math.min(1000, score))

export function review(moves: string[], you: Colour): Review {
  const chess = new Chess()
  let known = 0
  let left = false
  let worst: Mistake | null = null
  moves.forEach((san, ply) => {
    const fen = chess.fen()
    const position = parseFen(fen)
    const yours = (ply % 2 === 0) === (you === 'white')
    if (!yours && !left) {
      if (isKnown(position)) known++
      else left = true
    }
    const scored = scoreMoves(position, 2)
    const best = scored.reduce((a, b) => (b.score > a.score ? b : a))
    const move = chess.move(san)
    const played = scored.find((s) => uci(s.move) === move.lan)!
    const pawns = (value(best) - value(played)) / 100
    if (pawns >= 1 && pawns > (worst?.pawns ?? 0)) {
      const better = uci(best.move)
      worst = { ply, san, uci: move.lan, better: { san: sanOf(fen, better), uci: better }, pawns, yours }
    }
  })
  return { known, left, worst }
}
