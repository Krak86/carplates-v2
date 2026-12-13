import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { THEFT_MIN_CASES, THEFT_MIN_FLEET, theftRatio } from '@carplates/shared'
import type { TheftRanking } from '@carplates/shared'

import { formatDay, formatPer10k } from '@/components/theft/helpers'
import Card from '@/components/ui/Card'
import { toIntlLocale } from '@/lib/intl'

type Props = {
  theft: TheftRanking
}

/**
 * "Cases per 10 000 registered cars" ranking of `/wanted`: models, then plate region x model, highest rate first. Only cells that pass the
 * minimum sample are listed (the API gates them). Counts and dates, never a verdict; the caveat says the rate runs high.
 */
export default function WantedTheftRanking({ theft }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.language)
  const number = new Intl.NumberFormat(locale)
  if (theft.byModel.length === 0) return null

  const date = theft.asOf ? formatDay(theft.asOf, locale) : '-'
  const lists = [
    {
      id: 'models',
      title: t('theft.rank.models'),
      rows: theft.byModel.map(r => ({
        key: `${r.make}/${r.model}`,
        label: (
          <Link to={`/cars/${r.make}/${r.model}`} className="text-[var(--color-primary)] hover:underline">
            {`${r.makeName} ${r.modelName}`.trim()}
          </Link>
        ),
        cell: r
      }))
    },
    {
      id: 'regions',
      title: t('theft.rank.regionModels'),
      rows: theft.byRegionModel.map(r => ({
        key: `${r.region}/${r.make}/${r.model}`,
        label: (
          <span>
            {`${r.makeName} ${r.modelName}`.trim()}
            <span className="text-[var(--color-muted)]">{` · ${r.region}`}</span>
          </span>
        ),
        cell: r
      }))
    }
  ].filter(l => l.rows.length > 0)

  return (
    <Card className="mb-6">
      <h2 className="mb-1 text-lg font-semibold">{t('theft.rank.title')}</h2>
      <p className="mb-3 text-sm text-[var(--color-muted)]">
        {t('theft.rank.intro', {
          date,
          average: formatPer10k(theft.overall, locale),
          cases: number.format(THEFT_MIN_CASES),
          fleet: number.format(THEFT_MIN_FLEET)
        })}
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        {lists.map(list => (
          <div key={list.id}>
            <h3 className="mb-1 text-base font-medium">{list.title}</h3>
            <div className="max-h-96 overflow-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-[var(--color-muted)]">
                  <tr>
                    <th className="py-1 pr-2 font-medium">{t('theft.rank.col.model')}</th>
                    <th className="px-2 py-1 text-right font-medium">{t('theft.rank.col.cases')}</th>
                    <th className="px-2 py-1 text-right font-medium">{t('theft.rank.col.fleet')}</th>
                    <th className="py-1 pl-2 text-right font-medium">{t('theft.rank.col.per10k')}</th>
                  </tr>
                </thead>
                <tbody>
                  {list.rows.map(r => (
                    <tr key={r.key} className="border-t border-[var(--color-border)]/50">
                      <td className="py-1 pr-2">{r.label}</td>
                      <td className="px-2 py-1 text-right tabular-nums">{number.format(r.cell.cases)}</td>
                      <td className="px-2 py-1 text-right tabular-nums">{number.format(r.cell.fleet)}</td>
                      <td
                        className="py-1 pl-2 text-right font-medium tabular-nums"
                        title={t('theft.rank.ratio', {
                          ratio: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(
                            theftRatio(r.cell, theft.overall) ?? 0
                          )
                        })}
                      >
                        {formatPer10k(r.cell, locale)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-[var(--color-muted)]">{t('theft.caveat')}</p>
    </Card>
  )
}
