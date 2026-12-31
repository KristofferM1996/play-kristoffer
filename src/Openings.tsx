import { Chess } from 'chess.js'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { Board, number, percent, useFocusOn } from './look.tsx'
import type { Colour } from './outcome.ts'
import { BAR, layOut, readTree, strength, type Line } from './tree.ts'
import type { Start } from './useGame.ts'

const wide = typeof matchMedia === 'function' ? matchMedia('(min-width: 52rem)') : null
const useWide = () => useSyncExternalStore(
  (changed) => { wide?.addEventListener('change', changed); return () => wide?.removeEventListener('change', changed) },
  () => wide?.matches ?? true,
)

const colour = (line: Line) => {
  const s = strength(line)
  return `color-mix(in oklab, var(${s < 0 ? '--lose' : '--win'}) ${Math.round(Math.abs(s) * 100)}%, var(--even))`
}
const numbered = (sans: string[]) => sans.map((san, i) => (i % 2 ? san : `${i / 2 + 1}. ${san}`)).join(' ')
const related = (a: Line, b: Line) => (a.key + ' ').startsWith(b.key + ' ') || (b.key + ' ').startsWith(a.key + ' ')

export function Openings({ onPlay }: { onPlay: (start: Start) => void }) {
  const [side, setSide] = useState<Colour>('white')
  const [chosen, setChosen] = useState<string | null>(null)
  const [hovered, setHovered] = useState<Line | null>(null)
  const [columns, width, height] = useWide() ? [7, 1000, 560] : [4, 400, 560]

  const lines = useMemo(() => readTree(side), [side])
  const placed = useMemo(() => layOut(lines, columns, width, height), [lines, columns, width, height])
  const line = lines.find((l) => l.key === chosen) ?? lines[0]!
  const shown = hovered ?? line
  const title = useFocusOn<HTMLHeadingElement>(chosen)
  const total = lines.filter((l) => !l.parent).reduce((sum, l) => sum + l.games, 0)
  const fen = useMemo(() => {
    const chess = new Chess()
    for (const san of shown.sans) chess.move(san)
    return chess.fen()
  }, [shown])

  function show(next: Colour) {
    setSide(next)
    setChosen(null)
    setHovered(null)
  }

  return (
    <section className="openings">
      <div className="heading">
        <div>
          <h2>Every way I open a game</h2>
          <p>{number(total)} games with the {side} pieces, move by move. Pick a line to see the position, and play on from there.</p>
        </div>
        <div className="buttons" role="group" aria-label="My pieces">
          {(['white', 'black'] as const).map((c) => (
            <button key={c} aria-pressed={side === c} onClick={() => show(c)}>I am {c === 'white' ? 'White' : 'Black'}</button>
          ))}
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Map of my openings. The buttons below lead through the same lines." onMouseLeave={() => setHovered(null)}>
        {placed.map(({ line: l, x, y, height: h, ribbon }) => (
          <g key={l.key} className={related(l, shown) ? 'on' : undefined} style={{ color: colour(l) }} onMouseEnter={() => setHovered(l)} onClick={() => { setChosen(l.key); setHovered(null) }}>
            <path d={ribbon} className="ribbon" />
            <rect x={x} y={y} width={BAR} height={h} rx={Math.min(2, h / 2)} />
            {/* Thin bars are hard to hit, so each has a larger invisible one. */}
            <rect x={x - 4} y={y - 2} width={width / columns - 10} height={h + 4} className="hit" />
            {h >= 9 && <text x={x + BAR + 5} y={y + h / 2}>{l.sans.at(-1)}</text>}
          </g>
        ))}
      </svg>
      <p className="legend"><span>Goes badly for me</span><i /><span>Goes well for me</span></p>

      <div className="line">
        <Board id="line" position={fen} boardOrientation={side} allowDragging={false} showAnimations={false} />
        <div>
          <h3 ref={title} tabIndex={-1}>{numbered(shown.sans)}</h3>
          <p>I have been here in {number(shown.games)} games, and scored {percent(shown.score)}. A draw counts as half a win.</p>
          {line.children.length > 0 && (
            <>
              <p className="quiet">{(line.sans.length % 2 === 0) === (side === 'white') ? 'My next move' : 'Their next move'}</p>
              <div className="buttons">
                {line.children.slice(0, 6).map((c) => <button key={c.key} onClick={() => setChosen(c.key)}>{c.sans.at(-1)} <small>{number(c.games)}</small></button>)}
              </div>
            </>
          )}
          <div className="buttons">
            <button className="main" onClick={() => onPlay({ you: side === 'white' ? 'black' : 'white', moves: line.sans })}>Play on from here</button>
            {line.parent && <button onClick={() => setChosen(line.parent!.key)}>Back one move</button>}
          </div>
        </div>
      </div>
    </section>
  )
}
