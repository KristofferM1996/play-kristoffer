import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { myRecord } from './chess/player.ts'
import { Board, number, percent, sanOf, useFocusOn } from './look.tsx'
import type { Colour } from './outcome.ts'
import { review } from './review.ts'
import { useGame, type Start, type Thought } from './useGame.ts'

const PROMOTIONS = [['q', 'Queen'], ['r', 'Rook'], ['b', 'Bishop'], ['n', 'Knight']] as const
const NEW: Start = { you: 'white', moves: [] }

function ThoughtPanel({ thought }: { thought: Thought }) {
  const { known, options, fen, san } = thought
  return (
    <>
      <p className="known">
        {known
          ? <>I have been here <strong>{number(known.visits)}</strong> times, and scored {percent(known.points / known.visits)}.</>
          : <>This is new to me, so I am guessing what I would play.</>}
      </p>
      <ol className="options" aria-label="What I considered">
        {options.slice(0, 4).map((o) => {
          const name = sanOf(fen, o.uci)
          return (
            <li key={o.uci} className={name === san ? 'played' : undefined}>
              <span>{name}</span>
              <span className="bar" style={{ '--part': o.chance } as CSSProperties} />
              <span>{o.chance < 0.005 ? '<1%' : percent(o.chance)}</span>
            </li>
          )
        })}
      </ol>
      {!options.slice(0, 4).some((o) => sanOf(fen, o.uci) === san) && <p className="quiet">I went for {san}, which is rare for me.</p>}
    </>
  )
}

function Summary({ moves, you }: { moves: string[]; you: Colour }) {
  const { known, worst } = useMemo(() => review(moves, you), [moves, you])
  const me: Colour = you === 'white' ? 'black' : 'white'
  const record = myRecord(me)
  const games = record.wins + record.draws + record.losses
  return (
    <ul className="summary">
      <li>
        {known === 0 ? 'You took me somewhere new from the first move.'
          : known === 1 ? 'I had played 1 of my moves here before.'
          : `I had been in the first ${known} positions before. After that I was on my own.`}
      </li>
      {worst && (
        <li>
          The most expensive move was {worst.yours ? 'yours' : 'mine'}: <strong>{worst.number}{worst.yours === (you === 'white') ? '. ' : '...'}{worst.san}</strong>.
          {' '}{worst.better} was better.
        </li>
      )}
      <li>
        In {number(games)} real games with the {me} pieces, I won {percent(record.wins / games)},
        drew {percent(record.draws / games)} and lost {percent(record.losses / games)}.
      </li>
    </ul>
  )
}

export function Game({ start = NEW, random = Math.random, delay = 1100 }: { start?: Start; random?: () => number; delay?: number }) {
  const game = useGame(start, random, delay)
  const { you, moves, last, result, yourTurn, thought } = game
  const [selected, setSelected] = useState<string | null>(null)
  const [promotion, setPromotion] = useState<{ from: string; to: string } | null>(null)
  const [typed, setTyped] = useState('')
  const [problem, setProblem] = useState('')
  const listEnd = useRef<HTMLLIElement>(null)
  const thinking = !yourTurn && !result
  const status = useFocusOn<HTMLParagraphElement>(result)

  useEffect(() => {
    setSelected(null)
    setPromotion(null)
    setProblem('')
    const list = listEnd.current?.parentElement
    if (list) list.scrollTop = list.scrollHeight
  }, [game.fen, result])

  function move(from: string, to: string, piece?: string): boolean {
    const possible = game.movesFrom(from).filter((m) => m.to === to)
    if (possible.length === 0) return false
    if (possible[0]!.promotion && !piece) {
      setPromotion({ from, to })
      return false
    }
    return game.play(possible.find((m) => m.promotion === piece)!.san)
  }

  function click(square: string) {
    if (selected && move(selected, square)) return
    setSelected(square !== selected && game.movesFrom(square).length ? square : null)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const text = typed.trim()
    if (game.play(text)) setTyped('')
    else setProblem(`${text || 'That'} is not a legal move here.`)
  }

  const marks: Record<string, CSSProperties> = {}
  if (last) for (const s of [last.from, last.to]) marks[s] = { background: 'var(--mark)' }
  if (selected) {
    marks[selected] = { background: 'var(--mark)' }
    for (const m of game.movesFrom(selected)) {
      marks[m.to] = { background: `radial-gradient(circle, var(--dot) ${m.captured ? '34%' : '22%'}, transparent 0)` }
    }
  }
  // While the bot thinks, its candidates are arrows. The more likely, the stronger.
  const arrows = thinking && thought?.fen === game.fen
    ? thought.options.slice(0, 4).filter((o) => o.chance >= 0.03).map((o) => ({
        startSquare: o.uci.slice(0, 2),
        endSquare: o.uci.slice(2, 4),
        color: `rgb(214 67 15 / ${0.3 + 0.7 * o.chance})`,
      }))
    : []
  const pairs = Array.from({ length: Math.ceil(moves.length / 2) }, (_, i) => moves.slice(i * 2, i * 2 + 2))

  return (
    <div className="game">
      <Board
        id="board"
        position={game.fen}
        boardOrientation={you}
        squareStyles={marks}
        arrows={arrows}
        canDragPiece={({ piece }) => yourTurn && piece.pieceType[0] === you[0]}
        onSquareClick={({ square }) => click(square)}
        onPieceDrop={({ sourceSquare, targetSquare }) => !!targetSquare && move(sourceSquare, targetSquare)}
      />

      <div className="side">
        <p className="status" role="status" ref={status} tabIndex={-1}>
          {result ?? (thinking ? 'I am thinking.' : last ? `I played ${last.san}. Your move.` : 'Your move.')}
          {!result && game.chess.isCheck() && ' Check!'}
        </p>

        {promotion && (
          <div className="buttons" role="group" aria-label="Choose a piece">
            {PROMOTIONS.map(([piece, name]) => <button key={piece} onClick={() => move(promotion.from, promotion.to, piece)}>{name}</button>)}
          </div>
        )}

        {result ? <Summary moves={moves} you={you} /> : thought ? <ThoughtPanel thought={thought} /> : (
          <p>Drag a piece, or click it and then a square. While I think, you see the moves I consider as arrows.</p>
        )}

        <form onSubmit={submit}>
          <label htmlFor="move">Or type a move</label>
          <div className="buttons">
            <input id="move" value={typed} onChange={(e) => { setTyped(e.target.value); setProblem('') }} placeholder="Nf3" autoComplete="off" autoCapitalize="off" spellCheck={false} aria-describedby="problem" />
            <button disabled={!yourTurn}>Play</button>
          </div>
          <p id="problem" role="alert">{problem}</p>
        </form>

        <ol className="moves" aria-label="Moves" tabIndex={0}>
          {pairs.map(([white, black], i) => (
            <li key={i} ref={i === pairs.length - 1 ? listEnd : undefined}><span>{white}</span><span>{black}</span></li>
          ))}
        </ol>

        <div className="buttons">
          <button onClick={() => game.begin('white')}>New game as White</button>
          <button onClick={() => game.begin('black')}>New game as Black</button>
          <button onClick={game.takeBack} disabled={!yourTurn || moves.length < 2}>Take back</button>
          <button onClick={game.resign} disabled={!!result || moves.length < 2}>Resign</button>
        </div>
      </div>
    </div>
  )
}
