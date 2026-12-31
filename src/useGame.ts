// The state of one game: whose turn it is, the moves so far, and the bot's answers.

import type { Move, Square } from 'chess.js'
import { useEffect, useState } from 'react'
import { choose, type Choice } from './chess/player.ts'
import { sanOf } from './look.tsx'
import { outcome, replay, type Colour } from './outcome.ts'

/** What the bot considered in a position, and what it went for. */
export interface Thought extends Choice { fen: string; san: string }
export interface Start { you: Colour; moves: string[] }

export function useGame(start: Start, random: () => number, delay: number) {
  const [{ you, moves }, setGame] = useState(start)
  const [thought, setThought] = useState<Thought | null>(null)
  const [resigned, setResigned] = useState(false)

  const chess = replay(moves)
  const fen = chess.fen()
  const history = chess.history({ verbose: true })
  const last: Move | undefined = history.at(-1)
  const result = outcome(chess, you, resigned)
  const yourTurn = !result && (chess.turn() === 'w') === (you === 'white')

  const add = (san: string) => setGame((old) => ({ ...old, moves: [...old.moves, san] }))

  useEffect(() => {
    if (yourTurn || result) return
    const mine = history.at(-2)
    const choice = choose(fen, {
      mine: mine && mine.from + mine.to,
      theirs: last && last.from + last.to,
      captured: last && (last.isCapture() || last.isEnPassant()),
    }, random)
    const san = sanOf(fen, choice.uci)
    // The thoughts are shown first, and the move is played a moment later.
    setThought({ ...choice, fen, san })
    const timer = setTimeout(() => add(san), delay)
    return () => clearTimeout(timer)
    // The position decides everything else used here.
  }, [fen, yourTurn, result])

  return {
    you, moves, chess, fen, last, result, yourTurn, thought,
    begin(colour: Colour) {
      setGame({ you: colour, moves: [] })
      setThought(null)
      setResigned(false)
    },
    /** Plays a move written like Nf3. False if it is not legal. */
    play(san: string): boolean {
      if (!yourTurn) return false
      try {
        add(replay(moves).move(san).san)
        return true
      } catch {
        return false
      }
    },
    movesFrom: (square: string) => (yourTurn ? chess.moves({ square: square as Square, verbose: true }) : []),
    takeBack() {
      setGame({ you, moves: moves.slice(0, yourTurn ? -2 : -1) })
      setThought(null)
    },
    resign: () => setResigned(true),
  }
}
