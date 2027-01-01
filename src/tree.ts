// Lays out the map of my openings: one column per move, and one bar per line. Taller is more games.

import { Chess } from 'chess.js'
import data from './data/tree.json' with { type: 'json' }
import type { Colour } from './outcome.ts'

export interface Line {
  key: string // the moves, like "d2d4 d7d5"
  sans: string[]
  games: number
  score: number
  parent: Line | null
  children: Line[]
}
export interface Placed { line: Line; x: number; y: number; height: number; ribbon: string }

export function readTree(colour: Colour): Line[] {
  const found = new Map<string, Line>()
  // Short lines first, so a parent always comes before its children. Then the most played.
  const depth = (key: string) => key.split(' ').length
  const rows = [...(data[colour] as unknown as [string, number, number][])].sort((a, b) => depth(a[0]) - depth(b[0]) || b[1] - a[1])
  for (const [key, games, points] of rows) {
    const moves = key.split(' ')
    const parent = found.get(moves.slice(0, -1).join(' ')) ?? null
    const chess = new Chess()
    for (const san of parent?.sans ?? []) chess.move(san)
    const uci = moves.at(-1)!
    const { san } = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    const line: Line = { key, sans: [...(parent?.sans ?? []), san], games, score: points / games, parent, children: [] }
    parent?.children.push(line)
    found.set(key, line)
  }
  return [...found.values()]
}

export const BAR = 9

export function layOut(lines: Line[], columns: number, width: number, height: number): Placed[] {
  const total = lines.filter((l) => !l.parent).reduce((sum, l) => sum + l.games, 0)
  const scale = (height * 0.62) / total
  const step = width / columns
  const placed = new Map<Line, Placed>()
  let column = lines.filter((l) => !l.parent)
  for (let depth = 0; depth < columns && column.length; depth++) {
    const heights = column.map((l) => Math.max(1.5, l.games * scale))
    const free = height - heights.reduce((a, b) => a + b, 0)
    const gap = Math.min(16, free / Math.max(1, column.length - 1))
    let y = (free - gap * (column.length - 1)) / 2
    const used = new Map<Line, number>() // how much of the parent's bar has got its ribbon
    column.forEach((line, i) => {
      const h = heights[i]!
      const x = depth * step
      let ribbon = ''
      const from = line.parent && placed.get(line.parent)
      if (from) {
        const top = from.y + (used.get(line.parent!) ?? 0)
        used.set(line.parent!, (used.get(line.parent!) ?? 0) + h)
        const [x1, x2, half] = [from.x + BAR, x, (x - from.x - BAR) / 2]
        ribbon = `M${x1} ${top}C${x1 + half} ${top} ${x2 - half} ${y} ${x2} ${y}V${y + h}C${x2 - half} ${y + h} ${x1 + half} ${top + h} ${x1} ${top + h}Z`
      }
      placed.set(line, { line, x, y, height: h, ribbon })
      y += h + gap
    })
    column = column.flatMap((l) => l.children)
  }
  return [...placed.values()]
}

/** From -1 (I lose) to 1 (I win). Lines with few games are pulled towards the middle, because they say less. */
export function strength({ games, score }: Line): number {
  const steady = (score * games + 0.5 * 20) / (games + 20)
  return Math.max(-1, Math.min(1, (steady - 0.5) / 0.12))
}
