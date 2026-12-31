import { Chess } from 'chess.js'

export type Colour = 'white' | 'black'

export function replay(moves: string[]): Chess {
  const chess = new Chess()
  for (const san of moves) chess.move(san)
  return chess
}

export function outcome(chess: Chess, you: Colour, resigned: boolean): string | null {
  if (resigned) return 'You resigned. I would have kept going, I always do.'
  if (chess.isCheckmate()) {
    const loser: Colour = chess.turn() === 'w' ? 'white' : 'black'
    return loser === you ? 'Checkmate. I win.' : 'Checkmate. You beat me.'
  }
  if (chess.isStalemate()) return 'Stalemate. It is a draw.'
  if (chess.isDraw()) return 'It is a draw.'
  return null
}
