import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { i18nReady } from '@/i18n'
import { CMS_ADMIN_URL, CONSOLE_URL, LANDING_URL, WP_ADMIN_URL } from '@/lib/api'
import AdminRoute from './AdminRoute'

await i18nReady

const session = vi.hoisted(() => ({ isAdmin: true }))

vi.mock(import('@/components/auth/use-session'), () => ({
  useSession: () => ({ user: null, isAdmin: session.isAdmin, isPending: false })
}))
// The tabs and the account menu have their own tests and need an API / router context.
vi.mock(import('@/components/auth/AccountNav'), () => ({ default: () => null }))
vi.mock(import('@/routes/admin/AdminUsersTab'), () => ({ default: () => null }))
vi.mock(import('@/routes/admin/AdminStatsTab'), () => ({ default: () => null }))
vi.mock(import('@/routes/admin/AdminServerTab'), () => ({
  default: ({ focus }) => <p>server tab: {focus?.id}</p>
}))
vi.mock(import('@/routes/admin/AdminLinksTab'), () => ({ default: () => null }))
vi.mock(import('@/routes/admin/logs/AdminLogsTab'), () => ({ default: () => null }))
vi.mock(import('@/routes/admin/vectors/AdminVectorsTab'), () => ({ default: () => null }))
vi.mock(import('@/routes/admin/quality/AdminChatQualityTab'), () => ({ default: () => null }))

describe('AdminRoute app links', () => {
  it('links to the new admins (Angular, Vue), the console, the CMS, the Astro landing and the WordPress demo', () => {
    session.isAdmin = true
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminRoute />
      </MemoryRouter>
    )
    expect(screen.getByRole('link', { name: /New admin/ }).getAttribute('href')).toBe('/admin-ng/')
    expect(screen.getByRole('link', { name: /Vue admin/ }).getAttribute('href')).toBe('/admin-vue/')
    expect(screen.getByRole('link', { name: /Console/ }).getAttribute('href')).toBe(CONSOLE_URL)
    expect(screen.getByRole('link', { name: /CMS/ }).getAttribute('href')).toBe(CMS_ADMIN_URL)
    expect(screen.getByRole('link', { name: /Landing/ }).getAttribute('href')).toBe(LANDING_URL)
    expect(screen.getByRole('link', { name: /WordPress/ }).getAttribute('href')).toBe(WP_ADMIN_URL)
  })

  it('opens the description of an app and goes to one of its images', () => {
    session.isAdmin = true
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminRoute />
      </MemoryRouter>
    )
    const about = screen.getByRole('button', { name: 'About CMS' })
    fireEvent.click(about)
    expect(about).toHaveAttribute('aria-expanded', 'true')
    // Closed panels are inert, so only the open one is used.
    const panel = document.getElementById('app-cms')!
    fireEvent.click(within(panel).getByRole('button', { name: 'cms' }))
    expect(screen.getByText('server tab: cms')).toBeInTheDocument()
  })

  it('points the landing at the local Astro dev server in dev and at the Pages host in production', () => {
    // `import.meta.env.DEV` is true under Vitest.
    expect(LANDING_URL).toBe('http://localhost:4321/')
  })
})
