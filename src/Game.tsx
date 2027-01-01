import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import type { Thought } from './answer.ts'
import { ask } from './brain.ts'
import facts from './data/facts.json' with { type: 'json' }
import { Board, number, percent, useFocusOn } from './look.tsx'
import { sanOf, toPgn } from './notation.ts'
import { replay, type Colour } from './outcome.ts'
import type { Mistake, Review } from './review.ts'
import { useGame, type Start } from './useGame.ts'

const PROMOTIONS = [['q', 'Queen'], ['r', 'Rook'], ['b', 'Bishop'], ['n', 'Knight']] as const
const NEW: Start = { you: 'white', moves: [] }
const arrow = (uci: string, color: string) => ({ startSquare: uci.slice(0, 2), endSquare: uci.slice(2, 4), color })

/** What I thought of. What I chose is not shown before I have played it. */
function ThoughtPanel({ thought, decided }: { thought: Thought; decided: boolean }) {
  const { known, options, fen, san } = thought
  const shown = options.slice(0, 4).map((o) => ({ ...o, name: sanOf(fen, o.uci) }))
  return (
    <>
      <p className="known">
        {known
          ? <>I have been here <strong>{number(known.visits)}</strong> times, and scored {percent(known.points / known.visits)}.</>
          : <>I do not know this position, so I am guessing what I would play.</>}
      </p>
      <ol className="options" aria-label="What I considered">
        {shown.map((o) => (
          <li key={o.uci} className={decided && o.name === san ? 'played' : undefined}>
            <span>{o.name}</span>
            <span className="bar" style={{ '--part': o.chance } as CSSProperties} />
            <span>{o.chance < 0.005 ? '<1%' : percent(o.chance)}</span>
          </li>
        ))}
      </ol>
      {decided && !shown.some((o) => o.name === san) && <p className="quiet">I went for {san}, which is rare for me.</p>}
    </>
  )
}

function knownText({ known, left }: Review): string {
  if (!left) return 'I knew every position I had to move in.'
  if (known === 0) return 'You took me somewhere new from my first move.'
  return `I knew the first ${known === 1 ? 'position' : `${known} positions`} I had to move in. After that I was guessing.`
}

function Summary({ review, you, onShow }: { review: Review | null; you: Colour; onShow: (mistake: Mistake) => void }) {
  const me: Colour = you === 'white' ? 'black' : 'white'
  const { wins, draws, losses } = facts.record[me]
  const games = wins + draws + losses
  const worst = review?.worst
  return (
    <ul className="summary" aria-busy={!review}>
      {!review && <li>I am looking back at the game.</li>}
      {review && <li>{knownText(review)}</li>}
      {worst && (
        <li>
          The most expensive move was {worst.yours ? 'yours' : 'mine'}: <strong>{Math.floor(worst.ply / 2) + 1}{worst.ply % 2 ? '... ' : '. '}{worst.san}</strong>.
          {' '}{worst.better.san} was better. <button onClick={() => onShow(worst)}>Show it on the board</button>
        </li>
      )}
      <li>
        In {number(games)} real games with the {me} pieces, I won {percent(wins / games)},
        drew {percent(draws / games)} and lost {percent(losses / games)}.
      </li>
    </ul>
  )
}

function Promotion({ onChoose, onCancel }: { onChoose: (piece: string) => void; onCancel: () => void }) {
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => { first.current?.focus() }, []) // the browser also scrolls to it
  return (
    <div className="promotion" role="group" aria-label="Choose a piece" onKeyDown={(e) => { if (e.key === 'Escape') onCancel() }}>
      {PROMOTIONS.map(([piece, name], i) => <button key={piece} ref={i ? undefined : first} onClick={() => onChoose(piece)}>{name}</button>)}
      <button onClick={onCancel}>Cancel</button>
    </div>
  )
}

