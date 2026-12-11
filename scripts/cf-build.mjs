#!/usr/bin/env node
/**
 * Cloudflare-Build ohne eingebackene Geheimnisse.
 *
 * DAS PROBLEM
 *   @opennextjs/cloudflare liest beim Bauen die `.env*`-Dateien und schreibt
 *   deren Werte in `.open-next/cloudflare/next-env.mjs`. Diese Datei wird in
 *   den Worker gebündelt und mit hochgeladen. Nachgemessen am 11.12.2026 mit
 *   Next 16.5 und @opennextjs/cloudflare 1.21: SUPABASE-Schlüssel,
 *   ADMIN_PASSWORD und ADMIN_SESSION_SECRET standen im Klartext darin.
 *
 *   Kein öffentliches Leck — Worker-Code ist für Besucher nicht abrufbar —
 *   aber Zugangsdaten gehören nicht in ein Artefakt, das in der Cloudflare-
 *   Oberfläche lesbar ist und beim Kopieren mitwandert.
 *
 * DIE LÖSUNG
 *   Für die Dauer des Builds wird jede `.env*`-Datei, die Next liest,
 *   beiseitegelegt und durch eine Fassung ersetzt, die NUR die
 *   öffentlichen Variablen enthält: alle `NEXT_PUBLIC_` (sie landen ohnehin
 *   im Browser-Code und müssen beim Bauen vorhanden sein) und die wenigen in
 *   OEFFENTLICH unten.
 *
 *   Alles andere liest der Server zur Laufzeit aus den Cloudflare-Secrets
 *   (`wrangler secret bulk`, siehe README). Ein Secret gewinnt dort gegen
 *   einen eingebackenen Wert; Passwörter lassen sich ohne Neubau wechseln.
 *
 * Nach dem Build wird das Artefakt geprüft: Steht einer der zurückgehaltenen
 * Werte trotzdem darin, bricht das Skript mit Fehler ab — damit `cf:deploy`
 * gar nicht erst hochlädt.
 *
 * Die Wiederherstellung läuft in `finally` und zusätzlich bei SIGINT/SIGTERM,
 * damit ein Abbruch mit Strg-C die echten Dateien nicht verschluckt.
 */

import { spawnSync } from 'node:child_process'
import {
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  unlinkSync,
  readdirSync,
  statSync,
} from 'node:fs'
import { join } from 'node:path'

// Die Dateien, die Next für einen Produktions-Build liest.
const ENV_FILES = ['.env', '.env.production', '.env.local', '.env.production.local']
const SUFFIX = '.build-backup'

/**
 * Nicht geheim, obwohl ohne NEXT_PUBLIC_-Präfix: Absender- und
 * Empfängeradresse stehen ohnehin als Kontakt auf der Seite, der ntfy-Server
 * ist eine öffentliche Adresse. Sie bleiben im Build — sonst fehlten sie zur
 * Laufzeit, wenn sie in Cloudflare nicht eigens als Secret hinterlegt sind.
 */
const OEFFENTLICH = new Set(['ANFRAGE_EMPFAENGER', 'ANFRAGE_ABSENDER', 'NTFY_SERVER'])
const istGeheim = (k) => !k.startsWith('NEXT_PUBLIC_') && !OEFFENTLICH.has(k)

/** Bereits beiseitegelegte Dateien — nur diese werden zurückbenannt. */
const stashed = []

function restore() {
  while (stashed.length) {
    const file = stashed.pop()
    try {
      if (existsSync(file)) unlinkSync(file)
      renameSync(file + SUFFIX, file)
      console.log(`[cf-build] ${file} wiederhergestellt.`)
    } catch (e) {
      // Laut sein: Hier stillzuschweigen wäre schlimm — die Datei fehlt dann.
      console.error(
        `[cf-build] ACHTUNG: ${file} konnte nicht wiederhergestellt werden. ` +
          `Die Originaldatei liegt noch als ${file + SUFFIX}.`,
        e,
      )
    }
  }
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    restore()
    process.exit(1)
  })
}

/** KEY=VALUE-Zeilen einer .env-Datei, ohne Kommentare und Anführungszeichen. */
function parse(text) {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^[A-Za-z_][A-Za-z0-9_]*=/.test(l))
    .map((l) => {
      const i = l.indexOf('=')
      return [l.slice(0, i), l.slice(i + 1).replace(/^(['"])(.*)\1$/, '$2')]
    })
}

/** Alle Dateien unter `dir`, rekursiv. */
function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* walk(p)
    else yield p
  }
}

try {
  const held = [] // [name, value] der zurückgehaltenen Geheimnisse

  for (const file of ENV_FILES) {
    if (!existsSync(file)) continue
    if (existsSync(file + SUFFIX)) {
      throw new Error(
        `${file + SUFFIX} existiert bereits — ein früherer Build wurde abgebrochen. ` +
          `Bitte den Inhalt prüfen und die Datei nach ${file} zurückbenennen.`,
      )
    }

    const pairs = parse(readFileSync(file, 'utf8'))
    renameSync(file, file + SUFFIX)
    stashed.push(file)

    const publicLines = pairs.filter(([k]) => !istGeheim(k)).map(([k, v]) => `${k}=${v}`)
    held.push(...pairs.filter(([k, v]) => istGeheim(k) && v !== ''))

    writeFileSync(
      file,
      ['# Nur für den Cloudflare-Build erzeugt. Wird danach ersetzt.', ...publicLines, ''].join('\n'),
      'utf8',
    )
  }

  console.log(
    `[cf-build] Zurückgehalten (kommen zur Laufzeit aus Cloudflare): ${
      [...new Set(held.map(([k]) => k))].join(', ') || 'nichts'
    }`,
  )

  const result = spawnSync('npx', ['opennextjs-cloudflare', 'build'], {
    stdio: 'inherit',
    env: { ...process.env, CF_BUILD: '1' },
  })
  if (result.status !== 0) {
    process.exitCode = result.status ?? 1
  } else {
    // Gegenprobe am fertigen Artefakt. Kurze Werte (z. B. „true") würden
    // zufällig irgendwo stehen und taugen nicht als Nachweis.
    const pruefbar = held.filter(([, v]) => v.length >= 12)
    const funde = new Set()
    for (const p of walk('.open-next')) {
      const inhalt = readFileSync(p, 'utf8')
      for (const [k, v] of pruefbar) if (inhalt.includes(v)) funde.add(`${k} in ${p}`)
    }
    if (funde.size) {
      console.error('[cf-build] ABBRUCH: Geheimnisse im Build-Artefakt gefunden:')
      for (const f of funde) console.error(`  - ${f}`)
      process.exitCode = 1
    } else {
      console.log(`[cf-build] Geprüft: keiner von ${pruefbar.length} geheimen Werten im Artefakt.`)
    }
  }
} catch (e) {
  console.error('[cf-build]', e instanceof Error ? e.message : e)
  process.exitCode = 1
} finally {
  restore()
}
