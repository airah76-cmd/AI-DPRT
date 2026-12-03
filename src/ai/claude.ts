// Tickets 06, 07 and 13: sends one plan to Claude and returns a checked draft
// review, or throws an error the officer can read (ARCHITECTURE.md section 7).
// - Model from CLAUDE_MODEL, never hard-coded. Claude Opus 5.5 takes no temperature.
// - JSON reply shaped by the response schema, then checked by parse-review.ts.
// - If the reply fails the checks, ask once more; if it fails again, throw.
// No database writes here: review-store.ts saves the result.
import '@tanstack/react-start/server-only'
import Anthropic from '@anthropic-ai/sdk'
import { responseSchema } from '../prompts/review-schema'
import { buildUserContent } from './build-prompt'
import { parseReview, type ParsedReview } from './parse-review'

export class AiReviewError extends Error {
  constructor(message: string, readonly rawReplies: string[] = []) {
    super(message)
    this.name = 'AiReviewError'
  }
}

export type ModelRequest = { model: string; systemPrompt: string; userContent: string }

/** `model` is the model that really wrote the reply, which can be a fallback. */
export type ModelReply = { text: string; model: string }

/** Sends one request and returns the reply. Swapped for a fake in tests. */
export type CallModel = (req: ModelRequest) => Promise<ModelReply>

export type GenerateReviewResult = {
  review: ParsedReview
  model: string
  /** The reply that passed the checks, kept for reviews.raw_ai_response. */
  rawReply: string
  attempts: number
}

const MAX_ATTEMPTS = 2

/** Limit for the whole review, both tries together. Must fit in the Vercel maxDuration (vite.config.ts). */
export const REVIEW_TIMEOUT_MS = 270_000

/** Room for thinking and the JSON reply. Below the SDK's limit for a request that is not streamed. */
const MAX_TOKENS = 20_000

export function claudeConfig(env: Record<string, string | undefined> = process.env) {
  const apiKey = env.ANTHROPIC_API_KEY?.trim()
  const model = env.CLAUDE_MODEL?.trim()
  if (!apiKey || !model) {
    throw new AiReviewError('The AI review is not set up on the server (ANTHROPIC_API_KEY or CLAUDE_MODEL is missing).')
  }
  return { apiKey, model }
}

/** The parts of Claude's reply that are read. */
export type ClaudeReply = Pick<Anthropic.Beta.BetaMessage, 'content' | 'model' | 'stop_reason'>

/** The reply text, or an error the officer can read when Claude declined or did not finish. */
export function readReply(reply: ClaudeReply): ModelReply {
  if (reply.stop_reason === 'refusal') {
    throw new AiReviewError('The AI declined to review this plan. Please score the plan manually.')
  }
  if (reply.stop_reason === 'max_tokens') {
    throw new AiReviewError('The AI reply was too long and was cut off. Please try again, or score the plan manually.')
  }
  const text = reply.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')
  if (!text.trim()) throw new AiReviewError(`The AI returned an empty reply (${reply.stop_reason ?? 'no reason given'}).`)
  return { text, model: reply.model }
}

/** The real Claude call. Make one caller per review: the time limit starts here and covers every try. */
export function claudeCaller(apiKey: string, timeoutMs = REVIEW_TIMEOUT_MS): CallModel {
  const client = new Anthropic({ apiKey, maxRetries: 1 })
  const signal = AbortSignal.timeout(timeoutMs)
  return async ({ model, systemPrompt, userContent }) => {
    let reply
    try {
      // Not streamed: if Claude stops midway and a fallback model takes over, a
      // stream would carry both models' text. Here only the last model's reply comes back.
      reply = await client.beta.messages.create(
        {
          model,
          max_tokens: MAX_TOKENS,
          system: systemPrompt,
          messages: [{ role: 'user', content: userContent }],
          output_config: { effort: 'medium', format: { type: 'json_schema', schema: responseSchema() } },
          // If Claude's safety checks decline a plan, the model Anthropic recommends is tried.
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
        },
        { signal, timeout: timeoutMs },
      )
    } catch (e) {
      if (signal.aborted) {
        throw new AiReviewError('The AI took too long to reply. Please try again, or score the plan manually.')
      }
      throw plainError(e, apiKey)
    }
    return readReply(reply)
  }
}

/**
 * An SDK error as a plain one: Anthropic's own sentence instead of the whole JSON
 * body, without the API key in case it ever appears there. Keeps the HTTP status.
 */
export function plainError(e: unknown, secret: string): Error {
  const body = (e as { error?: { error?: { message?: unknown } } } | null)?.error?.error?.message
  const text = typeof body === 'string' && body ? body : e instanceof Error ? e.message : 'unknown error'
  const clean = new Error(secret ? text.replaceAll(secret, '[redacted]') : text)
  const status = (e as { status?: unknown } | null)?.status
  if (typeof status === 'number') Object.assign(clean, { status })
  return clean
}

function retryContent(userContent: string, error: string): string {
  return [
    userContent,
    '',
    `Your previous reply was rejected: ${error}`,
    'Reply again with the complete JSON object, following the response schema and the OUTPUT FORMAT rules exactly.',
  ].join('\n')
}

/**
 * Asks the model for a review of `planText`. Retries once if the reply fails
 * the checks in parse-review.ts. Errors from the API itself are not retried.
 */
export async function generateReview(opts: {
  planText: string
  systemPrompt: string
  model: string
  callModel: CallModel
}): Promise<GenerateReviewResult> {
  const { planText, systemPrompt, model, callModel } = opts
  const userContent = buildUserContent(planText)
  const replies: string[] = []
  let lastError = ''

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let reply: ModelReply
    try {
      reply = await callModel({
        model,
        systemPrompt,
        userContent: attempt === 1 ? userContent : retryContent(userContent, lastError),
      })
    } catch (e) {
      if (e instanceof AiReviewError) throw new AiReviewError(e.message, replies)
      if (isKeyRefused(e)) {
        throw new AiReviewError('The AI service refused the API key. Ask the person who set up the app to check it, or score the plan manually.', replies)
      }
      throw new AiReviewError(`The AI service could not be reached or refused the request: ${describe(e)}`, replies)
    }
    replies.push(reply.text)
    const parsed = parseReview(reply.text)
    if (parsed.ok) return { review: parsed.review, model: reply.model, rawReply: reply.text, attempts: attempt }
    lastError = parsed.error
  }

  throw new AiReviewError(
    `The AI reply could not be used after ${MAX_ATTEMPTS} tries. Last problem: ${lastError} Please try again, or score the plan manually.`,
    replies,
  )
}

/** 401 and 403: the key is wrong or not allowed. */
function isKeyRefused(e: unknown): boolean {
  const status = (e as { status?: unknown } | null)?.status
  return status === 401 || status === 403
}

/** Short, readable error text. claudeCaller has already removed the API key (plainError). */
function describe(e: unknown): string {
  if (e instanceof Error) {
    const status = (e as { status?: unknown }).status
    const first = e.message.split('\n')[0].slice(0, 300)
    return typeof status === 'number' ? `HTTP ${status}: ${first}` : first
  }
  return 'unknown error'
}

/** Convenience for server code and scripts: reads the env and calls Claude. */
export async function reviewPlanWithClaude(planText: string, systemPrompt: string): Promise<GenerateReviewResult> {
  const { apiKey, model } = claudeConfig()
  return generateReview({ planText, systemPrompt, model, callModel: claudeCaller(apiKey) })
}
