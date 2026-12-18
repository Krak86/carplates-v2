import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { i18nReady } from '@/i18n'
import LoginButton from '@/components/auth/LoginButton'

const session = vi.hoisted(() => ({ user: null as null | { id: string; email: string } }))

vi.mock(import('@/components/auth/use-session'), () => ({ useSession: () => ({ user: session.user }) }) as never)
vi.mock(import('@/hooks/useOnlineStatus'), () => ({ useOnlineStatus: () => true }))
vi.mock(import('@/components/auth/GoogleSignInButton'), () => ({ default: () => <p>google-sign-in</p> }))
vi.mock(import('@/components/auth/TelegramSignInButton'), () => ({ default: () => null }))
vi.mock(import('@/components/auth/EmailSignInForm'), () => ({ default: () => null }))
vi.mock(import('@/components/auth/AccountMenu'), () => ({ default: () => <p>account-menu</p> }))

await i18nReady

describe('LoginButton keys', () => {
  beforeEach(() => {
    session.user = null
  })

  it('anonymous: aria-expanded / aria-controls follow the popover, Escape closes and refocuses the button', async () => {
    render(<LoginButton />)
    const button = screen.getByRole('button', { name: 'Sign in' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).not.toHaveAttribute('aria-controls')

    fireEvent.click(button)
    await screen.findByText('google-sign-in')
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById(button.getAttribute('aria-controls') as string)).toContainElement(
      screen.getByText('google-sign-in')
    )

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByText('google-sign-in')).not.toBeInTheDocument()
    expect(button).toHaveFocus()
  })

  it('signed in: opens the account menu and Escape closes it', async () => {
    session.user = { id: 'u1', email: 'a@b.c' }
    render(<LoginButton />)
    fireEvent.click(screen.getByRole('button', { name: 'Account' }))
    await screen.findByText('account-menu')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByText('account-menu')).not.toBeInTheDocument()
  })

  it('Escape is left to an open alert dialog', async () => {
    render(<LoginButton />)
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await screen.findByText('google-sign-in')
    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'alertdialog')
    document.body.append(dialog)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.getByText('google-sign-in')).toBeInTheDocument()
    dialog.remove()
  })
})
