import { useId } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

type Props = {
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}

/** Opt-in on sign-out: also wipe this device's history, favorites and offline data (shared-device privacy). */
export default function ClearDeviceCheckbox({ checked, disabled, onChange }: Props): ReactNode {
  const { t } = useTranslation()
  const id = useId()

  return (
    <div className="text-sm">
      <label htmlFor={id} className="flex cursor-pointer items-start gap-2">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={e => onChange(e.target.checked)}
          className="mt-0.5"
        />
        <span>
          <span className="font-medium">{t('auth.logout.clearDevice')}</span>
          <span className="block text-[var(--color-muted)]">{t('auth.logout.clearDeviceHint')}</span>
        </span>
      </label>
    </div>
  )
}
