import { Chess } from 'chess.js'
import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import data from './data/facts.json' with { type: 'json' }
import { Board, number, percent } from './look.tsx'
import { parts } from './notation.ts'

interface Opening { name: string; white: boolean; games: number; score: number }
// Somebody with few games may have no checkmates, or no opening they have played often.
const openings: Opening[] = data.openings
const fastest: { white: boolean; moves: string[] } | null = data.fastest
const squares = data.mateSquares as Record<string, number>
const pieces = data.matePieces as Record<string, number>
const most = Math.max(1, ...Object.values(squares))
const SHOWN = 7 // rows in the table of openings
const ROWS = [8, 7, 6, 5, 4, 3, 2, 1]
const COLUMNS = [...'abcdefgh']
const STEPS: Record<string, [column: number, row: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }
const kings = (square: string) => `${squares[square] ?? 0} ${squares[square] === 1 ? 'king' : 'kings'}`

function MateMap() {
  const top = Object.keys(squares)[0] ?? 'g8'
  const [square, setSquare] = useState(top)
  const map = useRef<HTMLDivElement>(null)

  // Tab goes to one square, and the arrow keys go on from there.
  function walk(event: KeyboardEvent) {
    const step = STEPS[event.key]
    if (!step) return
    event.preventDefault()
    const column = COLUMNS[COLUMNS.indexOf(square[0]!) + step[0]]
    const row = Number(square[1]) + step[1]
    if (!column || row < 1 || row > 8) return
    setSquare(column + row)
    map.current?.querySelector<HTMLElement>(`[data-name=${column + row}]`)?.focus()
  }

  return (
    <figure>
      <h3>Where kings go to die</h3>
      <p>I have given checkmate {number(data.mates)} times. The stronger the colour, the more kings were caught there.</p>
      <div className="map" ref={map} onMouseLeave={() => setSquare(top)} onKeyDown={walk} role="group" aria-label="Map of the board. Use the arrow keys to move around.">
        {ROWS.flatMap((row) => [
          <i key={row} aria-hidden="true">{row}</i>,
          ...COLUMNS.map((column) => {
            const name = column + row
            return (
              <button key={name} data-name={name} aria-label={`${name}: ${kings(name)}`} tabIndex={name === square ? 0 : -1}
                style={{ '--share': (squares[name] ?? 0) / most } as CSSProperties} className={name === square ? 'shown' : undefined}
                onMouseEnter={() => setSquare(name)} onFocus={() => setSquare(name)} onClick={() => setSquare(name)} />
            )
          }),
        ])}
        <i />
        {COLUMNS.map((column) => <i key={column} aria-hidden="true">{column}</i>)}
      </div>
      <figcaption><strong>{square}</strong>: {kings(square)}</figcaption>
    </figure>
  )
}

function Openings() {
  const worst = openings.at(-1)!
  return (
    <figure>
      <h3>How to beat me</h3>
      <p>
        {worst.white ? `Take the black pieces, and go for the ${worst.name}.` : `Take the white pieces, and play the ${worst.name}.`}
        {' '}I score only {percent(worst.score)} there. A draw counts as half a win.
      </p>
      <table className="bars">
        <thead><tr><th scope="col">Opening</th><th scope="col">My score</th><th scope="col">Games</th></tr></thead>
        <tbody>
          {openings.slice(-SHOWN).map((o) => (
            <tr key={`${o.name} ${o.white}`} className={o === worst ? 'played' : undefined}>
              <th scope="row">{o.name} <small>as {o.white ? 'White' : 'Black'}</small></th>
              <td><span className="bar" style={{ '--part': o.score } as CSSProperties} />{percent(o.score)}</td>
              <td>{number(o.games)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="quiet">{openings.length > SHOWN ? `My ${SHOWN} worst of the ${openings.length} openings` : 'The openings'} I have had in at least 100 games.</p>
    </figure>
  )
}

function FastestMate({ moves, white }: { moves: string[]; white: boolean }) {
  const [at, setAt] = useState(moves.length)
  const chess = useMemo(() => {
    const c = new Chess()
    for (const m of moves.slice(0, at)) c.move(parts(m))
    return c
  }, [moves, at])
  const last = chess.history({ verbose: true }).at(-1)
  return (
    <figure>
      <h3>My fastest checkmate</h3>
      <p>It took {Math.ceil(moves.length / 2)} moves, with the {white ? 'white' : 'black'} pieces.</p>
      <Board id="fastest" position={chess.fen()} boardOrientation={white ? 'white' : 'black'} allowDragging={false}
        squareStyles={last ? { [last.from]: { background: 'var(--mark)' }, [last.to]: { background: 'var(--mark)' } } : {}} />
      <div className="buttons">
        <button onClick={() => setAt(0)} disabled={at === 0}>Start</button>
        <button onClick={() => setAt(at - 1)} disabled={at === 0}>Back</button>
        <button onClick={() => setAt(at + 1)} disabled={at === moves.length}>Next</button>
        <span aria-live="polite">{last ? `${Math.ceil(at / 2)}${at % 2 ? '. ' : '... '}${last.san}` : 'The start'}</span>
      </div>
    </figure>
  )
}

export function Facts() {
  return (
    <section>
      <h2>What {number(data.games)} games say about me</h2>
      {data.mates > 0 && (
        <p className="lead">The queen gives {percent((pieces.queen ?? 0) / data.mates)} of my checkmates. A pawn has given {pieces.pawn ?? 0}.</p>
      )}
      <div className="facts">
        {openings.length > 0 && <Openings />}
        {data.mates > 0 && <MateMap />}
        {fastest && <FastestMate {...fastest} />}
      </div>
    </section>
  )
}
