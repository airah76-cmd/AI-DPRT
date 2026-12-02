// Ticket 02: converts the public seed PDF into plain text with a [p.N] marker
// at the start of each page. Runs locally once (`npm run seed:text`); the app
// never imports this file or pdfjs-dist. Later tickets (AI review, quote check,
// quality check) rely on the markers, so page N here must be PDF page N.
import { readFile, writeFile } from 'node:fs/promises'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

const PDF_PATH = 'seed/pelan-pengurusan-bencana.pdf'
const TEXT_PATH = 'seed/seberang-perai.txt'

/** One text run from pdfjs. Marked-content items have no `str`, so they are skipped. */
type TextRun = { str: string; hasEOL: boolean }

function isTextRun<T>(item: T): item is T & TextRun {
  return typeof item === 'object' && item !== null && 'str' in item && 'hasEOL' in item
}

/** Joins a page's text runs, keeping pdfjs's line breaks and tidying spaces. */
function pageText(runs: TextRun[]): string {
  const raw = runs.map((run) => run.str + (run.hasEOL ? '\n' : '')).join('')
  return raw
    .split('\n')
    .map((line) => line.replace(/[ \t ]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/―/g, '“') // this PDF's font maps “ to ― (horizontal bar)
    .replace(/‖/g, '”') // and ” to ‖ (double vertical line)
    .trim()
}

async function main() {
  const data = new Uint8Array(await readFile(PDF_PATH))
  const loadingTask = getDocument({ data, useSystemFonts: true, verbosity: 0 })
  const pdf = await loadingTask.promise
  const pages: string[] = []
  const emptyPages: number[] = []
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n)
    const content = await page.getTextContent()
    const text = pageText(content.items.filter(isTextRun))
    if (!text) emptyPages.push(n)
    pages.push(`[p.${n}]\n${text}`)
    page.cleanup()
  }
  await loadingTask.destroy()

  await writeFile(TEXT_PATH, pages.join('\n\n') + '\n', 'utf8')
  console.log(`Wrote ${TEXT_PATH}: ${pages.length} pages, markers [p.1] to [p.${pages.length}].`)
  if (emptyPages.length) console.warn(`Warning: no text on page(s) ${emptyPages.join(', ')} (scanned image?).`)
}

main().catch((error: unknown) => {
  console.error('FAIL:', error instanceof Error ? error.message : error)
  process.exitCode = 1
})
