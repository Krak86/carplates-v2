import 'server-only'
import type { Metadata } from 'next'

import './globals.css'

export const metadata: Metadata = {
  title: { default: 'Cars UA console', template: '%s - Cars UA console' },
  description: 'Cars UA admin console: data status and ingest jobs, photo curation and story preview for carsua.app.',
  applicationName: 'Cars UA console',
  robots: { index: false, follow: false }
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  )
}
