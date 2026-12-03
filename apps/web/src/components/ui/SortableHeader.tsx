import type { ReactNode } from 'react'

type Props = {
  /** Current direction of this column, `false` when the table is not sorted by it. */
  sorted: false | 'asc' | 'desc'
  onToggle: (event: unknown) => void
  children: ReactNode
}

/** A sortable column header: a real button inside `<th aria-sort>` (keyboard, screen reader), the arrow is visual only. */
export default function SortableHeader({ sorted, onToggle, children }: Props): ReactNode {
  return (
    <th
      scope="col"
      aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'}
      className="px-3 py-2 text-left font-medium select-none"
    >
      <button type="button" onClick={onToggle} className="cursor-pointer font-medium">
        {children}
        <span aria-hidden>{sorted === 'asc' ? ' ▲' : sorted === 'desc' ? ' ▼' : ''}</span>
      </button>
    </th>
  )
}
