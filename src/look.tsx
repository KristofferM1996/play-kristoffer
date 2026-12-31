import type { ComponentProps } from 'react'
import { Chess } from 'chess.js'
import { Chessboard } from 'react-chessboard'

const numbers = new Intl.NumberFormat('en-GB')
export const number = (x: number) => numbers.format(x)
export const percent = (x: number) => `${Math.round(x * 100)}%`

/** e2e4 as it is written in a score sheet. */
export function sanOf(fen: string, uci: string): string {
  return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san
}

type Options = NonNullable<ComponentProps<typeof Chessboard>['options']>

export function Board(options: Options) {
  return (
    <div className="board">
      <Chessboard
        options={{
          darkSquareStyle: { backgroundColor: 'var(--dark-square)' },
          lightSquareStyle: { backgroundColor: 'var(--light-square)' },
          darkSquareNotationStyle: { color: '#ffffff' },
          lightSquareNotationStyle: { color: '#2b5a49' },
          animationDurationInMs: 180,
          allowDrawingArrows: false,
          ...options,
        }}
      />
    </div>
  )
}
