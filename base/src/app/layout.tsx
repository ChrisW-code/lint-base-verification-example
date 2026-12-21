import type { Metadata } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { UserBadge } from '@/features/auth/components/user-badge'

import './globals.css'

export const metadata: Metadata = {
  title: 'Console',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header>
          <Link href="/">Console</Link> <UserBadge />
        </header>
        <main>{children}</main>
      </body>
    </html>
  )
}
