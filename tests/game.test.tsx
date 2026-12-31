// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test } from 'vitest'
import { Game } from '../src/Game.tsx'

afterEach(cleanup)
const show = () => { render(<Game random={() => 0} delay={0} />); return userEvent.setup() }
const type = async (user: ReturnType<typeof userEvent.setup>, move: string) => {
  await user.type(screen.getByLabelText('Or type a move'), `${move}{Enter}`)
}
// The board library has a hidden status line of its own.
const status = () => document.querySelector('.status')!.textContent

test('you play a move, and the bot answers with my usual move and says how often', async () => {
  const user = show()
  await type(user, 'e4')
  await waitFor(() => expect(status()).toBe('I played e5. Your move.'))
  expect(screen.getByText(/I have been here/)).toBeDefined()
  expect(within(screen.getByLabelText('What I considered')).getAllByRole('listitem')[0]!.textContent).toContain('e5')
})

test('an illegal move is explained and changes nothing', async () => {
  const user = show()
  await type(user, 'Ke2')
  expect(screen.getByRole('alert').textContent).toBe('Ke2 is not a legal move here.')
  expect(status()).toBe('Your move.')
})

test('with Black, the bot starts with d4', async () => {
  const user = show()
  await user.click(screen.getByText('New game as Black'))
  await waitFor(() => expect(status()).toBe('I played d4. Your move.'))
})

test('take back removes both moves', async () => {
  const user = show()
  await type(user, 'e4')
  await waitFor(() => expect(status()).toContain('I played'))
  await user.click(screen.getByText('Take back'))
  expect(status()).toBe('Your move.')
  expect(within(screen.getByLabelText('Moves')).queryAllByRole('listitem')).toHaveLength(0)
})

test('resigning ends the game and shows my results', async () => {
  const user = show()
  await type(user, 'e4')
  await waitFor(() => expect(status()).toContain('I played'))
  await user.click(screen.getByText('Resign'))
  expect(status()).toContain('You resigned')
  expect(screen.getByText(/real games with the black pieces/)).toBeDefined()
  expect((screen.getByText('Play') as HTMLButtonElement).disabled).toBe(true)
})

test('a game can start from a line in the map, and the bot moves if it is its turn', async () => {
  render(<Game start={{ you: 'black', moves: ['d4', 'd5'] }} random={() => 0} delay={0} />)
  await waitFor(() => expect(status()).toMatch(/^I played .*Your move\.$/))
  expect(within(screen.getByLabelText('Moves')).getAllByRole('listitem')).toHaveLength(2)
})

test('while the bot thinks, it shows what it considers', async () => {
  render(<Game random={() => 0} delay={60_000} />)
  await type(userEvent.setup(), 'e4')
  expect(status()).toBe('I am thinking.')
  expect(screen.getByLabelText('What I considered')).toBeDefined()
})

test('a message about a wrong move goes away when the game ends', async () => {
  const user = show()
  await type(user, 'e4')
  await waitFor(() => expect(status()).toContain('I played'))
  await type(user, 'Ke3')
  expect(screen.getByRole('alert').textContent).toContain('not a legal move')
  await user.click(screen.getByText('Resign'))
  expect(screen.getByRole('alert').textContent).toBe('')
  expect(document.activeElement!.textContent).toContain('You resigned')
})

test('the pieces on the board have names', async () => {
  show()
  await waitFor(() => expect(screen.getByLabelText('White king on e1')).toBeDefined())
  expect(screen.getByLabelText('Black queen on d8')).toBeDefined()
})
