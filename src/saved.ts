// Keeps the game that is going on, so it is still there after the page is loaded again.

import { replay } from './outcome.ts'
import type { Start } from './useGame.ts'

const KEY = 'play-kristoffer-game'
let current: Start | null = null // also works when the browser does not allow storage

export function save(game: Start | null) {
  current = game
  try {
    if (game) localStorage.setItem(KEY, JSON.stringify(game))
    else localStorage.removeItem(KEY)
  } catch { /* the game goes on, it is just not kept */ }
}

/** Is there a game where you have made a move, and that is not finished? */
export const inProgress = () => current !== null

/** The game from last time. Anything that is not a legal game is ignored. */
export function load(): Start | undefined {
  try {
    const { you, moves } = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Start
    if ((you !== 'white' && you !== 'black') || moves.includes('--')) return undefined
    if (replay(moves).isGameOver()) return undefined
    return { you, moves, resumed: true }
  } catch {
    return undefined
  }
}
