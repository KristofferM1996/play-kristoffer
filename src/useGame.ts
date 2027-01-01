// The state of one game: whose turn it is, the moves so far, and the bot's answers.

import type { Move, Square } from 'chess.js'
import { useEffect, useMemo, useState } from 'react'
import type { Thought } from './answer.ts'
import { ask } from './brain.ts'
import { readMove } from './notation.ts'
import { outcome, replay, type Colour } from './outcome.ts'
import { save } from './saved.ts'

export interface Start { you: Colour; moves: string[]; resumed?: boolean }

export function useGame(start: Start, random: () => number, delay: number) {
  // The id changes when the game starts over or goes back, also if the position happens to be the same.
  const [game, setGame] = useState({ id: 0, you: start.you, moves: start.moves, resigned: false, begun: !!start.resumed })
  const [thought, setThought] = useState<Thought | null>(null)
  const { id, you, moves, resigned, begun } = game

  // Replaying the whole game is not needed every time somebody types a letter.
  const { chess, fen, last } = useMemo(() => {
    const chess = replay(moves)
    return { chess, fen: chess.fen(), last: chess.history({ verbose: true }).at(-1) as Move | undefined }
  }, [moves])
  const result = useMemo(() => outcome(chess, you, resigned), [chess, you, resigned])
  const yourTurn = !result && (chess.turn() === 'w') === (you === 'white')

  useEffect(() => save(begun && !result ? { you, moves } : null), [begun, result, you, moves])

  useEffect(() => {
    if (yourTurn || result) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    void ask('move', { moves, dice: random() }).then((answer) => {
      if (stopped) return
      // The thoughts are shown first, and the move is played a moment later.
      setThought(answer)
      timer = setTimeout(() => setGame((old) => ({ ...old, moves: [...old.moves, answer.san] })), delay)
    })
    return () => { stopped = true; clearTimeout(timer) }
    // The dice and the delay are not reasons to think again.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [id, moves, yourTurn, result])

  return {
    id, you, moves, chess, fen, last, result, resigned, yourTurn, thought,
    begin(colour: Colour) {
      setGame({ id: id + 1, you: colour, moves: [], resigned: false, begun: false })
      setThought(null)
    },
    /** Plays a move written like Nf3. False if it is not legal. */
    play(text: string): boolean {
      const san = yourTurn ? readMove(chess, text) : null
      if (!san) return false
      setGame({ ...game, moves: [...moves, san], begun: true })
      return true
    },
    movesFrom: (square: string) => (yourTurn ? chess.moves({ square: square as Square, verbose: true }) : []),
    /** Takes back your last move and my answer. Only possible when it is your turn. */
    takeBack() {
      setGame({ ...game, id: id + 1, moves: moves.slice(0, -2) })
      setThought(null)
    },
    resign: () => setGame({ ...game, resigned: true }),
  }
}
