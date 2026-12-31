import { Chess, type PieceSymbol } from 'chess.js'
import { useEffect, useRef, useState } from 'react'
import questions from './data/quiz.json' with { type: 'json' }
import { Board, percent, useFocusOn } from './look.tsx'

const ROUND = 5
const LETTERS = ['A', 'B', 'C']
const COLOURS = ['var(--a)', 'var(--b)', 'var(--c)']
const NAMES: Record<PieceSymbol, string> = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' }
const botRight = questions.filter((q) => q.bot === q.played).length / questions.length

/** In words, for people who do not read chess notation. */
export function describe(fen: string, uci: string): string {
  const move = new Chess(`${fen} 0 1`).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  if (move.isKingsideCastle() || move.isQueensideCastle()) return 'Castle'
  const text = move.captured
    ? `${NAMES[move.piece]} takes ${NAMES[move.captured].toLowerCase()} on ${move.to}`
    : `${NAMES[move.piece]} to ${move.to}`
  return text + (move.promotion ? `, becomes a ${NAMES[move.promotion].toLowerCase()}` : '') + (move.san.endsWith('+') ? ', check' : '')
}

function draw(random: () => number) {
  const left = [...questions]
  return Array.from({ length: ROUND }, () => left.splice(Math.floor(random() * left.length), 1)[0]!)
}

export function Quiz({ random = Math.random }: { random?: () => number }) {
  const [round, setRound] = useState(() => draw(random))
  const [answers, setAnswers] = useState<string[]>([])
  const [at, setAt] = useState(0)
  const heading = useFocusOn<HTMLHeadingElement>(at)
  const next = useFocusOn<HTMLButtonElement>(answers.length)
  const top = useRef<HTMLDivElement>(null)

  // On a phone the board is above the answers, so a new position has to be brought back into view.
  useEffect(() => {
    if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView({ block: 'start' })
  }, [at])

  const you = answers.filter((a, i) => a === round[i]!.played).length
  const bot = round.slice(0, answers.length).filter((q) => q.bot === q.played).length

  if (at === ROUND) {
    return (
      <div className="result" ref={top}>
        <p className="score">{you} <span>of {ROUND}</span></p>
        <h2 ref={heading} tabIndex={-1}>{you > bot ? 'You know me better than my bot does.' : you === bot ? 'You and my bot know me equally well.' : 'My bot knows me better than you do.'}</h2>
        <p>The bot got {bot} of these {ROUND}. Over all {questions.length} positions it gets {percent(botRight)}, and pure luck gives 33%.</p>
        <button className="main" onClick={() => { setRound(draw(random)); setAnswers([]); setAt(0) }}>Play another round</button>
      </div>
    )
  }

  const question = round[at]!
  const answer = answers[at]
  const white = question.fen.split(' ')[1] === 'w'
  const letter = (move: string) => LETTERS[question.options.indexOf(move)]
  const marks = question.last
    ? Object.fromEntries([question.last.slice(0, 2), question.last.slice(2, 4)].map((s) => [s, { background: 'var(--mark)' }]))
    : {}

  return (
    <div className="game" ref={top}>
      <Board
        id="quiz"
        position={question.fen}
        boardOrientation={white ? 'white' : 'black'}
        squareStyles={marks}
        allowDragging={false}
        arrows={question.options
          .map((o, i) => ({ startSquare: o.slice(0, 2), endSquare: o.slice(2, 4), color: COLOURS[i]! }))
          .filter((_, i) => !answer || question.options[i] === question.played)}
      />
      <div className="side">
        <p className="quiet">Position {at + 1} of {ROUND}{answers.length > 0 && `. You ${you}, bot ${bot}`}</p>
        <h2 ref={heading} tabIndex={-1}>What did I play?</h2>
        <p>This is from one of my real games. I have the {white ? 'white' : 'black'} pieces, at the bottom.</p>
        <div className="answers">
          {question.options.map((o, i) => (
            <button
              key={o}
              disabled={!!answer}
              className={answer && o === question.played ? 'right' : answer === o ? 'wrong' : undefined}
              onClick={() => setAnswers([...answers, o])}
            >
              <span className="letter" style={{ background: COLOURS[i] }}>{LETTERS[i]}</span>
              {describe(question.fen, o)}
            </button>
          ))}
        </div>
        <div role="status">
          {answer && (
            <p>
              <strong>{answer === question.played ? 'Right!' : `No, I played ${letter(question.played)}.`}</strong>
              {' '}The bot {question.bot === question.played ? 'got it right' : `guessed ${letter(question.bot)}`}.
              {question.mistake && ' It was a mistake, and I would like to forget it.'}
            </p>
          )}
        </div>
        {answer && <button ref={next} className="main" onClick={() => setAt(at + 1)}>{at + 1 === ROUND ? 'See the result' : 'Next position'}</button>}
      </div>
    </div>
  )
}
