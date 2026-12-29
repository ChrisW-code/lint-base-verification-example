import Link from 'next/link'

import { Snowfall } from '@/features/snow/snowfall.client'

const PAGE_LIST = [
  {
    href: '/deployment',
    title: 'Deployment',
    description: 'Follows every rule. The feature flag is read on the server.',
  },
  {
    href: '/inference',
    title: 'Inference',
    description: 'Breaks five rules behind oxlint-disable comments.',
  },
]

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <p className="eyebrow">lint-base-verification-example</p>
        <h1>Architecture rules, enforced by lint</h1>
        <p className="lead">
          Eight lint rules replace a page of markdown instructions. Delete an <code>oxlint-disable</code> comment and
          run <code>pnpm lint</code> to watch one fire.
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
          Meanwhile, there is snow to shovel. Press and drag across the pile to scoop a snowball, then roll it over the
          snow to grow it or throw it. Once two snowballs have grown eyes, knock them together to build a snowman. Click
          a snowman three times to knock it over.
        </p>
      </section>
      <Snowfall maxPileHeight={40} />
    </>
  )
}
