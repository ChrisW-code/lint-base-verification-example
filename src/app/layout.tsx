import Link from 'next/link'
import type { ReactNode } from 'react'

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <nav>
          <Link href="/deployment">Deployment</Link> | <Link href="/inference">Inference</Link>
        </nav>
        <main>{children}</main>
      </body>
    </html>
  )
}
