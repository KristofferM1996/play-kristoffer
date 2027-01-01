// The two heavy questions about a game: what would I play now, and where did it go wrong?

import { Chess } from 'chess.js'
import { bookKey, parseFen } from './chess/board.ts'
import { choose, type Choice } from './chess/player.ts'
import { sanOf } from './notation.ts'
import type { Colour } from './outcome.ts'
import { review, type Review } from './review.ts'

/** What the bot considered in a position, and what it went for. */
export interface Thought extends Choice { fen: string; san: string; ply: number }

export interface Questions {
  move: { ask: { moves: string[]; dice: number }; answer: Thought }
  review: { ask: { moves: string[]; you: Colour }; answer: Review }
}
export type Kind = keyof Questions

export function think(moves: string[], dice: number): Thought {
  const chess = new Chess()
  const seen = [bookKey(parseFen(chess.fen()))]
  for (const san of moves) {
    chess.move(san)
    seen.push(bookKey(parseFen(chess.fen())))
  }
  const history = chess.history({ verbose: true })
  const theirs = history.at(-1), mine = history.at(-2)
  const fen = chess.fen()
  const choice = choose(fen, {
    mine: mine && mine.from + mine.to,
    theirs: theirs && theirs.from + theirs.to,
    captured: theirs && (theirs.isCapture() || theirs.isEnPassant()),
    seen,
  }, () => dice)
  return { ...choice, fen, san: sanOf(fen, choice.uci), ply: moves.length }
}

export function answer<K extends Kind>(kind: K, ask: Questions[K]['ask']): Questions[K]['answer'] {
  if (kind === 'move') {
    const { moves, dice } = ask as Questions['move']['ask']
    return think(moves, dice)
  }
  const { moves, you } = ask as Questions['review']['ask']
  return review(moves, you)
}
