// Between the ways of writing a move: e2e4 for the engine, Nf3 for people, and PGN for other chess programs.

import { Chess } from 'chess.js'
import type { Colour } from './outcome.ts'

/** e2e4 in the parts that chess.js wants. */
export const parts = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })

/** e2e4 as it is written in a score sheet. */
export const sanOf = (fen: string, uci: string): string => new Chess(fen).move(parts(uci)).san

const plain = (text: string) => text.trim().replace(/0/g, 'O').replace(/[+#!?=\s]/g, '')

/** The legal move somebody typed, or null. Small letters are fine when only one move fits. */
export function readMove(chess: Chess, typed: string): string | null {
  const text = plain(typed)
  if (!text) return null
  const legal = chess.moves({ verbose: true })
  const exact = legal.find((m) => plain(m.san) === text || m.lan === text.toLowerCase())
  if (exact) return exact.san
  const close = legal.filter((m) => plain(m.san).toLowerCase() === text.toLowerCase())
  if (close.length === 1) return close[0]!.san
  // chess.js understands a few more ways to write a move, but also "--", which skips a turn.
  try {
    const { lan } = new Chess(chess.fen()).move(typed.trim())
    return legal.find((m) => m.lan === lan)?.san ?? null
  } catch {
    return null
  }
}

/** The game so far, ready to paste into Chess.com or Lichess. */
export function toPgn(moves: string[], you: Colour, resigned: boolean): string {
  const chess = new Chess()
  const bot = 'Play Kristoffer (bot)'
  chess.setHeader('Event', 'Play Kristoffer')
  chess.setHeader('White', you === 'white' ? 'You' : bot)
  chess.setHeader('Black', you === 'black' ? 'You' : bot)
  for (const san of moves) chess.move(san)
  const won = (white: boolean) => (white ? '1-0' : '0-1')
  chess.setHeader('Result', resigned ? won(you === 'black')
    : chess.isCheckmate() ? won(chess.turn() === 'b')
      : chess.isDraw() ? '1/2-1/2' : '*')
  return chess.pgn()
}
