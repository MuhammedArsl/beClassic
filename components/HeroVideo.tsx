'use client'

import { useEffect, useRef } from 'react'

/**
 * Das Hero-Video: stumm, in Schleife, ohne Bedienelemente.
 *
 * Eigene Client-Komponente nur wegen „Bewegung reduzieren": Ein autoplay-
 * Video lässt sich per CSS nicht anhalten — die globale Regel in
 * globals.css kürzt Animationen, kein <video>. Wer die Einstellung gesetzt
 * hat, sieht deshalb nur das Poster, das erste Bild des Films.
 *
 * `muted` + `playsInline` sind keine Kür: Ohne sie spielt iOS Safari das
 * Video nicht von selbst ab, sondern zeigt einen Play-Knopf.
 */
export default function HeroVideo({
  src,
  poster,
  className,
}: {
  src: string
  poster: string
  className?: string
}) {
  const ref = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const video = ref.current
    if (!video) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    // Ausdrücklich auch als Eigenschaft: iOS entscheidet über Autoplay am
    // Element, nicht am Attribut im HTML.
    video.muted = true
    const apply = () => {
      if (reduce.matches) video.pause()
      // play() liefert ein Promise, das bei blockiertem Autoplay (Strom-
      // sparmodus) abgelehnt wird. Dann bleibt eben das Poster stehen.
      else video.play().catch(() => {})
    }
    apply()
    // Kam der erste Versuch zu früh (noch keine Daten), sobald das Video
    // abspielbereit ist, noch einmal — sonst stünde bis zum Neuladen das
    // Poster da.
    video.addEventListener('canplay', apply, { once: true })
    reduce.addEventListener('change', apply)
    return () => {
      video.removeEventListener('canplay', apply)
      reduce.removeEventListener('change', apply)
    }
  }, [])

  return (
    <video
      ref={ref}
      className={className}
      src={src}
      poster={poster}
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      aria-hidden="true"
      tabIndex={-1}
    />
  )
}
