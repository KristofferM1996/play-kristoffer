import { expect, test } from 'vitest'
import { outcome, replay } from '../src/outcome.ts'
import { review } from '../src/review.ts'

const foolsMate = replay(['f3', 'e5', 'g4', 'Qh4#'])

test('the winner is the side that gave mate', () => {
  expect(outcome(foolsMate, 'white', false)).toBe('Checkmate. I win.')
  expect(outcome(foolsMate, 'black', false)).toBe('Checkmate. You beat me.')
})

test('the same position three times is a draw', () => {
  const back = ['Nf3', 'Nf6', 'Ng1', 'Ng8']
  expect(outcome(replay([...back, ...back]), 'white', false)).toBe('It is a draw.')
  expect(outcome(replay(back), 'white', false)).toBeNull()
})

test('the review finds the move that lost the game', () => {
  const { known, worst } = review(['f3', 'e5', 'g4', 'Qh4#'], 'white')
  expect(known).toBeGreaterThanOrEqual(0)
  expect(worst).toMatchObject({ number: 2, san: 'g4', yours: true })
})
