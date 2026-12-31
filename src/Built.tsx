import { facts } from './chess/player.ts'
import { number, percent } from './look.tsx'

const { model } = facts
const CODE = 'https://github.com/KristofferM1996/play-kristoffer'
const steps = [
  ['Collect', 'Python', 'pipeline/fetch.py', 'Downloads my games from the public API of Chess.com, one month at a time.'],
  ['Prepare', 'Python', 'pipeline/build.py', `Reads ${number(facts.games)} games, counts every position I know, and removes all names.`],
  ['Learn', 'TypeScript, Node.js', 'pipeline/train.ts', `Finds a weight for each of my habits from ${number(model.trainedOn)} moves, on several processor cores.`],
  ['Play', 'React, TypeScript', 'src/', 'Runs the chess engine and the model in your browser. There is no server, and nothing you do is sent anywhere.'],
] as const
const rows = [
  ['Any legal move', model.results.random],
  ['How good the move is', model.results.strength],
  ['How good it is, and my habits', model.results.style],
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
            I kept my newest 500 games away from the training, and let the bot guess {number(model.testedOn)} of my moves
            in them. None of the positions were in its opening book.
          </p>
          <p>
            It also makes big mistakes as often as I do. {(model.me.blunders * 100).toFixed(1)}% of my real moves lost two
            pawns or more, and {(model.results.style.blunders * 100).toFixed(1)}% of the bot's, measured with its own small engine.
          </p>
          <p>My rating is around 1,200 in rapid. The bot has not played on Chess.com, so I do not know its rating.</p>
        </div>
        <table>
          <thead><tr><th scope="col">What it looks at</th><th scope="col">Guessed my move</th><th scope="col">My move in its top 3</th></tr></thead>
          <tbody>
            {rows.map(([name, r]) => <tr key={name}><th scope="row">{name}</th><td>{percent(r.first)}</td><td>{percent(r.top3)}</td></tr>)}
          </tbody>
        </table>
      </div>
      <p className="end"><a className="main" href={CODE}>See the code on GitHub</a> <span>The code was written with AI coding agents.</span></p>
    </section>
  )
}
