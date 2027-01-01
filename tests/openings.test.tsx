// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { Openings } from '../src/Openings.tsx'
import { layOut, readTree } from '../src/tree.ts'

afterEach(cleanup)

test.each(['white', 'black'] as const)('a line never has more games than the line it came from: %s', (side) => {
  for (const line of readTree(side)) {
    expect(line.children.reduce((sum, c) => sum + c.games, 0)).toBeLessThanOrEqual(line.games)
    expect(line.score).toBeGreaterThanOrEqual(0)
    expect(line.score).toBeLessThanOrEqual(1)
  }
})

test.each([[7, 1000], [4, 400]])('bars in the same column do not overlap, with %i columns', (columns, width) => {
  for (const side of ['white', 'black'] as const) {
    const placed = layOut(readTree(side), columns, width, 560)
    for (let i = 1; i < placed.length; i++) {
      const [a, b] = [placed[i - 1]!, placed[i]!]
      if (a.x === b.x) expect(b.y).toBeGreaterThanOrEqual(a.y + a.height)
      expect(b.y + b.height).toBeLessThanOrEqual(560.01)
    }
  }
})

test('you can follow a line and play on from it with the other pieces', async () => {
  const user = userEvent.setup()
  const onPlay = vi.fn()
  render(<Openings onPlay={onPlay} />)
  await user.click(screen.getByRole('button', { name: /^d5/ }))
  expect(screen.getByText('1. d4 d5')).toBeDefined()
  await user.click(screen.getByText('Play on from here'))
  expect(onPlay).toHaveBeenCalledWith({ you: 'black', moves: ['d4', 'd5'] })
})

test('the buttons lead to every line on the map, and the total counts all games', async () => {
  const user = userEvent.setup()
  render(<Openings onPlay={vi.fn()} />)
  await user.click(screen.getByText('I am Black'))
  expect(document.activeElement!.textContent).toBe('I am Black')
  expect(screen.getByText(/^2,980 games/)).toBeDefined()
  await user.click(screen.getByText('Other first moves'))
  await user.click(screen.getByText('Show 2 more'))
  const names = [...document.querySelectorAll('.line .buttons button small')].map((b) => b.parentElement!.textContent)
  expect(names).toHaveLength(readTree('black').filter((l) => !l.parent).length)
  await user.click(screen.getByRole('button', { name: /^Nc3/ }))
  expect(document.activeElement!.textContent).toBe('1. Nc3')
})
