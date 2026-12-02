// Ticket 06: the review-v1 system prompt, as the app uses it. The template is
// bundled at build time (`?raw`), so the server needs no file access on Vercel.
import '@tanstack/react-start/server-only'
import template from '../prompts/review-v1.md?raw'
import { buildSystemPrompt } from './build-prompt'

export { PROMPT_VERSION } from '../prompts/review-schema'

export const REVIEW_V1_SYSTEM_PROMPT = buildSystemPrompt(template)
