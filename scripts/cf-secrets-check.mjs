#!/usr/bin/env node
/**
 * Vor dem Veröffentlichen: Stehen die nötigen Secrets in Cloudflare?
 *
 * Seit scripts/cf-build.mjs keine Geheimnisse mehr in den Worker backt,
 * kommen sie ausschließlich aus den Cloudflare-Secrets. Fehlt dort eines,
 * scheitert die Live-Seite still: Ohne SUPABASE_SERVICE_ROLE_KEY nimmt das
 * Formular Anfragen scheinbar an und speichert sie nicht (siehe
 * app/api/anfrage/route.ts), ohne ADMIN_* kommt niemand ins Dashboard.
 *
 * Deshalb wird vor dem Build nachgesehen — nur die Namen, Werte gibt
 * Cloudflare ohnehin nicht heraus.
 */

import { spawnSync } from 'node:child_process'

/** Ohne diese läuft die Seite nicht richtig — Abbruch. */
const PFLICHT = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'ADMIN_PASSWORD',
  'ADMIN_SESSION_SECRET',
]
/** Ohne diese fehlt eine Funktion, die Seite läuft aber — nur Hinweis. */
const EMPFOHLEN = [
  'NTFY_TOPIC',
  'TURNSTILE_SECRET_KEY',
  'RESEND_API_KEY',
  'ANFRAGE_ABSENDER',
  'ANFRAGE_EMPFAENGER',
]

const res = spawnSync('npx', ['wrangler', 'secret', 'list', '--format', 'json'], {
  encoding: 'utf8',
})

let namen
try {
  namen = new Set(JSON.parse(res.stdout).map((s) => s.name))
} catch {
  console.error(
    '[cf-secrets] Secrets konnten nicht gelesen werden — ist wrangler angemeldet?\n' +
      '             Einmal `npx wrangler login` ausführen und erneut versuchen.',
  )
  if (res.stderr) console.error(res.stderr.trim())
  process.exit(1)
}

const fehlend = PFLICHT.filter((k) => !namen.has(k))
const optional = EMPFOHLEN.filter((k) => !namen.has(k))

if (optional.length)
  console.warn(`[cf-secrets] Hinweis — nicht gesetzt: ${optional.join(', ')}`)

if (fehlend.length) {
  console.error(
    `[cf-secrets] ABBRUCH — in Cloudflare fehlen: ${fehlend.join(', ')}\n` +
      '             Setzen mit `npx wrangler secret put <NAME>` (siehe README), dann erneut deployen.',
  )
  process.exit(1)
}

console.log(`[cf-secrets] Alle ${PFLICHT.length} Pflicht-Secrets in Cloudflare vorhanden.`)
