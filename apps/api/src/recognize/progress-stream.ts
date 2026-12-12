import { HttpException, StreamableFile } from '@nestjs/common'
import { Readable } from 'node:stream'
import { encodePhotoStreamEvent } from '@carplates/shared'
import type { PhotoServerStep, PhotoStreamEvent } from '@carplates/shared'

/** What the plain-JSON call would have answered, as an in-band `error` event (the 200 and its headers are already out). */
export function streamErrorOf(err: unknown): PhotoStreamEvent {
  if (err instanceof HttpException) {
    const body = err.getResponse()
    const message =
      typeof body === 'string'
        ? body
        : typeof (body as { message?: unknown }).message === 'string'
          ? (body as { message: string }).message
          : err.message
    return { type: 'error', status: err.getStatus(), message }
  }
  return { type: 'error', status: 500, message: 'Recognition failed' }
}

/**
 * Runs a recognition and streams its steps as NDJSON: a `step` line each time `run` reports one, then one `result` or
 * `error` line. The caller still sends plain JSON without `?progress=1` (shares, tests, third-party clients).
 */
export async function* progressLines<T>(
  run: (onStep: (step: PhotoServerStep) => void) => Promise<T>
): AsyncGenerator<string> {
  const queue: PhotoServerStep[] = []
  let wake: (() => void) | undefined
  const end: { outcome?: PhotoStreamEvent } = {}
  const poke = (): void => {
    wake?.()
    wake = undefined
  }
  void run(step => {
    queue.push(step)
    poke()
  })
    .then(
      data => {
        end.outcome = { type: 'result', data }
      },
      (err: unknown) => {
        end.outcome = streamErrorOf(err)
      }
    )
    .finally(poke)
  for (;;) {
    for (let step = queue.shift(); step; step = queue.shift()) yield encodePhotoStreamEvent({ type: 'step', step })
    if (end.outcome) break
    await new Promise<void>(resolve => {
      wake = resolve
    })
  }
  yield encodePhotoStreamEvent(end.outcome)
}

export const progressResponse = <T>(run: (onStep: (step: PhotoServerStep) => void) => Promise<T>): StreamableFile =>
  new StreamableFile(Readable.from(progressLines(run)), { type: 'application/x-ndjson' })
