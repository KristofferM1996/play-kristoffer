import type { CSSProperties } from 'react'
import facts from './data/facts.json' with { type: 'json' }
import results from './data/results.json' with { type: 'json' }
import { number, percent } from './look.tsx'

const CODE = 'https://github.com/KristofferM1996/play-kristoffer'
const steps = [
  ['Collect', 'Python', 'pipeline/fetch.py', 'Downloads my games from the public API of Chess.com, one month at a time.'],
  ['Prepare', 'Python', 'pipeline/build.py', `Reads ${number(facts.games)} games, counts every position I know, and removes all names.`],
  ['Learn', 'TypeScript, Node.js', 'pipeline/train.ts', `Finds a weight for each of my habits from ${number(results.trainedOn)} moves, on several processor cores.`],
  ['Play', 'React, TypeScript', 'src/', 'Runs the chess engine and the model in your browser. There is no server, and nothing you do is sent anywhere.'],
] as const
const rows = [
  ['Any legal move', results.random],
  ['How good the move is', results.strength],
  ['How good it is, and my habits', results.style],
] as const

export function Built() {
  return (
    <section id="built">
      <h2>How it is built</h2>
      <ol className="steps">
        {steps.map(([name, tools, file, text]) => (
          <li key={name}>
            <h3>{name}</h3>
            <p className="tools">{tools}</p>
            <p>{text}</p>
            <a href={`${CODE}/${file.endsWith('/') ? 'tree' : 'blob'}/main/${file}`}>{file}</a>
          </li>
        ))}
      </ol>
      <div className="proof">
        <div>
          <h3>Is it really like me?</h3>
          <p>
            I kept my newest 500 games away from the training, and let the bot guess {number(results.testedOn)} of my moves
            in them. None of the positions were in its opening book.
          </p>
          <p>
            The table shows its first guess. When it plays, it does not always take that, because I do not either. Then it
            picks exactly my move {percent(results.style.played)} of the time.
          </p>
          <p>
            It also makes big mistakes as often as I do. {(results.me.blunders * 100).toFixed(1)}% of my real moves lost two
            pawns or more, and {(results.style.blunders * 100).toFixed(1)}% of the bot's, measured with its own small engine.
          </p>
          <p>My rating is around 1,200 in rapid. The bot has not played on Chess.com, so I do not know its rating.</p>
        </div>
        <table>
          <thead><tr><th scope="col">What it looks at</th><th scope="col">Guessed my move</th><th scope="col">My move in its top 3</th></tr></thead>
          <tbody>
            {rows.map(([name, r]) => <tr key={name}><th scope="row">{name}</th><td><span className="bar" style={{ '--part': r.first } as CSSProperties} />{percent(r.first)}</td><td>{percent(r.top3)}</td></tr>)}
          </tbody>
        </table>
      </div>
      <p className="end"><a className="main" href={CODE}>See the code on GitHub</a> <span>The code was written with AI coding agents.</span></p>
    </section>
  )
}
