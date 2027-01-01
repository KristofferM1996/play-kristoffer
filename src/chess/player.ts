// Chooses a move the way I would: from my own games if I know the position, otherwise with the model.

import { BISHOP, bookKey, KNIGHT, legalMoves, parseFen, play, uci, type Position } from './board.ts'
import { MATE, scoreMoves } from './search.ts'
import { chances, habits, type Recent } from './style.ts'
import book from '../data/book.json' with { type: 'json' }
import model from '../data/model.json' with { type: 'json' }

export interface Option { uci: string; chance: number }
export interface Known { visits: number; points: number }
export interface Choice { uci: string; options: Option[]; known: Known | null }
/** The position before the move, and the keys of all earlier positions in the game. */
export interface Situation extends Recent { seen?: string[] }

interface Entry { moves: Record<string, number>; points: number }
const positions = book.positions as unknown as Record<string, Entry>

/** Have I been here often enough to have it in the book? */
export const isKnown = (position: Position) => bookKey(position) in positions

/** Is the opponent down to the king, while I have enough to give mate? */
function againstLoneKing({ board, turn }: Position): boolean {
  let small = 0, enough = false
  for (const piece of board) {
    if (piece * turn < 0 && piece * turn !== -6) return false
    if (piece * turn === KNIGHT || piece * turn === BISHOP) small++
    else if (piece * turn > 0 && piece * turn !== 6) enough = true
  }
  return enough || small > 1
}

/** The best move against a lone king, without going round in circles until the game is a draw. */
function finish(position: Position, seen: string[]): string | undefined {
  const pieces = position.board.reduce((n, piece) => n + (piece ? 1 : 0), 0)
  const times = (p: Position) => { const key = bookKey(p); return seen.filter((s) => s === key).length }
  const scored = scoreMoves(position, pieces <= 4 ? 6 : 4).map(({ move, next, score }) => {
    const repeats = times(next) > 0 || legalMoves(next).some((m) => times(play(next, m)) > 1)
    return { move, score: repeats ? Math.min(score, 0) : score }
  })
  if (scored.length === 0) return undefined
  return uci(scored.reduce((a, b) => (b.score > a.score ? b : a)).move)
}

export function thinkAbout(fen: string, { seen = [], ...recent }: Situation): { options: Option[]; known: Known | null } {
  const position = parseFen(fen)
  const entry = positions[bookKey(position)]
  if (entry) {
    const visits = Object.values(entry.moves).reduce((a, b) => a + b, 0)
    const options = Object.entries(entry.moves).map(([move, times]) => ({ uci: move, chance: times / visits }))
    return { options, known: { visits, points: entry.points } }
  }
  // I know how to win against a lone king, so there it looks further ahead and does not guess.
  if (againstLoneKing(position)) {
    const best = finish(position, seen)
    return { options: best ? [{ uci: best, chance: 1 }] : [], known: null }
  }
  const scored = scoreMoves(position, model.depth)
  // The model could miss a mate in one, but I like to think that I do not.
  const mate = scored.find((s) => s.score >= MATE && legalMoves(s.next).length === 0)
  if (mate) return { options: [{ uci: uci(mate.move), chance: 1 }], known: null }
  const options = chances(habits(position, scored, recent), model.weights).map((chance, i) => ({ uci: uci(scored[i]!.move), chance }))
  return { options: options.sort((a, b) => b.chance - a.chance), known: null }
}

export function choose(fen: string, situation: Situation, random: () => number = Math.random): Choice {
  const { options, known } = thinkAbout(fen, situation)
  if (options.length === 0) throw new Error('There is no legal move')
  let left = random()
  const picked = options.find((o) => (left -= o.chance) < 0) ?? options[0]!
  return { uci: picked.uci, options, known }
}
