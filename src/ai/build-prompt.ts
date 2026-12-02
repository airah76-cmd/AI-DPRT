// Ticket 06: review-v1.md + rubric.ts -> the system prompt sent to Gemini.
// The template is passed in rather than imported here, so this file also runs
// under plain Node (scripts/ai-check.ts reads the .md file from disk). The app
// gets the template from src/ai/review-prompt.ts.
import '@tanstack/react-start/server-only'
import { ALL_ITEMS, DIMENSIONS } from '../rubric'

const PLACEHOLDERS = ['{{SUB_CRITERIA}}', '{{CRITICAL_GAPS}}', '{{ITEM_COUNT}}'] as const

/** STEP 4: every dimension and sub-criterion, with what a 4 looks like. */
export function subCriteriaText(): string {
  return DIMENSIONS.map((d) => {
    const items = d.items.map((i) => {
      const critical = i.criticalGap ? ` [critical: ${i.criticalGap}]` : ''
      return `- ${i.id} ${i.title}${critical}. A 4 looks like: ${i.fourLooksLike}.`
    })
    return [`Dimension ${d.id}: ${d.title} (${d.weight}%)`, ...items].join('\n')
  }).join('\n\n')
}

/** STEP 5: the critical sub-criteria. The code, not the AI, decides which gaps exist. */
export function criticalGapsText(): string {
  const lines = ALL_ITEMS.filter((i) => i.criticalGap).map((i) => `- ${i.criticalGap}: ${i.id} ${i.title}`)
  return [
    'A critical gap is a critical sub-criterion scored 0 or 1. The critical sub-criteria are:',
    ...lines,
    'Score these items with extra care and put their actions first in the action register. Do not report gap flags in the output: the application works them out from the scores.',
  ].join('\n')
}

export function buildSystemPrompt(template: string): string {
  for (const p of PLACEHOLDERS) {
    if (!template.includes(p)) throw new Error(`Prompt template is missing ${p}`)
  }
  return template
    .replaceAll('{{SUB_CRITERIA}}', subCriteriaText())
    .replaceAll('{{CRITICAL_GAPS}}', criticalGapsText())
    .replaceAll('{{ITEM_COUNT}}', String(ALL_ITEMS.length))
}

/** The user message: the plan text, with a line explaining the page markers. */
export function buildUserContent(planText: string): string {
  return [
    'Review the plan below. Each page starts with a marker [p.N], where N is the page number; use these markers for page citations.',
    '',
    planText,
  ].join('\n')
}
