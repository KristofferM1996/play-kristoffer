import { Component, lazy, Suspense, useRef, useState, type ReactNode } from 'react'
import { facts } from './chess/player.ts'
import { Game } from './Game.tsx'
import { number } from './look.tsx'
import type { Start } from './useGame.ts'

// The game is ready first. The rest is fetched after it.
const Quiz = lazy(() => import('./Quiz.tsx').then((m) => ({ default: m.Quiz })))
const Openings = lazy(() => import('./Openings.tsx').then((m) => ({ default: m.Openings })))
const Facts = lazy(() => import('./Facts.tsx').then((m) => ({ default: m.Facts })))
const Built = lazy(() => import('./Built.tsx').then((m) => ({ default: m.Built })))

/** If one part cannot be fetched, the rest of the page still works. */
class Part extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  render() {
    if (this.state.failed) return <p>This part did not load. <button onClick={() => location.reload()}>Load the page again</button></p>
    return <Suspense>{this.props.children}</Suspense>
  }
}

export function App() {
  const [mode, setMode] = useState<'game' | 'quiz'>('game')
  const [game, setGame] = useState<{ id: number; start?: Start }>({ id: 0 })
  const top = useRef<HTMLDivElement>(null)

  function playFrom(start: Start) {
    setGame({ id: game.id + 1, start })
    setMode('game')
    top.current?.scrollIntoView({ block: 'start' })
  }

  return (
    <main>
      <div className="stage">
        <div className="wrap">
          <header>
            <h1>Play Kristoffer</h1>
            <p>
              I have played {number(facts.games)} rapid games since 2021. This bot learned from them, habits and mistakes
              included. <a href="#built">See how it is built</a>
            </p>
            <div className="modes" role="group" aria-label="Choose what to do">
              <button aria-pressed={mode === 'game'} onClick={() => setMode('game')}><strong>Play me</strong><span>A full game of chess</span></button>
              <button aria-pressed={mode === 'quiz'} onClick={() => setMode('quiz')}><strong>Guess my move</strong><span>One minute, no chess skills needed</span></button>
            </div>
          </header>
          <div ref={top}>
            {/* The game stays in place, so it is still there after a round of guessing. */}
            <div hidden={mode !== 'game'}><Game key={game.id} start={game.start} /></div>
            {mode === 'quiz' && <Part><Quiz /></Part>}
          </div>
          <Part><Openings onPlay={playFrom} /></Part>
        </div>
      </div>
      <div className="wrap">
        <Part><Facts /><Built /></Part>
      </div>
    </main>
  )
}
