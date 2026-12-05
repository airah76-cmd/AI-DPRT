export type TextSection = { page: number | null; text: string }

/**
 * Anchor id of each section: `page-N` for the first section with page N, so other
 * screens can link to `…/text#page-N`; `section-i` otherwise (no page, or a repeated page).
 */
export function sectionIds(sections: TextSection[]): string[] {
  const seen = new Set<number>()
  return sections.map((s, i) => {
    if (s.page === null || seen.has(s.page)) return `section-${i}`
    seen.add(s.page)
    return `page-${s.page}`
  })
}

/**
 * Splits plan text for the full-text page at markers that start a line.
 * Nothing is dropped: text before the first marker is a section with no page.
 */
export function textSections(planText: string): TextSection[] {
  const [before, ...rest] = planText.split(/^[ \t]*\[p\.(\d+)\]/m)
  const out: TextSection[] = before.trim() ? [{ page: null, text: before.trim() }] : []
  for (let i = 0; i < rest.length; i += 2) out.push({ page: Number(rest[i]), text: rest[i + 1].trim() })
  return out
}
