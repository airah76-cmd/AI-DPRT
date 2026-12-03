import { describe, expect, it } from 'vitest'
import { ALL_ITEMS } from '../rubric'
import { geminiResponseSchema, PROMPT_VERSION } from '../prompts/review-schema'
import { buildSystemPrompt } from './build-prompt'
import sample from './fixtures/valid-reply.json'
import { generateReview, geminiConfig, GeminiReviewError, redactError, type CallModel, type ModelRequest } from './gemini'
import { REVIEW_V1_SYSTEM_PROMPT } from './review-prompt'

const VALID = JSON.stringify(sample)

/** A fake model that returns the given replies in turn and records each request. */
function fakeModel(replies: (string | Error)[]) {
  const requests: ModelRequest[] = []
  const call: CallModel = async (req) => {
    requests.push(req)
    const next = replies[requests.length - 1]
    if (next instanceof Error) throw next
    return next
  }
  return { call, requests }
}

const run = (call: CallModel) =>
  generateReview({ planText: '[p.1]\nteks', systemPrompt: 'SYSTEM', model: 'test-model', callModel: call })

describe('generateReview', () => {
  it('returns the checked review on the first valid reply', async () => {
    const m = fakeModel([VALID])
    const res = await run(m.call)
    expect(res.attempts).toBe(1)
    expect(res.model).toBe('test-model')
    expect(res.review.criteria).toHaveLength(28)
    expect(res.rawReply).toBe(VALID)
    expect(m.requests[0]).toMatchObject({ model: 'test-model', systemPrompt: 'SYSTEM' })
    expect(m.requests[0].userContent).toContain('[p.1]\nteks')
  })

  it('retries once after an invalid reply and tells the model what was wrong', async () => {
    const m = fakeModel(['not json', VALID])
    const res = await run(m.call)
    expect(res.attempts).toBe(2)
    expect(m.requests).toHaveLength(2)
    expect(m.requests[1].userContent).toContain('The reply is not valid JSON.')
  })

  it('stops after two invalid replies with a readable error', async () => {
    const m = fakeModel(['not json', '{}', VALID])
    const err = await run(m.call).catch((e) => e)
    expect(err).toBeInstanceOf(GeminiReviewError)
    expect(err.message).toContain('could not be used after 2 tries')
    expect(err.rawReplies).toEqual(['not json', '{}'])
    expect(m.requests).toHaveLength(2)
  })

  it('does not retry when the API call itself fails', async () => {
    const m = fakeModel([Object.assign(new Error('quota exceeded\nstack...'), { status: 429 })])
    const err = await run(m.call).catch((e) => e)
    expect(err).toBeInstanceOf(GeminiReviewError)
    expect(err.message).toContain('HTTP 429: quota exceeded')
    expect(err.message).not.toContain('stack')
    expect(m.requests).toHaveLength(1)
  })
})

describe('API errors shown to the officer', () => {
  const failWith = (status: number, message: string) => run(fakeModel([Object.assign(new Error(message), { status })]).call).catch((e) => e)
  const google = (status: string, message: string, reason = 'OTHER') =>
    JSON.stringify({ error: { message, status, details: [{ reason }] } })

  it('says plainly that the key was refused', async () => {
    for (const err of [
      await failWith(400, google('INVALID_ARGUMENT', 'API key not valid.', 'API_KEY_INVALID')),
      await failWith(401, google('UNAUTHENTICATED', 'no')),
      await failWith(403, google('PERMISSION_DENIED', 'no')),
    ]) {
      expect(err).toBeInstanceOf(GeminiReviewError)
      expect(err.message).toContain('refused the API key')
      expect(err.message).not.toContain('{')
    }
  })

  it('shows the sentence, not the JSON, for other errors', async () => {
    const err = await failWith(404, google('NOT_FOUND', 'The model was not found.'))
    expect(err.message).toContain('HTTP 404: The model was not found.')
    expect(err.message).not.toContain('{')
  })
})

describe('redactError', () => {
  it('removes the API key from an error message and keeps the status', () => {
    const e = Object.assign(new Error('bad request for key=SECRET123 (SECRET123)'), { status: 400 })
    const clean = redactError(e, 'SECRET123') as Error & { status: number }
    expect(clean.message).toBe('bad request for key=[redacted] ([redacted])')
    expect(clean.status).toBe(400)
  })
  it('leaves other errors as they are', () => {
    const e = new Error('quota exceeded')
    expect(redactError(e, 'SECRET123')).toBe(e)
  })
})

describe('geminiConfig', () => {
  it('reads the model from the environment', () => {
    expect(geminiConfig({ GEMINI_API_KEY: 'k', GEMINI_MODEL: ' some-model ' })).toEqual({ apiKey: 'k', model: 'some-model' })
  })
  it('refuses to run without a key or model', () => {
    expect(() => geminiConfig({ GEMINI_API_KEY: 'k' })).toThrow(GeminiReviewError)
    expect(() => geminiConfig({ GEMINI_MODEL: 'm' })).toThrow(/GEMINI_API_KEY or GEMINI_MODEL/)
  })
})

describe('system prompt', () => {
  it('lists every rubric item and critical gap, with no placeholders left', () => {
    for (const i of ALL_ITEMS) {
      expect(REVIEW_V1_SYSTEM_PROMPT).toContain(`- ${i.id} ${i.title}`)
      if (i.criticalGap) expect(REVIEW_V1_SYSTEM_PROMPT).toContain(`${i.criticalGap}: ${i.id}`)
    }
    expect(REVIEW_V1_SYSTEM_PROMPT).not.toMatch(/\{\{|\[Inserted from|\[Replaced by/)
    expect(REVIEW_V1_SYSTEM_PROMPT).toContain('exactly 28 items')
  })

  it('refuses a template without its placeholders', () => {
    expect(() => buildSystemPrompt('# ROLE only')).toThrow(/missing \{\{SUB_CRITERIA\}\}/)
  })

  it('is version review-v1', () => {
    expect(PROMPT_VERSION).toBe('review-v1')
  })
})

describe('geminiResponseSchema', () => {
  it('allows only the 28 rubric ids, with no list length Gemini refuses, and at most 10 actions', () => {
    const s = geminiResponseSchema() as any
    expect(s.$schema).toBeUndefined()
    expect(s.properties.criteria).not.toHaveProperty('minItems')
    expect(s.properties.criteria).not.toHaveProperty('maxItems')
    expect(s.properties.criteria.items.properties.id.enum).toEqual(ALL_ITEMS.map((i) => i.id))
    expect(s.properties.draft_actions.maxItems).toBe(10)
    expect(s.required).toEqual(['documents_reviewed', 'missing_documents', 'policy_reference', 'criteria', 'draft_actions'])
  })
})
