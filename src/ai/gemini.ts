// Ticket 06: sends one plan to Gemini and returns a checked draft review, or
// throws an error the officer can read (ARCHITECTURE.md section 7).
// - Model from GEMINI_MODEL, never hard-coded. Temperature 0.
// - JSON reply shaped by the response schema, then checked by parse-review.ts.
// - If the reply fails the checks, ask once more; if it fails again, throw.
// No database writes here: ticket 07 saves the result.
import '@tanstack/react-start/server-only'
import { GoogleGenAI } from '@google/genai'
import { geminiResponseSchema } from '../prompts/review-schema'
import { buildUserContent } from './build-prompt'
import { parseReview, type ParsedReview } from './parse-review'

export class GeminiReviewError extends Error {
  constructor(message: string, readonly rawReplies: string[] = []) {
    super(message)
    this.name = 'GeminiReviewError'
  }
}

export type ModelRequest = { model: string; systemPrompt: string; userContent: string }

/** Sends one request and returns the reply text. Swapped for a fake in tests. */
export type CallModel = (req: ModelRequest) => Promise<string>

export type GenerateReviewResult = {
  review: ParsedReview
  model: string
  /** The reply that passed the checks, kept for reviews.raw_ai_response. */
  rawReply: string
  attempts: number
}

const MAX_ATTEMPTS = 2

/** Limit for one call. Two calls must fit in the Vercel maxDuration (vite.config.ts). */
export const CALL_TIMEOUT_MS = 130_000

export function geminiConfig(env: Record<string, string | undefined> = process.env) {
  const apiKey = env.GEMINI_API_KEY?.trim()
  const model = env.GEMINI_MODEL?.trim()
  if (!apiKey || !model) {
    throw new GeminiReviewError('The AI review is not set up on the server (GEMINI_API_KEY or GEMINI_MODEL is missing).')
  }
  return { apiKey, model }
}

/** The real Gemini call. */
export function geminiCaller(apiKey: string, timeoutMs = CALL_TIMEOUT_MS): CallModel {
  const ai = new GoogleGenAI({ apiKey })
  return async ({ model, systemPrompt, userContent }) => {
    let response
    const signal = AbortSignal.timeout(timeoutMs)
    try {
      response = await ai.models.generateContent({
        model,
        contents: userContent,
        config: {
          systemInstruction: systemPrompt,
          abortSignal: signal,
          temperature: 0,
          responseMimeType: 'application/json',
          responseJsonSchema: geminiResponseSchema(),
        },
      })
    } catch (e) {
      if (signal.aborted) {
        throw new GeminiReviewError('The AI took too long to reply. Please try again, or score the plan manually.')
      }
      throw redactError(e, apiKey)
    }
    const text = response.text
    if (!text) {
      const reason = response.candidates?.[0]?.finishReason ?? response.promptFeedback?.blockReason ?? 'no reason given'
      throw new GeminiReviewError(`The AI returned an empty reply (${reason}).`)
    }
    return text
  }
}

/**
 * Removes the API key from an SDK error's message, in case it ever appears
 * there, before the message can reach the officer or a log. Keeps the HTTP status.
 */
export function redactError(e: unknown, secret: string): unknown {
  if (!(e instanceof Error) || !secret || !e.message.includes(secret)) return e
  const clean = new Error(e.message.replaceAll(secret, '[redacted]'))
  const status = (e as { status?: unknown }).status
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
    let reply: string
    try {
      reply = await callModel({
        model,
        systemPrompt,
        userContent: attempt === 1 ? userContent : retryContent(userContent, lastError),
      })
    } catch (e) {
      if (e instanceof GeminiReviewError) throw new GeminiReviewError(e.message, replies)
      if (isKeyRefused(e)) {
        throw new GeminiReviewError('The AI service refused the API key. Ask the person who set up the app to check it, or score the plan manually.', replies)
      }
      throw new GeminiReviewError(`The AI service could not be reached or refused the request: ${describe(e)}`, replies)
    }
    replies.push(reply)
    const parsed = parseReview(reply)
    if (parsed.ok) return { review: parsed.review, model, rawReply: reply, attempts: attempt }
    lastError = parsed.error
  }

  throw new GeminiReviewError(
    `The AI reply could not be used after ${MAX_ATTEMPTS} tries. Last problem: ${lastError} Please try again, or score the plan manually.`,
    replies,
  )
}

/** Google answers a bad key with HTTP 400 and API_KEY_INVALID; 401 and 403 mean the key is not allowed. */
function isKeyRefused(e: unknown): boolean {
  if (!(e instanceof Error)) return false
  const status = (e as { status?: unknown }).status
  return status === 401 || status === 403 || (status === 400 && e.message.includes('API_KEY_INVALID'))
}

/** The SDK puts Google's whole JSON error in the message; only its own sentence is worth showing. */
function plainMessage(message: string): string {
  try {
    const inner: unknown = JSON.parse(message)?.error?.message
    if (typeof inner === 'string' && inner) return inner
  } catch {
    // Not JSON: use the message as it is.
  }
  return message
}

/** Short, readable error text. geminiCaller has already removed the API key (redactError). */
function describe(e: unknown): string {
  if (e instanceof Error) {
    const status = (e as { status?: unknown }).status
    const first = plainMessage(e.message).split('\n')[0].slice(0, 300)
    return typeof status === 'number' ? `HTTP ${status}: ${first}` : first
  }
  return 'unknown error'
}

/** Convenience for server code and scripts: reads the env and calls Gemini. */
export async function reviewPlanWithGemini(planText: string, systemPrompt: string): Promise<GenerateReviewResult> {
  const { apiKey, model } = geminiConfig()
  return generateReview({ planText, systemPrompt, model, callModel: geminiCaller(apiKey) })
}
