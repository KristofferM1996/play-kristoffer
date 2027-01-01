// Finds the weight of every habit from the moves I chose, and measures the result on newer games.
// Uses the same code as the website, so the two cannot disagree.
// Usage: node pipeline/train.ts [--save]

import { readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { parseFen, uci } from '../src/chess/board.ts'
import { scoreMoves } from '../src/chess/search.ts'
import { groups, habitCount, habits } from '../src/chess/style.ts'

type Example = [fen: string, move: string, mine: string | null, theirs: string | null, captured: boolean | null]

// All examples in long lists of numbers. Millions of small lists would be slow to move and to read.
interface Cases {
  habits: Uint16Array // the habits of every move, one move after the other
  moveEnds: Uint32Array // where each move ends in habits
  losses: Uint16Array // for each move, how much worse it is than the best one
  caseEnds: Uint32Array // where each position ends in moveEnds
  chosen: Uint8Array // which of the moves in the position I played
}

const DEPTH = 2
const root = new URL('..', import.meta.url)

function prepare(examples: Example[]): Cases {
  const list: number[] = [], moveEnds: number[] = [], losses: number[] = [], caseEnds: number[] = [], chosen: number[] = []
  for (const [fen, played, mine, theirs, captured] of examples) {
    const p = parseFen(fen)
    const scored = scoreMoves(p, DEPTH)
    const best = Math.max(...scored.map((s) => s.score))
    const index = scored.findIndex((s) => uci(s.move) === played)
    if (index < 0) throw new Error(`${played} is not legal in ${fen}`)
    for (const row of habits(p, scored, { mine, theirs, captured })) {
      for (const habit of row) list.push(habit)
      moveEnds.push(list.length)
    }
    for (const s of scored) losses.push(Math.min(best - s.score, 1000))
    caseEnds.push(moveEnds.length)
    chosen.push(index)
  }
  return {
    habits: Uint16Array.from(list), moveEnds: Uint32Array.from(moveEnds), losses: Uint16Array.from(losses),
    caseEnds: Uint32Array.from(caseEnds), chosen: Uint8Array.from(chosen),
  }
}

function join(parts: Cases[]): Cases {
  const glue = <T extends Uint8Array | Uint16Array | Uint32Array>(pick: (c: Cases) => T, make: (n: number) => T, shift?: (c: Cases) => number) => {
    const all = make(parts.reduce((n, c) => n + pick(c).length, 0))
    let at = 0, add = 0
    for (const part of parts) {
      const values = pick(part)
      for (let i = 0; i < values.length; i++) all[at + i] = values[i]! + add
      at += values.length
      add += shift?.(part) ?? 0
    }
    return all
  }
  return {
    habits: glue((c) => c.habits, (n) => new Uint16Array(n)),
    moveEnds: glue((c) => c.moveEnds, (n) => new Uint32Array(n), (c) => c.habits.length),
    losses: glue((c) => c.losses, (n) => new Uint16Array(n)),
    caseEnds: glue((c) => c.caseEnds, (n) => new Uint32Array(n), (c) => c.moveEnds.length),
    chosen: glue((c) => c.chosen, (n) => new Uint8Array(n)),
  }
}

async function load(name: string): Promise<Cases> {
  const all: Example[] = JSON.parse(readFileSync(new URL(`raw/${name}.json`, root), 'utf8'))
  const workers = Math.max(1, Math.min(16, availableParallelism() - 2))
  const size = Math.ceil(all.length / workers)
  return join(await Promise.all(Array.from({ length: workers }, (_, i) => new Promise<Cases>((done, fail) => {
    new Worker(new URL(import.meta.url), { workerData: all.slice(i * size, (i + 1) * size) }).once('message', done).once('error', fail)
  }))))
}

const chance = new Float64Array(256) // the chances of the moves in the position being looked at

/** Fills in the chances for one position, and gives the number of moves. Only habits in use count. */
function guess(c: Cases, index: number, weights: Float64Array, used: Uint8Array): number {
  const start = index ? c.caseEnds[index - 1]! : 0
  const moves = c.caseEnds[index]! - start
  let top = -Infinity
  for (let m = 0; m < moves; m++) {
    let sum = 0
    const end = c.moveEnds[start + m]!
    for (let h = start + m ? c.moveEnds[start + m - 1]! : 0; h < end; h++) sum += weights[c.habits[h]!]! * used[c.habits[h]!]!
    chance[m] = sum
    if (sum > top) top = sum
  }
  let total = 0
  for (let m = 0; m < moves; m++) total += chance[m] = Math.exp(chance[m]! - top)
  for (let m = 0; m < moves; m++) chance[m]! /= total
  return moves
}

const slopes = new Float64Array(habitCount) // how much each habit should change after one position

/** Each example pulls up the habits of the move I chose, and pushes down those of the moves I passed by. */
function learn(c: Cases, order: Uint32Array, weights: Float64Array, seen: Float64Array, used: Uint8Array, rate: number) {
  for (const index of order) {
    const moves = guess(c, index, weights, used)
    const start = index ? c.caseEnds[index - 1]! : 0
    const touched: number[] = []
    for (let m = 0; m < moves; m++) {
      const slope = chance[m]! - (m === c.chosen[index] ? 1 : 0)
      if (Math.abs(slope) < 1e-4) continue
      const end = c.moveEnds[start + m]!
      for (let h = start + m ? c.moveEnds[start + m - 1]! : 0; h < end; h++) {
        const habit = c.habits[h]!
        if (!used[habit]) continue
        if (slopes[habit] === 0) touched.push(habit)
        slopes[habit]! += slope
      }
    }
    for (const habit of touched) {
      const slope = slopes[habit]!
      slopes[habit] = 0
      seen[habit]! += slope * slope // habits that are often seen take smaller steps (Adagrad)
      weights[habit]! -= rate * (slope / Math.sqrt(seen[habit]! + 1) + 1e-6 * weights[habit]!)
    }
  }
}

function measure(c: Cases, from: number, to: number, weights: Float64Array, used: Uint8Array) {
  let first = 0, top3 = 0, played = 0, surprise = 0, blunders = 0
  for (let index = from; index < to; index++) {
    const moves = guess(c, index, weights, used)
    const start = index ? c.caseEnds[index - 1]! : 0
    const mine = chance[c.chosen[index]!]!
    let above = 0, equal = 0
    for (let m = 0; m < moves; m++) {
      if (chance[m]! > mine) above++
      else if (chance[m] === mine) equal++
      if (c.losses[start + m]! >= 200) blunders += chance[m]!
    }
    // Equal chances share the place, so a method cannot win by the order of the list.
    first += above === 0 ? 1 / equal : 0
    top3 += Math.min(1, Math.max(0, (3 - above) / equal))
    played += mine // in a game it draws from the chances, and does not always take its first choice
    surprise -= Math.log(mine)
  }
  const n = to - from
  return { first: first / n, top3: top3 / n, played: played / n, surprise: surprise / n, blunders: blunders / n }
}

/** Goes through the first examples up to eight times. After each round it asks if it should go on. */
function rounds(c: Cases, count: number, used: Uint8Array, goOn: (weights: Float64Array, round: number) => boolean) {
  const weights = new Float64Array(habitCount), seen = new Float64Array(habitCount)
  const order = Uint32Array.from({ length: count }, (_, i) => i)
  let seed = 1
  for (let round = 1; round <= 8; round++) {
    for (let i = order.length - 1; i > 0; i--) {
      seed = (seed * 48271) % 2147483647
      const j = seed % (i + 1)
      ;[order[i], order[j]] = [order[j]!, order[i]!]
    }
    learn(c, order, weights, seen, used, 0.1 / round ** 0.5)
    if (!goOn(weights, round)) break
  }
  return weights
}

/** Finds how many rounds give the best guesses on the newest tenth. Then learns from all the moves, that many times. */
function fit(c: Cases, cut: number, used: Uint8Array): Float64Array {
  let best = Infinity, enough = 1
  rounds(c, cut, used, (weights, round) => {
    const { surprise } = measure(c, cut, c.chosen.length, weights, used)
    console.log(`  round ${round}: surprise ${surprise.toFixed(4)}`)
    if (surprise >= best) return false
    best = surprise
    enough = round
    return true
  })
  return rounds(c, c.chosen.length, used, (_, round) => round < enough)
}

if (!isMainThread) {
  const cases = prepare(workerData as Example[])
  parentPort!.postMessage(cases, Object.values(cases).map((list) => list.buffer as ArrayBuffer))
} else {
  const train = await load('train')
  const test = await load('test')
  const tested = test.chosen.length
  // The newest tenth of the training moves decides how long to learn. The test moves are only used at the end.
  const cut = Math.floor(train.chosen.length * 0.9)
  console.log(`${cut} moves to learn from first, ${train.chosen.length - cut} to decide how long, ${tested} to test`)
  const every = new Uint8Array(habitCount).fill(1)
  const strength = new Uint8Array(habitCount)
  for (const name of ['how much worse than the best move', 'how much worse at first sight'] as const) {
    strength.fill(1, groups[name].from, groups[name].from + groups[name].size)
  }
  const weights = fit(train, cut, every)
  const results = {
    random: measure(test, 0, tested, new Float64Array(habitCount), every),
    strength: measure(test, 0, tested, fit(train, cut, strength), strength),
    style: measure(test, 0, tested, weights, every),
  }
  let blunders = 0
  for (let i = 0; i < tested; i++) if (test.losses[(i ? test.caseEnds[i - 1]! : 0) + test.chosen[i]!]! >= 200) blunders++
  const me = { blunders: blunders / tested }
  console.table(results)
  console.log('My own blunders', me.blunders.toFixed(4))
  if (process.argv.includes('--save')) {
    const model = { depth: DEPTH, weights: Array.from(weights, (w) => Number(w.toFixed(2))) }
    writeFileSync(new URL('src/data/model.json', root), JSON.stringify(model) + '\n')
    // On its own, because the page shows the results long before it needs the weights.
    writeFileSync(new URL('src/data/results.json', root), JSON.stringify({ trainedOn: train.chosen.length, testedOn: tested, me, ...results }) + '\n')
  }
}
