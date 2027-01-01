import { Chess, type PieceSymbol } from 'chess.js'
import { useEffect, useRef, useState } from 'react'
import type { Group } from './chess/style.ts'
import data from './data/quiz.json' with { type: 'json' }
import { Board, percent, useFocusOn } from './look.tsx'
import { parts } from './notation.ts'

interface Question {
  fen: string
  last: string | null
  played: string
  options: string[]
  bot: string
  best: string // the engine's favourite, which may not be one of the options
  why: string | null // the habit that explains my move best
  mistake: boolean
}
const questions = data as Question[]

const ROUND = Math.min(5, questions.length)
const LETTERS = ['A', 'B', 'C']
const COLOURS = ['var(--a)', 'var(--b)', 'var(--c)']
const NAMES: Record<PieceSymbol, string> = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' }
const botRight = questions.filter((q) => q.bot === q.played).length / questions.length

/** In words, for people who do not read chess notation. */
export function describe(fen: string, uci: string, withFrom = false): string {
  const move = new Chess(`${fen} 0 1`).move(parts(uci))
  const end = move.san.endsWith('#') ? ', checkmate' : move.san.endsWith('+') ? ', check' : ''
  if (move.isKingsideCastle()) return `Castle on the king's side${end}`
  if (move.isQueensideCastle()) return `Castle on the queen's side${end}`
  const piece = NAMES[move.piece] + (withFrom ? ` from ${move.from}` : '')
  const text = move.captured ? `${piece} takes ${NAMES[move.captured].toLowerCase()} on ${move.to}` : `${piece} to ${move.to}`
  return text + (move.promotion ? `, becomes a ${NAMES[move.promotion].toLowerCase()}` : '') + end
}

/** The answers in words. When two pieces can make the same move, it also says where each comes from. */
export function describeAll({ fen, options }: Pick<Question, 'fen' | 'options'>): string[] {
  const texts = options.map((o) => describe(fen, o))
  return texts.map((text, i) => (texts.indexOf(text) === texts.lastIndexOf(text) ? text : describe(fen, options[i]!, true)))
}

/** Why I probably chose the move, from the habit that lifted it the most above the other moves. */
export function explain({ fen, played, why }: Pick<Question, 'fen' | 'played' | 'why'>): string {
  const move = new Chess(`${fen} 0 1`).move(parts(played))
  const piece = NAMES[move.piece].toLowerCase()
  const reasons: Record<Group, string> = {
    'how much worse than the best move': 'I probably saw that it was one of the better moves.',
    'how much worse at first sight': 'It probably looked good at first sight.',
    'piece and where it goes': `I often put a ${piece} on that square.`,
    'piece and where it comes from': `I often move a ${piece} away from that square.`,
    'what takes what': move.captured ? `I like to take a ${NAMES[move.captured].toLowerCase()} with a ${piece}.` : '',
    'takes back': 'I usually take back at once.',
    'same piece again': 'I often move the same piece twice in a row.',
    'distance from their last move': 'How far it is from the last move fits my habits.',
    'answer to their last piece': `I often answer that kind of move with a ${piece}.`,
    'goes to an attacked square': 'I do not mind moving to a square that is attacked.',
    'leaves an attacked square': `My ${piece} was attacked, and I usually notice that.`,
    'attacks something bigger': `I like it when a ${piece} attacks something bigger.`,
    check: 'I like to give check.',
    castling: 'I like to castle.',
    promotion: 'I like to get a new piece.',
  }
  return (why && reasons[why as Group]) || 'It does not fit any of my usual habits.'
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
  const texts = describeAll(question)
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
              {texts[i]}
            </button>
          ))}
        </div>
        <div role="status" className="verdict">
          {answer && (
            <>
            <p>
              <strong>{answer === question.played ? 'Right!' : `No, I played ${letter(question.played)}.`}</strong>
              {' '}The bot {question.bot === question.played ? 'got it right' : `guessed ${letter(question.bot)}`}.
              {question.mistake && ' It was a mistake, and I would like to forget it.'}
            </p>
            <p>
              {explain(question)}
              {' '}{question.best === question.played ? 'The chess engine also liked it best.' : `The chess engine preferred: ${describe(question.fen, question.best, true).toLowerCase()}.`}
            </p>
            </>
          )}
        </div>
        {answer && <button ref={next} className="main" onClick={() => setAt(at + 1)}>{at + 1 === ROUND ? 'See the result' : 'Next position'}</button>}
      </div>
    </div>
  )
}
