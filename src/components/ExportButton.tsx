import { useState } from 'react'
import { Icon } from './ui'
import { downloadText } from '../lib/format'
import { exportCsv } from '../server/export'

/** Downloads one CSV file, with its own busy and error states. */
export function ExportButton({ reviewId, kind, className }: { reviewId: string; kind: 'review' | 'actions'; className: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run() {
    setBusy(true)
    setError('')
    try {
      const file = await exportCsv({ data: { reviewId, kind } })
      if (file) downloadText(file.filename, file.content)
      else setError('This review no longer exists.')
    } catch {
      setError('Could not export. Check your connection and try again.')
    }
    setBusy(false)
  }

  return (
    <div className="stack tight" style={{ gap: 4 }}>
      <button type="button" className={className} onClick={run} disabled={busy} aria-busy={busy}>
        <Icon.download />
        {busy ? 'Preparing…' : kind === 'review' ? 'Export review CSV' : 'Export actions CSV'}
      </button>
      {error && (
        <span role="alert" className="error">
          {error}
        </span>
      )}
    </div>
  )
}
