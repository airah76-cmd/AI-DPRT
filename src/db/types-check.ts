// Compile-time check (ticket 01): the DB schema lines up with the screen types
// in src/data/types.ts. Nothing here runs; `npm run typecheck` fails if a
// screen field has no column or an enum's values differ.
//
// Known, intended differences that the server functions map (tickets 04–05):
// - createdAt / changedAt: Date in the DB, ISO string on screen.
// - Review.promptVersion / modelName: null in the DB for a manual review.
// - CriterionScore.finalScore: the screen uses `undefined` for "not decided";
//   the DB uses final_score = null + final_is_na to tell "not decided" from N/A.
// - Action.deadline: null in the DB when not set; '' on screen.
// The DB also has columns the screens don't use yet (kind, ai_flags, final_is_na,
// discarded, overall_score, rating, documents_reviewed, raw_ai_response …).
import type * as Ui from '../data/types'
import type { ActionRow, AuditLogRow, CriterionScoreRow, PlanRow, ReviewRow } from './schema'

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
type NoMissing<Screen, Row> = [Exclude<keyof Screen, keyof Row>] extends [never] ? true : false
type Assert<T extends true> = T

// Enum values match exactly.
export type EnumChecks = [
  Assert<Same<Ui.ScoreStatus, CriterionScoreRow['status']>>,
  Assert<Same<Ui.QuoteCheck, CriterionScoreRow['quoteCheck']>>,
  Assert<Same<Ui.ActionStatus, ActionRow['status']>>,
  Assert<Same<Ui.AuditEntry['entity'], AuditLogRow['entity']>>,
]

// Every field a screen uses has a column.
export type ColumnChecks = [
  Assert<NoMissing<Ui.Plan, PlanRow>>,
  Assert<NoMissing<Ui.Review, ReviewRow>>,
  Assert<NoMissing<Ui.CriterionScore, CriterionScoreRow>>,
  Assert<NoMissing<Ui.Action, ActionRow>>,
  Assert<NoMissing<Ui.AuditEntry, AuditLogRow>>,
]

// Fields with the same meaning have the same type (apart from the differences above).
type SameFields<Screen, Row, Skip extends keyof Screen> = {
  [K in Exclude<keyof Screen, Skip>]: K extends keyof Row ? Same<Screen[K], Row[K]> : false
}[Exclude<keyof Screen, Skip>] extends true
  ? true
  : false

export type FieldTypeChecks = [
  Assert<SameFields<Ui.Plan, PlanRow, 'createdAt'>>,
  Assert<SameFields<Ui.Review, ReviewRow, 'createdAt' | 'promptVersion' | 'modelName'>>,
  Assert<SameFields<Ui.CriterionScore, CriterionScoreRow, 'finalScore'>>,
  Assert<SameFields<Ui.Action, ActionRow, 'deadline'>>,
  Assert<SameFields<Ui.AuditEntry, AuditLogRow, 'changedAt'>>,
]
