import Image from 'next/image'
import { useId } from 'react'
import { reviewStudies, type ReviewStudy } from '@/lib/reviewStudies'
import { Eyebrow } from './Eyebrow'
import { ResearchDeck } from './ResearchDeck'

export function ResearchPlaque({ study, sizes = 'auto, (max-width: 620px) calc(100vw - 48px), min(55vw, 595px)' }: {
  study: ReviewStudy
  sizes?: string
}) {
  const descriptionId = useId()
  return (
    <a className="research-plaque" href={study.href} target="_blank" rel="noopener noreferrer"
      aria-label={`${study.institution} — ${study.source}`} aria-describedby={descriptionId}>
      <Image
        src={study.artwork}
        width={1605}
        height={858}
        sizes={sizes}
        alt={`${study.sourceNote}. ${study.source}. ${study.finding}`}
      />
      <span id={descriptionId} className="sr-only">{study.finding}</span>
    </a>
  )
}

export function ResearchProof({ institutions }: { institutions?: ReviewStudy['institution'][] }) {
  return (
    <section className="research-proof" aria-labelledby="research-proof-title">
      <div className="research-proof-inner">
        <Eyebrow>Research</Eyebrow>
        <h2 className="research-proof-heading split-heading" id="research-proof-title">
          {institutions ? 'Published research on customer reviews' : <><span>published research on</span>{' '}<span>customer reviews</span></>}
        </h2>
        <ResearchDeck>
          {reviewStudies.filter(study => !institutions || institutions.includes(study.institution)).map(study => (
            <ResearchPlaque
              key={study.id}
              study={study}
              sizes="auto, (max-width: 809px) calc(100vw - 48px), (max-width: 929px) calc(100vw - 56px), min(calc(50vw - 33px), 595px)"
            />
          ))}
        </ResearchDeck>
      </div>
    </section>
  )
}
