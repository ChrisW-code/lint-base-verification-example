import Link from 'next/link'

import { Snowfall } from '@/features/snow/snowfall.client'

const PAGE_LIST = [
  { href: '/deployment', title: 'Deployment', description: 'Follows every rule. The cookie override is read on the server.' },
  { href: '/inference', title: 'Inference', description: 'Breaks seven rules behind eslint-disable comments.' },
]

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <p className="eyebrow">lint-base-verification-example</p>
        <h1>Architecture rules, enforced by lint</h1>
        <p className="lead">
          Seven ESLint rules replace a page of markdown instructions. Run <code>pnpm lint:demo</code> to watch them
          fire.
        </p>
        <ul className="card-list">
          {PAGE_LIST.map(({ href, title, description }) => (
            <li key={href}>
              <Link href={href} className="card">
                <strong>{title}</strong>
                <span>{description}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="hint">
          Meanwhile, shovel some snow: sweep the pile with your mouse, or hold and drag to scoop it into snowballs.
        </p>
      </section>
      <Snowfall pileKey="home" maxPileHeight={120} />
    </>
  )
}
