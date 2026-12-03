import { useState } from 'react'
import { BusyButton, LiveStatus, SaveError } from './states'
import { Icon } from './ui'
import { downloadText } from '../lib/format'
import { exportCsv } from '../server/export'

/** Downloads one CSV file, with its own busy and error states. */
export function ExportButton({ reviewId, kind, className }: { reviewId: string; kind: 'review' | 'actions'; className: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  async function run() {
    setBusy(true)
    setError('')
    setDone('')
    try {
      const file = await exportCsv({ data: { reviewId, kind } })
      if (file) {
        downloadText(file.filename, file.content)
        setDone(`${file.filename} downloaded.`)
      } else setError('This review no longer exists.')
    } catch {
      setError('Could not export. Check your connection and try again.')
    }
    setBusy(false)
  }

  return (
    <div className="stack tight" style={{ gap: 4 }}>
      <BusyButton className={className} onClick={() => void run()} busy={busy} busyLabel="Preparing…" icon={<Icon.download />}>
        {kind === 'review' ? 'Export review CSV' : 'Export actions CSV'}
      </BusyButton>
      <SaveError>{error}</SaveError>
      <LiveStatus>{done}</LiveStatus>
    </div>
  )
}
