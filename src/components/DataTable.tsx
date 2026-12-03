// The data tables (ticket 12). On a phone each row becomes a small card with its
// column names, so nothing needs sideways scrolling (styles.css). The roles are
// written out because that layout would otherwise hide the table from screen readers.
import type { CSSProperties, ReactNode } from 'react'

export type Column = { label: string; num?: boolean; width?: string }

export function DataTable({ label, columns, minWidth, className = '', children }: { label: string; columns: Column[]; minWidth: number; className?: string; children: ReactNode }) {
  return (
    // Focusable: a keyboard user can scroll a wide table with the arrow keys.
    <div className="table-wrap" role="region" aria-label={`${label} (table)`} tabIndex={0}>
      <table role="table" className={`data ${className}`} style={{ '--table-min': `${minWidth}px` } as CSSProperties}>
        <thead role="rowgroup">
          <tr role="row">
            {columns.map((c) => (
              <th key={c.label} role="columnheader" scope="col" className={c.num ? 'num' : undefined} style={{ width: c.width }}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">{children}</tbody>
      </table>
    </div>
  )
}

/** One cell. `label` is its column name, shown beside the value on a phone. */
export function Cell({ label, className = '', num, style, children }: { label: string; className?: string; num?: boolean; style?: CSSProperties; children: ReactNode }) {
  return (
    <td role="cell" data-label={label} className={`${num ? 'num ' : ''}${className}`} style={style}>
      <div className="cell">{children}</div>
    </td>
  )
}
