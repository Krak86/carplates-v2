import './globals.css'

import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Cars UA console',
  description: 'Admin console for carsua.app',
  robots: { index: false, follow: false }
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  )
}
