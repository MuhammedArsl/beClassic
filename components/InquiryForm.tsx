'use client'

import { site } from '@/data/site'
import type { Vehicle } from '@/lib/types'
import Reveal from './Reveal'

interface InquiryFormProps {
  vehicle: Vehicle
  showIndex?: boolean
}

const bookingUrl = 'https://buchen.beclassic.at/'

const bookingSteps = [
  { title: 'Wunschtermin wählen', text: 'Mietpaket auswählen und freie Termine im Kalender prüfen.' },
  { title: 'Anfrage absenden', text: 'Persönliche Daten und die erforderlichen Unterlagen online übermitteln.' },
  { title: 'Freigabe erhalten', text: 'Nach unserer Prüfung erhalten Sie den Mietvertrag und die passenden Hinweise per E-Mail.' },
  { title: 'Reservierung abschließen', text: 'Vertrag digital unterzeichnen und, falls vorgesehen, die Anzahlung leisten.' },
]

export default function InquiryForm({ vehicle, showIndex = true }: InquiryFormProps) {
  return (
    <section id="anfrage" className="relative bg-shell py-20 sm:py-36">
      <div className="mx-auto max-w-[1400px] px-6 sm:px-10">
        <div className="grid gap-12 sm:gap-16 lg:grid-cols-12 lg:gap-20">
          <div className="min-w-0 lg:col-span-5">
            <div className="lg:sticky lg:top-32">
              <Reveal>
                <div className="flex items-center gap-4">
                  {showIndex && (
                    <span className="text-[0.8125rem] tracking-[0.28em] text-champagne">03</span>
                  )}
                  <span aria-hidden="true" className="h-px w-10 bg-line-strong" />
                  <span className="eyebrow">Reservierung</span>
                </div>
              </Reveal>
              <h2 className="display mt-7 text-[clamp(2.25rem,5.2vw,4rem)] text-ink">
                <Reveal variant="line" as="span" delay={60}>Ihr Wunschtermin.</Reveal>
                <Reveal variant="line" as="span" delay={160}>
                  <span className="italic text-champagne">Ihr besonderer Moment.</span>
                </Reveal>
              </h2>
              <Reveal delay={240}>
                <p className="lede mt-8 max-w-md">
                  Planen Sie Ihr Oldtimer-Erlebnis und fragen Sie Ihren Termin für 2027 direkt über unsere Online-Reservierung an.
                </p>
              </Reveal>
              <Reveal delay={380}>
                <div className="mt-10 border-t border-line pt-8">
                  <p className="eyebrow">Direkter Kontakt</p>
                  <div className="mt-5 space-y-5 sm:space-y-2">
                    <a href={`mailto:${site.contact.email}`} className="link-underline tap-area block w-fit text-[1.0625rem] font-normal text-ink">
                      {site.contact.email}
                    </a>
                    <a href={`tel:${site.contact.phoneHref}`} className="link-underline tap-area block w-fit text-[1.0625rem] font-normal text-ink">
                      {site.contact.phone}
                    </a>
                  </div>
                </div>
              </Reveal>
            </div>
          </div>
          <div className="min-w-0 lg:col-span-7">
            <Reveal delay={120}>
              <div className="border border-line-strong bg-cream px-6 py-9 sm:px-10 sm:py-12">
                <p className="eyebrow">Online-Reservierung 2027</p>
                <h3 className="display mt-5 break-words text-[clamp(2rem,4vw,3rem)] text-ink">{vehicle.name}</h3>
                <ol className="mt-8 divide-y divide-line border-y border-line">
                  {bookingSteps.map((step, index) => (
                    <li key={step.title} className="flex gap-4 py-4 sm:gap-6">
                      <span aria-hidden="true" className="shrink-0 pt-1 text-[0.8125rem] tracking-[0.14em] text-champagne">0{index + 1}</span>
                      <div className="min-w-0">
                        <h4 className="text-[1.0625rem] font-medium text-ink">{step.title}</h4>
                        <p className="mt-1 text-[0.9375rem] leading-relaxed text-mist">{step.text}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <a href={bookingUrl} className="mt-8 flex min-h-14 w-full items-center justify-center gap-3 bg-ink px-5 py-4 text-center text-[0.875rem] font-medium uppercase tracking-[0.13em] text-cream transition-colors duration-300 hover:bg-champagne focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink">
                  <span>Verfügbarkeit prüfen &amp; Termin anfragen</span>
                  <span aria-hidden="true" className="shrink-0 text-xl">→</span>
                </a>
                <p className="mt-5 text-[0.875rem] leading-relaxed text-mist">
                  Ihre Anfrage ist noch keine verbindliche Buchung. Die Reservierung wird erst nach digitaler Vertragsunterzeichnung und bestätigter Anzahlung verbindlich, sofern eine Anzahlung vorgesehen ist.
                </p>
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  )
}
