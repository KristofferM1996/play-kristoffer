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
  const { worst } = review(['f3', 'e5', 'g4', 'Qh4#'], 'white')
  expect(worst).toMatchObject({ ply: 2, san: 'g4', uci: 'g2g4', yours: true, pawns: expect.any(Number) })
})

test('the review counts known positions only until the first new one', () => {
  // The third position is new to me, and the next two are known again.
  const moves = 'e4 e5 Bc4 Nc6 h3 Bc5 d3 d6 Nc3 f6'.split(' ')
  expect(review(moves, 'white')).toMatchObject({ known: 2, left: true })
  expect(review(['e4', 'e5', 'Nf3', 'Nc6'], 'white')).toMatchObject({ known: 2, left: false })
})
