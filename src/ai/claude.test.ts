import { describe, expect, it } from 'vitest'
import { ALL_ITEMS } from '../rubric'
import { responseSchema, PROMPT_VERSION } from '../prompts/review-schema'
import { buildSystemPrompt } from './build-prompt'
import sample from './fixtures/valid-reply.json'
import { generateReview, claudeConfig, AiReviewError, plainError, readReply, type CallModel, type ModelRequest } from './claude'
import { REVIEW_V1_SYSTEM_PROMPT } from './review-prompt'

const VALID = JSON.stringify(sample)

/** A fake model that returns the given replies in turn and records each request. */
function fakeModel(replies: (string | Error)[]) {
  const requests: ModelRequest[] = []
  const call: CallModel = async (req) => {
    requests.push(req)
    const next = replies[requests.length - 1]
    if (next instanceof Error) throw next
    return { text: next, model: req.model }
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
    expect(err).toBeInstanceOf(AiReviewError)
    expect(err.message).toContain('could not be used after 2 tries')
    expect(err.rawReplies).toEqual(['not json', '{}'])
    expect(m.requests).toHaveLength(2)
  })

  it('does not retry when the API call itself fails', async () => {
    const m = fakeModel([Object.assign(new Error('quota exceeded\nstack...'), { status: 429 })])
    const err = await run(m.call).catch((e) => e)
    expect(err).toBeInstanceOf(AiReviewError)
    expect(err.message).toContain('HTTP 429: quota exceeded')
    expect(err.message).not.toContain('stack')
    expect(m.requests).toHaveLength(1)
  })
})

describe('the model that is recorded', () => {
  it('is the one that wrote the reply, not the one asked for', async () => {
    const res = await run(async () => ({ text: VALID, model: 'fallback-model' }))
    expect(res.model).toBe('fallback-model')
  })
})

describe('API errors shown to the officer', () => {
  const failWith = (status: number, message: string) => run(fakeModel([Object.assign(new Error(message), { status })]).call).catch((e) => e)

  it('says plainly that the key was refused', async () => {
    for (const status of [401, 403]) {
      const err = await failWith(status, 'invalid x-api-key')
      expect(err).toBeInstanceOf(AiReviewError)
      expect(err.message).toContain('refused the API key')
    }
  })

  it('shows the status and the sentence for other errors', async () => {
    expect((await failWith(404, 'model: not found')).message).toContain('HTTP 404: model: not found')
  })
})

describe('plainError', () => {
  it("keeps Anthropic's sentence and the status, without the JSON or the key", () => {
    const body = { type: 'error', error: { type: 'invalid_request_error', message: 'bad key SECRET123' } }
    const clean = plainError(Object.assign(new Error(`400 ${JSON.stringify(body)}`), { status: 400, error: body }), 'SECRET123')
    expect(clean.message).toBe('bad key [redacted]')
    expect(clean).toHaveProperty('status', 400)
  })
  it('uses the error message when there is no body', () => {
    expect(plainError(new Error('Connection error. SECRET123'), 'SECRET123').message).toBe('Connection error. [redacted]')
  })
})

describe('readReply', () => {
  const reply = (stop_reason: string, text = '{}') =>
    ({ model: 'fallback-model', stop_reason, content: [{ type: 'thinking', thinking: 'x', signature: '' }, { type: 'text', text, citations: null }] }) as never

  it('returns the text only, and the model that wrote it', () => {
    expect(readReply(reply('end_turn'))).toEqual({ text: '{}', model: 'fallback-model' })
  })
  it('refuses a declined, cut-off or empty reply, in plain words', () => {
    expect(() => readReply(reply('refusal'))).toThrow(/declined to review/)
    expect(() => readReply(reply('max_tokens'))).toThrow(/cut off/)
    expect(() => readReply(reply('end_turn', ' '))).toThrow(/empty reply/)
  })
})

describe('claudeConfig', () => {
  it('reads the model from the environment', () => {
    expect(claudeConfig({ ANTHROPIC_API_KEY: 'k', CLAUDE_MODEL: ' some-model ' })).toEqual({ apiKey: 'k', model: 'some-model' })
  })
  it('refuses to run without a key or model', () => {
    expect(() => claudeConfig({ ANTHROPIC_API_KEY: 'k' })).toThrow(AiReviewError)
    expect(() => claudeConfig({ CLAUDE_MODEL: 'm' })).toThrow(/ANTHROPIC_API_KEY or CLAUDE_MODEL/)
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

describe('responseSchema', () => {
  it('allows only the 28 rubric ids and the scores 0 to 4 or N/A, with nothing extra', () => {
    const s = responseSchema() as any
    const item = s.properties.criteria.items
    expect(item.properties.id.enum).toEqual(ALL_ITEMS.map((i) => i.id))
    expect(item.additionalProperties).toBe(false)
    expect(s.additionalProperties).toBe(false)
    expect(s.required).toEqual(['documents_reviewed', 'missing_documents', 'policy_reference', 'criteria', 'draft_actions'])
  })
  it('has none of the limits Claude does not accept in a schema', () => {
    expect(JSON.stringify(responseSchema())).not.toMatch(/"(minimum|maximum|maxItems|minLength|maxLength|\$schema)":/)
  })
})
