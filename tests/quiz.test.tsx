// @vitest-environment jsdom
import { Chess } from 'chess.js'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test } from 'vitest'
import questions from '../src/data/quiz.json' with { type: 'json' }
import { describe as inWords, describeAll, explain, Quiz } from '../src/Quiz.tsx'

afterEach(cleanup)

test('every question has three legal moves, and one of them is mine', () => {
  for (const { fen, options, played, bot } of questions) {
    const legal = new Chess(`${fen} 0 1`).moves({ verbose: true }).map((m) => m.lan)
    expect(new Set(options).size).toBe(3)
    expect(options.every((o) => legal.includes(o)), fen).toBe(true)
    expect(options).toContain(played)
    expect(options).toContain(bot)
  }
})

test('moves are written in words', () => {
  expect(inWords('4k3/8/8/3p4/8/2N5/8/4K2R w K -', 'c3d5')).toBe('Knight takes pawn on d5')
  expect(inWords('4k3/8/8/3p4/8/2N5/8/4K2R w K -', 'e1g1')).toBe("Castle on the king's side")
  expect(inWords('6k1/5ppp/8/8/8/8/8/R5K1 w - -', 'a1a8')).toBe('Rook to a8, checkmate')
})

test('no question has two answers with the same words', () => {
  for (const q of questions) expect(new Set(describeAll(q)).size, q.fen).toBe(3)
})

test('every answer has a reason', () => {
  for (const q of questions) {
    expect(explain(q)).toMatch(/\.$/)
    expect(new Chess(`${q.fen} 0 1`).moves({ verbose: true }).map((m) => m.lan)).toContain(q.best)
  }
})

test('a round counts right and wrong answers', async () => {
  const user = userEvent.setup()
  render(<Quiz random={() => 0} />)
  for (const [i, q] of questions.slice(0, 5).entries()) {
    const pick = i === 0 ? q.options.find((o) => o !== q.played)! : q.played
    await user.click(screen.getByText(describeAll(q)[q.options.indexOf(pick)]!))
    expect(screen.getByText(i === 0 ? /No, I played/ : 'Right!')).toBeDefined()
    // The keyboard goes on to the next step, and does not start over at the top of the page.
    expect(document.activeElement!.textContent).toBe(i === 4 ? 'See the result' : 'Next position')
    await user.click(screen.getByText(i === 4 ? 'See the result' : 'Next position'))
  }
  expect(document.activeElement!.tagName).toBe('H2')
  expect(document.querySelector('.score')!.textContent).toBe('4 of 5')
})
