import Link from 'next/link'

import { Counter } from '@/components/counter.client'
import { PageHeader } from '@/components/page-header'

export default function HomePage() {
  return (
    <>
      <PageHeader title="Home" />
      <ul>
        <li>
          <Link href="/deployment">Deployment</Link>
        </li>
        <li>
          <Link href="/inference">Inference</Link>
        </li>
        <li>
          <Link href="/dashboard">Dashboard</Link>
        </li>
      </ul>
      <Counter />
    </>
  )
}
