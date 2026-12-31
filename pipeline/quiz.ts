// Makes the questions for "Guess my move" from the test games, which the bot has not learned from.
// Each one has my real move and two others. Moves the bot finds likely are drawn more often.
// Usage: node pipeline/quiz.ts

import { readFileSync, writeFileSync } from 'node:fs'
import { parseFen, uci } from '../src/chess/board.ts'
import { scoreMoves } from '../src/chess/search.ts'
import { chances, habits } from '../src/chess/style.ts'

const QUESTIONS = 240
const root = new URL('..', import.meta.url)
const read = (path: string) => JSON.parse(readFileSync(new URL(path, root), 'utf8'))
const model = read('src/data/model.json')
const examples: [string, string, string | null, string | null, boolean | null][] = read('raw/test.json')

let seed = 11
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
const questions = []
while (questions.length < QUESTIONS) {
  const [fen, played, mine, theirs, captured] = examples.splice(Math.floor(random() * examples.length), 1)[0]!
  const p = parseFen(fen)
  const scored = scoreMoves(p, model.depth)
  const chance = chances(habits(p, scored, { mine, theirs, captured }), model.weights)
  const ranked = scored
    .map((s, i) => ({ move: uci(s.move), chance: chance[i]!, score: s.score }))
    .sort((a, b) => b.chance - a.chance)
  // Leave out positions with an obvious move, or with too few to choose from.
  if (ranked.length < 5 || ranked[0]!.chance > 0.7) continue
  const options = [ranked.find((r) => r.move === played)!]
  const others = ranked.filter((r) => r.move !== played)
  while (options.length < 3) {
    let left = random() * others.reduce((sum, r) => sum + r.chance, 0)
    const drawn = others.findIndex((r) => (left -= r.chance) <= 0)
    options.push(...others.splice(Math.max(drawn, 0), 1))
  }
  const best = Math.max(...ranked.map((r) => r.score))
  questions.push({
    fen, last: theirs, played,
    options: options.map((o) => o.move).sort(), // so the order gives nothing away
    bot: options.reduce((a, b) => (b.chance > a.chance ? b : a)).move,
    mistake: best - options[0]!.score >= 200,
  })
}
writeFileSync(new URL('src/data/quiz.json', root), JSON.stringify(questions) + '\n')
const right = questions.filter((q) => q.bot === q.played).length
console.log(`${QUESTIONS} questions. The bot gets ${Math.round((100 * right) / QUESTIONS)}% right, and pure luck gives 33%`)
console.log(`${questions.filter((q) => q.mistake).length} of my moves were mistakes`)
