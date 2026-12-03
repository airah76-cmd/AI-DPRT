// Why an AI item needs the officer's attention, in plain words (Verify screen).
// Codes come from src/ai/parse-review.ts (criterion_scores.ai_flags).
const FLAG_TEXT: Record<string, string> = {
  'quote-too-long': 'Quote is longer than 25 words',
  'missing-quote': 'Scored 1 or more, but no quote given',
  'missing-location': 'Scored 1 or more, but no section or page given',
}

export type FlagInput = {
  aiQuote: string
  quoteCheck: 'found' | 'page-mismatch' | 'none'
  quoteCheckNote: string
  aiFlags: string[]
}

/** Empty when the item passed every check. A quote that is not in the plan text is always flagged. */
export function flagReasons(s: FlagInput): string[] {
  const reasons: string[] = []
  if (s.quoteCheck === 'page-mismatch') reasons.push(s.quoteCheckNote || 'Quote found on a different page')
  if (s.quoteCheck === 'none' && s.aiQuote.trim() !== '') reasons.push(s.quoteCheckNote || 'Quote not found in plan text')
  return [...reasons, ...s.aiFlags.map((f) => FLAG_TEXT[f] ?? f)]
}
