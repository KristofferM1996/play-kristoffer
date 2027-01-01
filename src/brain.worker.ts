// Runs the chess engine beside the page, so the page never stands still while it thinks.

import { answer, type Kind, type Questions } from './answer.ts'

onmessage = ({ data }: MessageEvent<{ id: number; kind: Kind; ask: Questions[Kind]['ask'] }>) => {
  postMessage({ id: data.id, answer: answer(data.kind, data.ask) })
}
