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

export function geminiConfig(env: Record<string, string | undefined> = process.env) {
  const apiKey = env.GEMINI_API_KEY?.trim()
  const model = env.GEMINI_MODEL?.trim()
  if (!apiKey || !model) {
    throw new GeminiReviewError('The AI review is not set up on the server (GEMINI_API_KEY or GEMINI_MODEL is missing).')
  }
  return { apiKey, model }
}

/** The real Gemini call. */
export function geminiCaller(apiKey: string): CallModel {
  const ai = new GoogleGenAI({ apiKey })
  return async ({ model, systemPrompt, userContent }) => {
    const response = await ai.models.generateContent({
      model,
      contents: userContent,
      config: {
        systemInstruction: systemPrompt,
        temperature: 0,
        responseMimeType: 'application/json',
        responseJsonSchema: geminiResponseSchema(),
      },
    })
    const text = response.text
    if (!text) {
      const reason = response.candidates?.[0]?.finishReason ?? response.promptFeedback?.blockReason ?? 'no reason given'
      throw new GeminiReviewError(`The AI returned an empty reply (${reason}).`)
    }
    return text
  }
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

/** Short, readable error text. Never includes the API key (the SDK does not put it in messages). */
function describe(e: unknown): string {
  if (e instanceof Error) {
    const status = (e as { status?: unknown }).status
    const first = e.message.split('\n')[0].slice(0, 300)
    return typeof status === 'number' ? `HTTP ${status}: ${first}` : first
  }
  return 'unknown error'
}

/** Convenience for server code and scripts: reads the env and calls Gemini. */
export async function reviewPlanWithGemini(planText: string, systemPrompt: string): Promise<GenerateReviewResult> {
  const { apiKey, model } = geminiConfig()
  return generateReview({ planText, systemPrompt, model, callModel: geminiCaller(apiKey) })
}
