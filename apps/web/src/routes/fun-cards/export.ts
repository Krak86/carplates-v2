import { CARD_SIZE, renderToCanvas, type CardPhoto, type RenderInput } from './render'
import { renderScan } from './scan'
import { NOVELTY_NOTE } from './types'

export const EXPORT_KINDS = ['png', 'pdf', 'scan'] as const
export type ExportKind = (typeof EXPORT_KINDS)[number]

/** PNG exports are rendered at this multiple of the on-screen canvas (ID-1 at 300 dpi already, so 1 is print size). */
const PNG_SCALE = 1
/** Real size on paper: ID-1 for the licence and техпаспорт, A6 landscape for the policy. */
const PAPER_MM: Readonly<Record<RenderInput['doc'], number>> = { licence: 85.6, registration: 85.6, policy: 148 }

function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), 'image/png')
  )
}

/** Every export path starts from `renderToCanvas` / `renderScan`, which draw the watermark: nothing here can skip it. */
export function exportPng(input: RenderInput, photo: CardPhoto): Promise<Blob> {
  return toBlob(renderToCanvas(input, photo, PNG_SCALE))
}

export function exportScan(input: RenderInput, photo: CardPhoto, seed = Date.now() % 100000): Promise<Blob> {
  return toBlob(renderScan(input, photo, seed))
}

/** One A4 page: the watermarked card at real size, and a footer saying it is a novelty image. */
export async function exportPdf(input: RenderInput, photo: CardPhoto): Promise<Blob> {
  const canvas = renderToCanvas(input, photo, PNG_SCALE)
  // jspdf is only fetched when a PDF is asked for (same rationale as `lib/export-pdf.ts`).
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
  const page = { w: pdf.internal.pageSize.getWidth(), h: pdf.internal.pageSize.getHeight() }
  const width = PAPER_MM[input.doc]
  const size = CARD_SIZE[input.doc]
  const height = (width * size.height) / size.width
  pdf.setProperties({ title: 'carsua FUN CARD', subject: NOVELTY_NOTE, creator: 'carsua.app' })
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', (page.w - width) / 2, 30, width, height)
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(10)
  pdf.setTextColor(110, 110, 110)
  pdf.text(`${NOVELTY_NOTE} - carsua.app`, page.w / 2, 30 + height + 10, { align: 'center' })
  return pdf.output('blob')
}

const EXPORTERS: Readonly<Record<ExportKind, (input: RenderInput, photo: CardPhoto) => Promise<Blob>>> = {
  png: exportPng,
  pdf: exportPdf,
  scan: (input, photo) => exportScan(input, photo)
}

export const exportCard = (kind: ExportKind, input: RenderInput, photo: CardPhoto): Promise<Blob> =>
  EXPORTERS[kind](input, photo)

export function exportFileName(kind: ExportKind, doc: RenderInput['doc']): string {
  return `carsua-fun-${doc}${kind === 'scan' ? '-scan' : ''}.${kind === 'pdf' ? 'pdf' : 'png'}`
}
