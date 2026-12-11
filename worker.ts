/**
 * Einstieg des Workers — eine dünne Hülle um den von OpenNext erzeugten.
 *
 * Grund ist allein das Hero-Video. Cloudflares Asset-Auslieferung ignoriert
 * Range-Anfragen: Auf `Range: bytes=0-1` kam immer die ganze Datei mit 200
 * zurück, ohne `Accept-Ranges` (nachgemessen am 11.12.2026). iOS Safari lädt
 * Videos aber ausschließlich in Byte-Bereichen und verlangt 206. Bekommt es
 * die nicht, startet das Video nicht von selbst — erst nach einem Neuladen,
 * wenn die Datei im Cache liegt.
 *
 * `/videos/*` wird deshalb hier bedient (siehe `run_worker_first` in
 * wrangler.jsonc): Datei über die ASSETS-Bindung holen, den verlangten
 * Bereich herausschneiden, mit 206 und Content-Range antworten. Alles andere
 * geht unverändert an OpenNext.
 */

// @ts-ignore — entsteht erst beim Bauen (`npm run cf:build`).
import openNext from './.open-next/worker.js'

// @ts-ignore — dieselbe Datei; die Durable Objects müssen mit exportiert
// werden, auch wenn diese Seite sie nicht nutzt, sonst lehnt wrangler ab.
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from './.open-next/worker.js'

declare class FixedLengthStream extends TransformStream<Uint8Array, Uint8Array> {
  constructor(length: number)
}

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> }
}

/** `bytes=a-b`, `bytes=a-` oder `bytes=-n` → [start, ende] inklusive, oder null. */
function parseRange(header: string | null, size: number): [number, number] | null {
  const m = header?.match(/^bytes=(\d*)-(\d*)$/)
  if (!m || (m[1] === '' && m[2] === '')) return null
  let start: number
  let end: number
  if (m[1] === '') {
    // Suffix: die letzten n Bytes.
    start = Math.max(0, size - Number(m[2]))
    end = size - 1
  } else {
    start = Number(m[1])
    end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1)
  }
  return start <= end && start < size ? [start, end] : null
}

/**
 * Nur die Bytes [start, ende] eines Streams durchreichen. Läuft als Stream,
 * nicht über arrayBuffer(): So liegt nie die ganze Datei (14 MB) im Speicher,
 * und die CPU-Zeit bleibt klein — vorne wird nur verworfen.
 */
function slice(body: ReadableStream<Uint8Array>, start: number, end: number) {
  let pos = 0
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        const von = pos
        const bis = pos + chunk.byteLength // exklusiv
        pos = bis
        if (bis <= start || von > end) return
        controller.enqueue(chunk.subarray(Math.max(0, start - von), Math.min(chunk.byteLength, end + 1 - von)))
        if (bis > end) controller.terminate()
      },
    }),
  )
}

async function serveVideo(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })

  // Ohne Range-Header holen, sonst bekäme man womöglich schon einen Ausschnitt.
  const asset = await env.ASSETS.fetch(new Request(request.url, { method: 'GET' }))
  if (!asset.ok || !asset.body) return asset

  // Die Größe steht nicht immer im Header (lokal unter wrangler dev fehlt
  // Content-Length). Dann einmal ganz lesen — sonst ließe sich kein Bereich
  // angeben, und iOS bekäme wieder nur 200.
  let body: ReadableStream<Uint8Array> = asset.body
  let size = Number(asset.headers.get('Content-Length') ?? NaN)
  if (!Number.isFinite(size) || size <= 0) {
    const buf = new Uint8Array(await asset.arrayBuffer())
    size = buf.byteLength
    body = new Blob([buf]).stream()
  }
  const headers = new Headers({
    'Content-Type': asset.headers.get('Content-Type') ?? 'video/mp4',
    'Accept-Ranges': 'bytes',
    // Der Dateiname trägt keinen Hash, deshalb nicht „immutable": Ein neues
    // Video unter demselben Namen soll spätestens nach einem Tag ankommen.
    'Cache-Control': 'public, max-age=86400',
  })
  const etag = asset.headers.get('ETag')
  if (etag) headers.set('ETag', etag)

  const range = request.headers.get('Range')
  if (!range) {
    headers.set('Content-Length', String(size))
    if (request.method === 'HEAD') body.cancel()
    return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers })
  }

  const bereich = parseRange(range, size)
  if (!bereich) {
    body.cancel()
    headers.set('Content-Range', `bytes */${size}`)
    return new Response(null, { status: 416, headers })
  }

  const [start, end] = bereich
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`)
  headers.set('Content-Length', String(end - start + 1))
  if (request.method === 'HEAD') {
    body.cancel()
    return new Response(null, { status: 206, headers })
  }
  // FixedLengthStream (Workers-API) sorgt dafür, dass Content-Length auch
  // wirklich gesendet wird — sonst ginge die Antwort „chunked" raus, und
  // Safari will die Länge eines Bereichs kennen.
  const { readable, writable } = new FixedLengthStream(end - start + 1)
  slice(body, start, end).pipeTo(writable).catch(() => {})
  return new Response(readable, { status: 206, headers })
}

export default {
  async fetch(request: Request, env: Env, ctx: unknown): Promise<Response> {
    if (new URL(request.url).pathname.startsWith('/videos/')) return serveVideo(request, env)
    return openNext.fetch(request, env, ctx)
  },
}
