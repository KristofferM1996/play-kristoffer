import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import facts from './data/facts.json' with { type: 'json' }
import results from './data/results.json' with { type: 'json' }
import { Game } from './Game.tsx'
import { number, percent } from './look.tsx'
import { inProgress, load } from './saved.ts'
import type { Start } from './useGame.ts'

// The game is ready first. The rest is fetched after it.
const Quiz = lazy(() => import('./Quiz.tsx').then((m) => ({ default: m.Quiz })))
const Openings = lazy(() => import('./Openings.tsx').then((m) => ({ default: m.Openings })))
const Facts = lazy(() => import('./Facts.tsx').then((m) => ({ default: m.Facts })))
const Built = lazy(() => import('./Built.tsx').then((m) => ({ default: m.Built })))

/** A link to #built arrives before that part does, and every part that comes in moves the others. So the page goes
    there again each time its height changes, until you do something yourself or the parts have had time to arrive. */
function followLink() {
  const id = location.hash.slice(1)
  if (!id) return
  let timer: ReturnType<typeof setTimeout> | undefined
  const observer = new ResizeObserver(() => {
    // A tab in the background is not drawn, so the time starts when this is called first.
    timer ??= setTimeout(stop, 10_000)
    document.getElementById(id)?.scrollIntoView()
  })
  const events = ['wheel', 'touchstart', 'pointerdown', 'keydown']
  const stop = () => {
    observer.disconnect()
    clearTimeout(timer)
    for (const event of events) removeEventListener(event, stop)
  }
  for (const event of events) addEventListener(event, stop, { passive: true })
  observer.observe(document.body)
  return stop
}

/** If one part cannot be fetched, the rest of the page still works. */
class Part extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  render() {
    if (this.state.failed) return <p>This part did not load. <button onClick={() => location.reload()}>Load the page again</button></p>
    return <Suspense fallback={<p className="quiet" role="status">Loading…</p>}>{this.props.children}</Suspense>
  }
}

export function App() {
  const [mode, setMode] = useState<'game' | 'quiz'>('game')
  const [game, setGame] = useState<{ id: number; start?: Start }>(() => ({ id: 0, start: load() }))
  const top = useRef<HTMLDivElement>(null)

  useEffect(followLink, [])

  function playFrom(start: Start) {
    if (inProgress() && !confirm('You have a game going. Leave it and play from here?')) return
    setGame((old) => ({ id: old.id + 1, start }))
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
              included. It guesses {percent(results.style.first)} of my moves in games it has not seen. Random moves get {percent(results.random.first)}. <a href="#built">See how it is built</a>
            </p>
            <div className="modes" role="group" aria-label="Choose what to do">
              <button aria-pressed={mode === 'game'} onClick={() => setMode('game')}><strong>Play me</strong><span>A full game of chess</span></button>
              <button aria-pressed={mode === 'quiz'} onClick={() => setMode('quiz')}><strong>Guess my move</strong><span>One minute, no chess skills needed</span></button>
            </div>
          </header>
          <div ref={top}>
            {/* The game stays in place, so it is still there after a round of guessing. */}
            <div hidden={mode !== 'game'}><Game key={game.id} start={game.start} focus={game.id > 0} /></div>
            {mode === 'quiz' && <Part><Quiz /></Part>}
          </div>
          <Part><Openings onPlay={playFrom} /></Part>
        </div>
      </div>
      <div className="wrap">
        <Part><Facts /></Part>
        <Part><Built /></Part>
      </div>
    </main>
  )
}
