// A small chess board. Squares are numbered 0 (a1) to 127 with 16 per row, so a square is
// off the board exactly when (square & 0x88) is not zero. White pieces are positive, black negative.

export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6
const LETTERS = ' pnbrqk'

export interface Position {
  board: Int8Array
  turn: 1 | -1
  castling: string
  enPassant: number // the square behind a pawn that just moved two steps, or -1
}

export interface Move {
  from: number
  to: number
  promotion: number // piece type, or 0
}

const KNIGHT_STEPS = [33, 31, 18, 14, -33, -31, -18, -14]
const DIAGONALS = [17, 15, -17, -15]
const LINES = [16, 1, -16, -1]
const ALL = [...DIAGONALS, ...LINES]
const STEPS = [[], [], KNIGHT_STEPS, DIAGONALS, LINES, ALL, ALL]

export const nameOf = (square: number) => 'abcdefgh'[square & 7]! + ((square >> 4) + 1)
export const squareOf = (name: string) => name.charCodeAt(0) - 97 + (Number(name[1]) - 1) * 16
export const uci = (m: Move) => nameOf(m.from) + nameOf(m.to) + (m.promotion ? LETTERS[m.promotion]! : '')

export function parseFen(fen: string): Position {
  const [rows = '', turn, castling = '-', enPassant = '-'] = fen.split(' ')
  const board = new Int8Array(128)
  rows.split('/').forEach((row, i) => {
    let square = (7 - i) * 16
    for (const c of row) {
      if (c >= '1' && c <= '8') square += Number(c)
      else board[square++] = LETTERS.indexOf(c.toLowerCase()) * (c === c.toLowerCase() ? -1 : 1)
    }
  })
  return {
    board,
    turn: turn === 'w' ? 1 : -1,
    castling: castling === '-' ? '' : castling,
    enPassant: enPassant === '-' ? -1 : squareOf(enPassant),
  }
}

/** Is the square attacked by the given side? */
export function attacked(board: Int8Array, square: number, by: 1 | -1): boolean {
  for (const side of [-1, 1]) {
    const from = square - by * 16 + side
    if (!(from & 0x88) && board[from] === by * PAWN) return true
  }
  for (const step of KNIGHT_STEPS) {
    if (!((square + step) & 0x88) && board[square + step] === by * KNIGHT) return true
  }
  for (const step of ALL) {
    const straight = step === 1 || step === -1 || step === 16 || step === -16
    for (let to = square + step, distance = 1; !(to & 0x88); to += step, distance++) {
      const piece = board[to]! * by
      if (piece === 0) continue
      if (piece === QUEEN || piece === (straight ? ROOK : BISHOP) || (piece === KING && distance === 1)) return true
      break
    }
  }
  return false
}

export function inCheck(p: Position, side: 1 | -1 = p.turn): boolean {
  return attacked(p.board, p.board.indexOf(side * KING), -side as 1 | -1)
}

/** Moves that follow how the pieces move, but may leave the king in check. */
export function roughMoves(p: Position, capturesOnly = false): Move[] {
  const { board, turn } = p
  const moves: Move[] = []
  const pawnMove = (from: number, to: number) => {
    const last = to >> 4 === (turn === 1 ? 7 : 0)
    for (const promotion of last ? [QUEEN, ROOK, BISHOP, KNIGHT] : [0]) moves.push({ from, to, promotion })
  }
  for (let from = 0; from < 120; from++) {
    if (from & 0x88) continue
    const type = board[from]! * turn
    if (type <= 0) continue
    if (type === PAWN) {
      const one = from + 16 * turn
      if (board[one] === 0) {
        const last = one >> 4 === (turn === 1 ? 7 : 0)
        if (!capturesOnly || last) pawnMove(from, one)
        const two = one + 16 * turn
        if (!capturesOnly && from >> 4 === (turn === 1 ? 1 : 6) && board[two] === 0) pawnMove(from, two)
      }
      for (const to of [one - 1, one + 1]) {
        if (!(to & 0x88) && (board[to]! * turn < 0 || to === p.enPassant)) pawnMove(from, to)
      }
      continue
    }
    for (const step of STEPS[type]!) {
      for (let to = from + step; !(to & 0x88); to += step) {
        const target = board[to]! * turn
        if (target > 0) break
        if (target < 0 || !capturesOnly) moves.push({ from, to, promotion: 0 })
        if (target < 0 || type === KNIGHT || type === KING) break
      }
    }
  }
  if (!capturesOnly && p.castling) {
    const home = turn === 1 ? 4 : 116
    const enemy = -turn as 1 | -1
    const [short, long] = turn === 1 ? ['K', 'Q'] : ['k', 'q']
    const free = (...squares: number[]) => squares.every((s) => board[s] === 0)
    const safe = (...squares: number[]) => squares.every((s) => !attacked(board, s, enemy))
    if (p.castling.includes(short!) && free(home + 1, home + 2) && safe(home, home + 1)) {
      moves.push({ from: home, to: home + 2, promotion: 0 })
    }
    if (p.castling.includes(long!) && free(home - 1, home - 2, home - 3) && safe(home, home - 1)) {
      moves.push({ from: home, to: home - 2, promotion: 0 })
    }
  }
  return moves
}

const CORNERS: Record<number, string> = { 0: 'Q', 7: 'K', 112: 'q', 119: 'k', 4: 'KQ', 116: 'kq' }

/** The position after a move. The old position is not changed. */
export function play(p: Position, { from, to, promotion }: Move): Position {
  const board = p.board.slice()
  const piece = board[from]!
  const type = piece * p.turn
  board[to] = promotion ? promotion * p.turn : piece
  board[from] = 0
  if (type === PAWN && to === p.enPassant) board[to - 16 * p.turn] = 0
  if (type === KING && Math.abs(to - from) === 2) {
    const [rook, middle] = to > from ? [from + 3, from + 1] : [from - 4, from - 1]
    board[middle] = board[rook]!
    board[rook] = 0
  }
  let castling = p.castling
  for (const square of [from, to]) {
    for (const right of CORNERS[square] ?? '') castling = castling.replace(right, '')
  }
  const enPassant = type === PAWN && Math.abs(to - from) === 32 ? (from + to) / 2 : -1
  return { board, turn: -p.turn as 1 | -1, castling, enPassant }
}

export function legalMoves(p: Position): Move[] {
  return roughMoves(p).filter((m) => !inCheck(play(p, m), p.turn))
}

/** The name of a position in the book. En passant is only part of it when the capture is possible. */
export function bookKey(p: Position): string {
  const rows = []
  for (let row = 7; row >= 0; row--) {
    let text = ''
    let empty = 0
    for (let column = 0; column < 8; column++) {
      const piece = p.board[row * 16 + column]!
      if (piece === 0) { empty++; continue }
      const letter = LETTERS[Math.abs(piece)]!
      text += (empty || '') + (piece > 0 ? letter.toUpperCase() : letter)
      empty = 0
    }
    rows.push(text + (empty || ''))
  }
  const possible = p.enPassant >= 0 && legalMoves(p).some((m) => m.to === p.enPassant && Math.abs(p.board[m.from]!) === PAWN)
  return `${rows.join('/')} ${p.turn === 1 ? 'w' : 'b'} ${p.castling || '-'} ${possible ? nameOf(p.enPassant) : '-'}`
}
