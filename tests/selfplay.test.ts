import { expect, test } from 'vitest'
import { bookKey, legalMoves, parseFen, play, type Move, uci } from '../src/chess/board.ts'
import { choose } from '../src/chess/player.ts'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

test.each([7, 8, 9])('10 games against itself have only legal moves, with dice %i', (start) => {
  let seed = start
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let game = 0; game < 10; game++) {
    let p = parseFen(START)
    let mine: string | undefined, theirs: string | undefined, captured = false
    for (let ply = 0; ply < 150 && legalMoves(p).length; ply++) {
      const picked: string = choose(bookKey(p), { mine, theirs, captured }, random).uci
      const move: Move | undefined = legalMoves(p).find((m) => uci(m) === picked)
      expect(move, `${bookKey(p)} ${picked}`).toBeDefined()
      captured = p.board[move!.to] !== 0
      ;[mine, theirs] = [theirs, picked]
      p = play(p, move!)
    }
  }
}, 60_000)
