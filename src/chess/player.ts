// Chooses a move the way I would: from my own games if I know the position, otherwise with the model.

import { bookKey, parseFen, play, legalMoves, uci } from './board.ts'
import { scoreMoves } from './search.ts'
import { chances, habits, type Recent } from './style.ts'
import book from '../data/book.json' with { type: 'json' }
import model from '../data/model.json' with { type: 'json' }

export interface Option { uci: string; chance: number }
export interface Known { visits: number; points: number }
export interface Choice { uci: string; options: Option[]; known: Known | null }

interface Entry { moves: Record<string, number>; points: number }
const positions = book.positions as unknown as Record<string, Entry>
const weights = model.weights

export function thinkAbout(fen: string, recent: Recent): { options: Option[]; known: Known | null } {
  const position = parseFen(fen)
  const entry = positions[bookKey(position)]
  if (entry) {
    const visits = Object.values(entry.moves).reduce((a, b) => a + b, 0)
    const options = Object.entries(entry.moves).map(([move, times]) => ({ uci: move, chance: times / visits }))
    return { options, known: { visits, points: entry.points } }
  }
  // I know how to win against a lone king, so there it looks further ahead and does not guess.
  const theirs = position.board.reduce((n, piece) => n + (piece * position.turn < 0 ? 1 : 0), 0)
  if (theirs === 1) {
    const scored = scoreMoves(position, 4)
    const best = scored.reduce((a, b) => (b.score > a.score ? b : a))
    if (best.score > 400) return { options: [{ uci: uci(best.move), chance: 1 }], known: null }
  }
  const scored = scoreMoves(position, model.depth)
  // The model could miss a mate in one, but I like to think that I do not.
  const mate = scored.find((s) => s.score >= 100_000 && legalMoves(play(position, s.move)).length === 0)
  if (mate) return { options: [{ uci: uci(mate.move), chance: 1 }], known: null }
  const options = chances(habits(position, scored, recent), weights).map((chance, i) => ({ uci: uci(scored[i]!.move), chance }))
  return { options: options.sort((a, b) => b.chance - a.chance), known: null }
}

export function choose(fen: string, recent: Recent, random: () => number = Math.random): Choice {
  const { options, known } = thinkAbout(fen, recent)
  if (options.length === 0) throw new Error('There is no legal move')
  let left = random()
  const picked = options.find((o) => (left -= o.chance) < 0) ?? options[0]!
  return { uci: picked.uci, options, known }
}

/** My results in the games behind the book, with one colour. */
export function myRecord(colour: 'white' | 'black') {
  const record = book.record[colour] as Record<string, number>
  return { wins: record['1.0'] ?? 0, draws: record['0.5'] ?? 0, losses: record['0.0'] ?? 0 }
}

export const facts = { games: book.games, positions: Object.keys(positions).length, model }
