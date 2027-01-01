// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../src/App.tsx'
import { Game } from '../src/Game.tsx'

beforeEach(() => localStorage.clear())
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
  expect(within(screen.getByLabelText(/^Moves/)).queryAllByRole('listitem')).toHaveLength(0)
})

test('resigning ends the game and shows my results', async () => {
  const user = show()
  await type(user, 'e4')
  await waitFor(() => expect(status()).toContain('I played'))
  await user.click(screen.getByText('Resign'))
  expect(status()).toContain('You resigned')
  expect(screen.getByText(/real games with the black pieces/)).toBeDefined()
  expect(screen.queryByText('Play')).toBeNull()
  expect(await screen.findByText('I knew every position I had to move in.')).toBeDefined()
})

test('a game can start from a line in the map, and the bot moves if it is its turn', async () => {
  render(<Game start={{ you: 'black', moves: ['d4', 'd5'] }} random={() => 0} delay={0} />)
  await waitFor(() => expect(status()).toMatch(/^I played .*Your move\.$/))
  expect(within(screen.getByLabelText(/^Moves/)).getAllByRole('listitem')).toHaveLength(2)
})

test('while the bot thinks, it shows what it considers', async () => {
  render(<Game random={() => 0} delay={60_000} />)
  await type(userEvent.setup(), 'e4')
  expect(status()).toBe('I am thinking.')
  const considered = await screen.findByLabelText('What I considered')
  expect(considered.querySelector('.played')).toBeNull() // what it chose is not given away yet
})

test('a message about a wrong move goes away when the game ends', async () => {
  const user = show()
  await type(user, 'e4')
  await waitFor(() => expect(status()).toContain('I played'))
  await type(user, 'Ke3')
  expect(screen.getByRole('alert').textContent).toContain('not a legal move')
  await user.click(screen.getByText('Resign'))
  expect(screen.queryByText(/not a legal move/)).toBeNull()
  expect(document.activeElement!.textContent).toContain('You resigned')
})

test('the pieces on the board have names', async () => {
  show()
  await waitFor(() => expect(screen.getByLabelText('White king on e1')).toBeDefined())
  expect(screen.getByLabelText('Black queen on d8')).toBeDefined()
})

test('a turn cannot be skipped', async () => {
  const user = show()
  await type(user, '--')
  expect(screen.getByRole('alert').textContent).toBe('-- is not a legal move here.')
})

test('a new game clears the text and the message, also from the first position', async () => {
  const user = show()
  await type(user, 'Ke2')
  await user.click(screen.getByText('New game as White'))
  expect(screen.getByRole('alert').textContent).toBe('')
  expect((screen.getByLabelText('Or type a move') as HTMLInputElement).value).toBe('')
})

test('a new game as Black twice in a row still shows what the bot considers', async () => {
  render(<Game random={() => 0} delay={200} />)
  const user = userEvent.setup()
  await user.click(screen.getByText('New game as Black'))
  await user.click(screen.getByText('New game as Black'))
  await waitFor(() => expect(status()).toBe('I played d4. Your move.'))
  expect(screen.getByLabelText('What I considered')).toBeDefined()
  expect(within(screen.getByLabelText(/^Moves/)).getAllByRole('listitem')).toHaveLength(1)
})

// White can take on b8 with the pawn from a7.
const PROMOTING = ['a4', 'b5', 'axb5', 'a6', 'bxa6', 'h6', 'a7', 'h5']
const square = (name: string) => document.getElementById(`board-square-${name}`)!

test('a pawn on the last row becomes the piece you choose', async () => {
  render(<Game start={{ you: 'white', moves: PROMOTING }} random={() => 0} delay={60_000} />)
  const user = userEvent.setup()
  const choices = () => screen.queryByRole('group', { name: 'Choose a piece' })
  await user.click(square('a7'))
  await user.click(square('b8'))
  expect(document.activeElement!.textContent).toBe('Queen')
  await user.keyboard('{Escape}')
  expect(choices()).toBeNull()
  // Choosing another piece instead also closes it.
  await user.click(square('a7'))
  await user.click(square('b8'))
  await user.click(square('g1'))
  expect(choices()).toBeNull()
  await user.click(square('a7'))
  await user.click(square('b8'))
  await user.click(screen.getByText('Knight'))
  expect(screen.getByText('axb8=N')).toBeDefined()
})

test('after a mate, the worst move can be seen on the board', async () => {
  render(<Game start={{ you: 'black', moves: ['f3', 'e5', 'g4'] }} random={() => 0} delay={0} />)
  const user = userEvent.setup()
  await type(user, 'Qh4')
  expect(status()).toBe('Checkmate. You beat me.')
  await user.click(await screen.findByText('Show it on the board'))
  expect(screen.getByText(/The orange arrow is g4/)).toBeDefined()
  expect(await screen.findByLabelText('White pawn on g2')).toBeDefined()
  await user.click(screen.getByText('To the end'))
  expect(document.activeElement!.textContent).toBe('Checkmate. You beat me.')
})

test('a game that is going on is kept, and not thrown away without asking', async () => {
  localStorage.setItem('play-kristoffer-game', JSON.stringify({ you: 'white', moves: ['e4', 'e5'] }))
  const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
  Element.prototype.scrollIntoView = () => {}
  render(<App />)
  const user = userEvent.setup()
  expect(status()).toBe('I played e5. Your move.')
  await user.click(await screen.findByText('Play on from here', {}, { timeout: 5000 }))
  expect(ask).toHaveBeenCalledOnce()
  expect(status()).toBe('I played e5. Your move.')
  ask.mockReturnValue(true)
  await user.click(screen.getByText('Play on from here'))
  expect(status()).toBe('I played d4. Your move.')
  expect(document.activeElement).toBe(document.querySelector('.status'))
})

test.each(['nonsense', '{"you":"white","moves":["--"]}', '{"you":"white","moves":["Ke2"]}', 'null'])('a saved game that makes no sense is ignored: %s', (text) => {
  localStorage.setItem('play-kristoffer-game', text)
  render(<App />)
  expect(status()).toBe('Your move.')
})

test('the game and the position can be copied', async () => {
  render(<Game start={{ you: 'white', moves: ['e4', 'e5'] }} random={() => 0} delay={0} />)
  const user = userEvent.setup() // comes with a clipboard of its own
  await user.click(screen.getByText('Copy the game (PGN)'))
  expect(await screen.findByText('Copied.')).toBeDefined()
  expect(await navigator.clipboard.readText()).toContain('1. e4 e5')
  // The position is the one on the board, also when you look back.
  await user.click(screen.getByText('e4'))
  await user.click(screen.getByText('Copy the position (FEN)'))
  expect(await screen.findByText('Copied.')).toBeDefined()
  expect(await navigator.clipboard.readText()).toMatch(/^rnbqkbnr\/pppppppp\/8\/8\/4P3\/8\/PPPP1PPP\/RNBQKBNR b /)
})
