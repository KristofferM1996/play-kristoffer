import { Chess } from 'chess.js'
import { useMemo, useState, type CSSProperties } from 'react'
import { facts as book } from './chess/player.ts'
import facts from './data/facts.json' with { type: 'json' }
import { Board, number, percent } from './look.tsx'

const squares = facts.mateSquares as Record<string, number>
const most = Math.max(...Object.values(squares))
const pieces = facts.matePieces as Record<string, number>
const worst = facts.openings.at(-1)!

function MateMap() {
  const [shown, setShown] = useState('')
  const top = Object.keys(squares)[0]!
  const square = shown || top
  return (
    <figure>
      <h3>Where kings go to die</h3>
      <p>I have given checkmate {number(facts.mates)} times. The stronger the colour, the more kings were caught there.</p>
      <div className="map" onMouseLeave={() => setShown('')} role="img" aria-label={`Map of the board. The most common square is ${top}, with ${squares[top]} checkmates.`}>
        {[8, 7, 6, 5, 4, 3, 2, 1].flatMap((row) => [...'abcdefgh'].map((column) => {
          const name = column + row
          return <span key={name} style={{ '--share': (squares[name] ?? 0) / most } as CSSProperties} className={name === square ? 'shown' : undefined} onMouseEnter={() => setShown(name)} onClick={() => setShown(name)} />
        }))}
      </div>
      <figcaption><strong>{square}</strong>: {squares[square] ?? 0} {squares[square] === 1 ? 'king' : 'kings'}</figcaption>
    </figure>
  )
}

function Openings() {
  return (
    <figure>
      <h3>How to beat me</h3>
      <p>Play the {worst.name}. I score only {percent(worst.score)} against it. A draw counts as half a win.</p>
      <table className="bars">
        <thead><tr><th scope="col">Opening</th><th scope="col">My score</th><th scope="col">Games</th></tr></thead>
        <tbody>
          {facts.openings.map((o) => (
            <tr key={o.name} className={o === worst ? 'played' : undefined}>
              <th scope="row">{o.name} <small>as {o.white ? 'White' : 'Black'}</small></th>
              <td><span className="bar" style={{ '--part': o.score } as CSSProperties} />{percent(o.score)}</td>
              <td>{o.games}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

function FastestMate() {
  const { moves, white } = facts.fastest
  const [at, setAt] = useState(moves.length)
  const chess = useMemo(() => {
    const c = new Chess()
    for (const m of moves.slice(0, at)) c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] })
    return c
  }, [at])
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
        <span aria-live="polite">{last ? `${Math.ceil(at / 2)}${at % 2 ? '.' : '...'} ${last.san}` : 'The start'}</span>
      </div>
    </figure>
  )
}

export function Facts() {
  return (
    <section>
      <h2>What {number(book.games)} games say about me</h2>
      <p className="lead">The queen gives {percent(pieces.queen! / facts.mates)} of my checkmates. My own king has given {pieces.king}.</p>
      <div className="facts"><Openings /><MateMap /><FastestMate /></div>
    </section>
  )
}
