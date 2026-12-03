export type TextSection = { page: number | null; text: string }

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
