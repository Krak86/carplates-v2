import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminAiUsageResponse } from '@carplates/shared'

import { ApiError } from '@/lib/api'
import { i18nReady } from '@/i18n'
import { expectNoA11yViolations } from '@/test/axe'
import AiUsageSection from './AiUsageSection'
import { formatErrorCodes, formatTokens, tokensPerMessage } from './helpers'

await i18nReady

const api = vi.hoisted(() => ({ getAdminAiUsage: vi.fn() }))

vi.mock(import('@/lib/api'), async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getAdminAiUsage: api.getAdminAiUsage
}))

const usage = (over: Partial<AdminAiUsageResponse> = {}): AdminAiUsageResponse => ({
  days: 30,
  budget: 400,
  today: '2026-12-11',
  totals: { requests: 108, messages: 9, toolCalls: 1, inputTokens: 123456, outputTokens: 7000, errors: 3 },
  byDay: [
    {
      day: '2026-12-11',
      requests: 100,
      messages: 1,
      toolCalls: 1,
      inputTokens: 1000,
      outputTokens: 200,
      errors: 3,
      errorsByCode: { rate: 2, budget: 1 }
    },
    {
      day: '2026-12-10',
      requests: 8,
      messages: 8,
      toolCalls: 0,
      inputTokens: 5000,
      outputTokens: 800,
      errors: 0,
      errorsByCode: {}
    }
  ],
  ...over
})

function renderSection(days = 30) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <AiUsageSection days={days} />
    </QueryClientProvider>
  )
}

describe('AiUsageSection', () => {
  beforeEach(() => {
    api.getAdminAiUsage.mockReset()
    api.getAdminAiUsage.mockResolvedValue(usage())
  })

  it("shows today's calls against the budget, the token totals and the by-day table", async () => {
    const { container } = renderSection(7)
    expect(await screen.findByText('100 / 400')).toBeTruthy()
    expect(api.getAdminAiUsage).toHaveBeenCalledWith(7)
    expect(screen.getByText(/300 left of 400/)).toBeTruthy()
    expect(screen.getByText('123,456')).toBeTruthy()
    const table = screen.getByRole('table', { name: /gemini usage by day/i })
    expect(within(table).getByText('25%')).toBeTruthy() // 100 of 400
    expect(within(table).getByText('budget x1, rate x2')).toBeTruthy()
    expect(container.textContent).not.toContain('admin.aiUsage')
    await expectNoA11yViolations(container)
  })

  it('counts today as zero when only older days have rows', async () => {
    api.getAdminAiUsage.mockResolvedValue(usage({ byDay: usage().byDay.slice(1) }))
    renderSection()
    expect(await screen.findByText('0 / 400')).toBeTruthy()
  })

  it('says so when nothing was counted', async () => {
    api.getAdminAiUsage.mockResolvedValue(usage({ byDay: [] }))
    renderSection()
    expect(await screen.findByText(/No Gemini calls were counted in the last 30 days/)).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('shows an alert when the request fails', async () => {
    api.getAdminAiUsage.mockRejectedValue(new ApiError(500, 'boom'))
    renderSection()
    expect(await screen.findByRole('alert')).toBeTruthy()
  })
})

describe('AI usage helpers', () => {
  it('formats tokens, error codes and tokens per message', () => {
    expect(formatTokens(1234567)).toBe('1,234,567')
    expect(formatErrorCodes({})).toBe('-')
    expect(formatErrorCodes({ rate: 0 })).toBe('-')
    expect(formatErrorCodes({ rate: 2, budget: 1 })).toBe('budget x1, rate x2')
    expect(tokensPerMessage(900, 100, 4)).toBe(250)
    expect(tokensPerMessage(1, 1, 0)).toBeNull()
  })
})
