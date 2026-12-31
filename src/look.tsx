import { useEffect, useRef, type ComponentProps } from 'react'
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

const PIECES: Record<string, string> = { P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' }

/** The board library gives its pieces no names, and makes each of them a stop for the Tab key. */
function namePieces(board: HTMLElement) {
  for (const piece of board.querySelectorAll<HTMLElement>('[data-square] [data-piece]')) {
    const type = piece.dataset.piece!
    const square = piece.closest<HTMLElement>('[data-square]')!.dataset.square
    const holder = piece.parentElement!
    holder.setAttribute('role', 'img')
    holder.setAttribute('aria-label', `${type[0] === 'w' ? 'White' : 'Black'} ${PIECES[type[1]!]} on ${square}`)
    holder.tabIndex = -1
  }
}

export function Board(options: Options) {
  const board = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // The library moves the pieces a little later than React draws the page, so follow its changes.
    const observer = new MutationObserver(() => namePieces(board.current!))
    observer.observe(board.current!, { childList: true, subtree: true })
    namePieces(board.current!)
    return () => observer.disconnect()
  }, [])
  return (
    <div className="board" ref={board}>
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

/** Moves the focus here when something changes, because the button that was used may be gone. Not at first. */
export function useFocusOn<T extends HTMLElement>(change: unknown) {
  const target = useRef<T>(null)
  const before = useRef(change)
  useEffect(() => {
    if (Object.is(before.current, change)) return
    before.current = change
    target.current?.focus({ preventScroll: true })
  }, [change])
  return target
}
