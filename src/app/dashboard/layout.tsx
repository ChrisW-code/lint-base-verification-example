import type { ReactNode } from 'react'

import { PageHeader } from '@/components/page-header'

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <section>
      <PageHeader title="Dashboard" />
      {children}
    </section>
  )
}
