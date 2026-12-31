import { beforeAll, describe, expect, it } from 'vitest'

import i18n, { i18nReady, loadLang } from '@/i18n'

describe('Ukrainian plural forms', () => {
  beforeAll(async () => {
    await i18nReady
    await loadLang('ua')
    await i18n.changeLanguage('ua')
  })

  it.each([
    [1, 'рядок'],
    [2, 'рядки'],
    [5, 'рядків'],
    [21, 'рядок'],
    [26, 'рядків']
  ])('%i takes "%s"', (count, word) => {
    expect(i18n.t('compare.hidden', { count })).toContain(`${count} ${word},`)
  })
})