/** The whole game as PGN, and the position on the board as FEN, for other chess programs. */
function CopyGame({ pgn, fen }: { pgn: string; fen: string }) {
  const [state, setState] = useState<'copied' | 'failed' | null>(null)
  const [text, setText] = useState('')
  useEffect(() => setState(null), [pgn, fen])

  function copy(what: string) {
    setText(what)
    // Without https there is no clipboard, so then the text is shown instead.
    Promise.resolve().then(() => navigator.clipboard.writeText(what)).then(() => setState('copied'), () => setState('failed'))
  }

  return (
    <>
      <button onClick={() => copy(pgn)}>Copy the game (PGN)</button>
      <button onClick={() => copy(fen)}>Copy the position (FEN)</button>
      <span role="status">{state === 'copied' ? 'Copied.' : state === 'failed' ? 'Copy the text below.' : ''}</span>
      {state === 'failed' && <textarea aria-label="Text to copy" readOnly value={text} rows={5} />}
    </>
  )
}

interface Props { start?: Start; random?: () => number; delay?: number; focus?: boolean }

export function Game({ start = NEW, random = Math.random, delay = 1100, focus = false }: Props) {
  const game = useGame(start, random, delay)
  const { you, moves, result, yourTurn, thought } = game
  const [selected, setSelected] = useState<string | null>(null)
  const [promotion, setPromotion] = useState<{ from: string; to: string } | null>(null)
  const [typed, setTyped] = useState('')
  const [problem, setProblem] = useState('')
  const [review, setReview] = useState<Review | null>(null)
  const [view, setView] = useState<number | null>(null) // looking back at the position after this many moves
  const list = useRef<HTMLOListElement>(null)
  const thinking = !yourTurn && !result
  const status = useFocusOn<HTMLParagraphElement>(result)

  useEffect(() => { if (focus) status.current?.focus({ preventScroll: true }) }, [focus, status])

  useEffect(() => {
    setSelected(null)
    setPromotion(null)
    setProblem('')
    setView(null)
    if (list.current) list.current.scrollTop = list.current.scrollHeight
  }, [game.id, moves, result])
  useEffect(() => setTyped(''), [game.id])

  useEffect(() => {
    setReview(null)
    if (!result) return
    let stopped = false
    void ask('review', { moves, you }).then((answer) => { if (!stopped) setReview(answer) })
    return () => { stopped = true }
  }, [result, moves, you])

  const past = useMemo(() => {
    if (view === null) return null
    const chess = replay(moves.slice(0, view))
    return { fen: chess.fen(), last: chess.history({ verbose: true }).at(-1) }
  }, [view, moves])
  const last = past ? past.last : game.last
  const pgn = useMemo(() => toPgn(moves, you, game.resigned), [moves, you, game.resigned])

  function move(from: string, to: string, piece?: string): boolean {
    if (past) return false
    const possible = game.movesFrom(from).filter((m) => m.to === to)
    if (possible.length === 0) return false
    if (possible[0]!.promotion && !piece) {
      setPromotion({ from, to })
      return false
    }
    if (!game.play(possible.find((m) => m.promotion === piece)!.san)) return false
    setTyped('')
    return true
  }

  function click(square: string) {
    if (past) return
    setPromotion(null)
    if (selected && move(selected, square)) return
    setSelected(square !== selected && game.movesFrom(square).length ? square : null)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const text = typed.trim()
    if (game.play(text)) setTyped('')
    else setProblem(`${text || 'That'} is not a legal move here.`)
  }

  function backToGame() {
    setView(null)
    status.current?.focus({ preventScroll: true }) // the button that was used is gone
  }

  const marks: Record<string, CSSProperties> = {}
  if (last) for (const s of [last.from, last.to]) marks[s] = { background: 'var(--mark)' }
  if (selected && !past) {
    marks[selected] = { background: 'var(--mark)' }
    for (const m of game.movesFrom(selected)) {
      marks[m.to] = { background: `radial-gradient(circle, var(--dot) ${m.captured ? '34%' : '22%'}, transparent 0)` }
    }
  }

  // The bot's candidates are arrows, from when it thinks until you touch a piece. The more likely, the stronger.
  const fresh = thought && !result && !selected && thought.ply === (thinking ? moves.length : moves.length - 1)
  const worst = review?.worst
  const arrows = past
    ? worst && view === worst.ply ? [arrow(worst.uci, 'var(--b)'), arrow(worst.better.uci, 'var(--a)')] : []
    : fresh ? thought.options.slice(0, 4).filter((o) => o.chance >= 0.03).map((o) => arrow(o.uci, `rgb(214 67 15 / ${0.3 + 0.7 * o.chance})`)) : []
  const pairs = Array.from({ length: Math.ceil(moves.length / 2) }, (_, i) => moves.slice(i * 2, i * 2 + 2))

  return (
    <div className="game">
      <Board
        id="board"
        position={past?.fen ?? game.fen}
        boardOrientation={you}
        squareStyles={marks}
        arrows={arrows}
        canDragPiece={({ piece }) => !past && yourTurn && piece.pieceType[0] === you[0]}
        onSquareClick={({ square }) => click(square)}
        onPieceDrop={({ sourceSquare, targetSquare }) => !!targetSquare && move(sourceSquare, targetSquare)}
      >
        {promotion && (
          <Promotion
            onChoose={(piece) => move(promotion.from, promotion.to, piece)}
            onCancel={() => { setPromotion(null); setSelected(null); status.current?.focus({ preventScroll: true }) }}
          />
        )}
      </Board>

      <div className="side">
        <p className="status" role="status" ref={status} tabIndex={-1}>
          {result ?? (thinking ? 'I am thinking.' : last && !past ? `I played ${last.san}. Your move.` : 'Your move.')}
          {!result && game.chess.isCheck() && ' Check!'}
        </p>

        {past && (
          <div className="past">
            <p>
              {view === 0 ? 'This is the start.' : `This is after ${Math.ceil(view! / 2)}${view! % 2 ? '. ' : '... '}${last!.san}.`}
              {worst && view === worst.ply && ` The orange arrow is ${worst.san}, which was played. The blue one is ${worst.better.san}, which was better.`}
            </p>
            <div className="buttons">
              <button onClick={() => setView(view! - 1)} disabled={view === 0}>Back</button>
              <button onClick={() => setView(view! + 1)} disabled={view === moves.length}>Next</button>
              <button onClick={backToGame}>{result ? 'To the end' : 'To the game'}</button>
            </div>
          </div>
        )}

        {result ? <Summary review={review} you={you} onShow={(mistake) => setView(mistake.ply)} />
          : thought ? <ThoughtPanel thought={thought} decided={thought.ply < moves.length} />
            : <p>Drag a piece, or click it and then a square. The moves I consider are shown as arrows.</p>}

        {!result && (
          <form onSubmit={submit}>
            <label htmlFor="move">Or type a move</label>
            <div className="buttons">
              <input id="move" value={typed} onChange={(e) => { setTyped(e.target.value); setProblem('') }} placeholder="Nf3" autoComplete="off" autoCapitalize="off" spellCheck={false} aria-describedby="problem" />
              <button disabled={!yourTurn}>Play</button>
            </div>
            <p id="problem" role="alert">{problem}</p>
          </form>
        )}

        <ol className="moves" aria-label="Moves. Choose one to see the position after it." ref={list}>
          {pairs.map((pair, i) => (
            <li key={i}>
              {pair.map((san, j) => {
                const ply = i * 2 + j + 1
                return <button key={j} aria-current={view === ply ? 'step' : undefined} onClick={() => setView(ply)}>{san}</button>
              })}
            </li>
          ))}
        </ol>

        <div className="buttons">
          <button onClick={() => game.begin('white')}>New game as White</button>
          <button onClick={() => game.begin('black')}>New game as Black</button>
          <button onClick={game.takeBack} disabled={!yourTurn || moves.length < 2}>Take back</button>
          <button onClick={game.resign} disabled={!!result || moves.length < 2}>Resign</button>
          {moves.length > 0 && <CopyGame pgn={pgn} fen={past?.fen ?? game.fen} />}
        </div>
      </div>
    </div>
  )
}
