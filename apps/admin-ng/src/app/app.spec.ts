import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'

import { App } from '@/app'
import { routes } from '@/app.routes'
import { CMS_ADMIN_URL, LANDING_URL, VUE_ADMIN_URL } from '@/core/urls'

const user = (role: 'user' | 'admin') => ({
  user: { id: '1', email: 'a@b.c', name: 'Ann', avatarUrl: null, role, createdAt: '2026-01-01' }
})

async function render(body: unknown) {
  TestBed.configureTestingModule({
    imports: [App],
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)]
  })
  const fixture = TestBed.createComponent(App)
  fixture.detectChanges()
  TestBed.inject(HttpTestingController)
    .expectOne('/api/auth/me')
    .flush(body as object)
  await fixture.whenStable()
  return fixture.nativeElement as HTMLElement
}

describe('App shell', () => {
  it('shows the sign-in link to an anonymous visitor', async () => {
    const el = await render({ user: null })
    expect(el.querySelector('a')?.textContent).toContain('Sign in on carsua.app')
    expect(el.querySelector('nav')).toBeNull()
  })

  it('shows the sign-in link to a non-admin', async () => {
    const el = await render(user('user'))
    expect(el.querySelector('nav')).toBeNull()
  })

  it('shows the sidebar to an admin', async () => {
    const el = await render(user('admin'))
    expect(el.querySelector('nav')?.textContent).toContain('Data status')
    expect(el.querySelector('nav')?.textContent).toContain('API playground')
  })

  it('links to the classic admin, the Vue admin, the CMS and the landing at the top', async () => {
    const el = await render(user('admin'))
    expect(el.querySelector('nav a[href$="/admin"]')?.textContent).toContain('Classic admin')
    expect(el.querySelector(`nav a[href="${VUE_ADMIN_URL}"]`)?.textContent).toContain('Vue admin')
    expect(el.querySelector(`nav a[href="${CMS_ADMIN_URL}"]`)?.textContent).toContain('CMS')
    expect(el.querySelector(`nav a[href="${LANDING_URL}"]`)?.textContent).toContain('Landing')
  })

  it('names the signed-in admin and signs out', async () => {
    const el = await render(user('admin'))
    expect(el.querySelector('header')?.textContent).toContain('Signed in as a@b.c')
    el.querySelector<HTMLButtonElement>('header button')?.click()
    TestBed.inject(HttpTestingController).expectOne('/api/auth/logout').flush({ user: null })
    await new Promise(resolve => setTimeout(resolve))
    expect(el.textContent).toContain('Sign in on carsua.app')
  })

  it('hides the playground link from a non-admin', async () => {
    const el = await render(user('user'))
    expect(el.textContent).not.toContain('API playground')
  })
})
