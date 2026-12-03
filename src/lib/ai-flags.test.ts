import { describe, expect, it } from 'vitest'
import { flagReasons } from './ai-flags'

const base = { aiQuote: 'teks', quoteCheck: 'found' as const, quoteCheckNote: 'Quote found on p.1', aiFlags: [] as string[] }

describe('flagReasons', () => {
  it('is empty when every check passed', () => expect(flagReasons(base)).toEqual([]))
  it('flags a page mismatch with its note', () =>
    expect(flagReasons({ ...base, quoteCheck: 'page-mismatch', quoteCheckNote: 'Quote found on p.3, cited p.1' })).toEqual(['Quote found on p.3, cited p.1']))
  it('flags a quote that is not in the plan', () =>
    expect(flagReasons({ ...base, quoteCheck: 'none', quoteCheckNote: 'Quote not found in plan text' })).toEqual(['Quote not found in plan text']))
  it('does not flag an item with no quote', () =>
    expect(flagReasons({ ...base, aiQuote: '', quoteCheck: 'none', quoteCheckNote: 'No quote' })).toEqual([]))
  it('shows parser flags in plain words and keeps unknown codes', () =>
    expect(flagReasons({ ...base, aiFlags: ['quote-too-long', 'missing-location', 'new-code'] })).toEqual([
      'Quote is longer than 25 words',
      'Scored 1 or more, but no section or page given',
      'new-code',
    ]))
})
