// Sends questions to the worker. Without a worker, as in the tests or if it fails to load, the page answers itself.

import type { Kind, Questions } from './answer.ts'

interface Waiting { kind: Kind; ask: Questions[Kind]['ask']; done: (answer: never) => void; failed: (error: unknown) => void }

const waiting = new Map<number, Waiting>()
let count = 0
let worker = start()

function start(): Worker | null {
  if (typeof Worker === 'undefined') return null
  const made = new Worker(new URL('./brain.worker.ts', import.meta.url), { type: 'module' })
  made.onmessage = ({ data }: MessageEvent<{ id: number; answer: never }>) => {
    waiting.get(data.id)?.done(data.answer)
    waiting.delete(data.id)
  }
  made.onerror = () => {
    worker = null
    made.terminate()
    for (const question of waiting.values()) answerHere(question)
    waiting.clear()
  }
  return made
}

function answerHere({ kind, ask, done, failed }: Waiting) {
  import('./answer.ts').then(({ answer }) => done(answer(kind, ask) as never)).catch(failed)
}

export function ask<K extends Kind>(kind: K, question: Questions[K]['ask']): Promise<Questions[K]['answer']> {
  return new Promise((done, failed) => {
    const entry: Waiting = { kind, ask: question, done, failed }
    if (!worker) return answerHere(entry)
    const id = ++count
    waiting.set(id, entry)
    worker.postMessage({ id, kind, ask: question })
  })
}
