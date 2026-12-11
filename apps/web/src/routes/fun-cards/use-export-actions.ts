import { useState } from 'react'

import { downloadBlob } from '@/lib/download'

import { exportCard, exportFileName, type ExportKind } from './export'
import type { CardPhoto, RenderInput } from './render'

/** The export buttons' state: which file is being made, and whether the last one failed. */
export function useExportActions(input: RenderInput, photo: CardPhoto) {
  const [busy, setBusy] = useState<ExportKind | null>(null)
  const [failed, setFailed] = useState(false)

  return {
    busy,
    failed,
    run: async (kind: ExportKind): Promise<void> => {
      if (busy) return
      setBusy(kind)
      setFailed(false)
      try {
        downloadBlob(await exportCard(kind, input, photo), exportFileName(kind, input.doc))
      } catch {
        setFailed(true)
      } finally {
        setBusy(null)
      }
    }
  }
}
