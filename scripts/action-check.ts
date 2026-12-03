// Ticket 09 check: runs the action register and CSV functions against the database
// (the Neon dev branch in .env). Run with `npm run db:check-actions`. Everything
// happens inside one transaction that is rolled back, so nothing survives.
import { and, eq } from 'drizzle-orm'
import { withDb, type Db } from '../src/db/client.ts'
import { actions, auditLog, plans } from '../src/db/schema.ts'
import { addActionIn, discardActionIn, listActionsIn, updateActionIn, type SaveActionResult } from '../src/server/action-store.ts'
import { exportCsvIn } from '../src/server/export-store.ts'
import { createManualReviewIn, editScoreIn } from '../src/server/review-store.ts'
import { ALL_ITEMS } from '../src/rubric.ts'

class Rollback extends Error {}

function check(ok: boolean, what: string) {
  if (!ok) throw new Error(what)
  console.log(`  ok  ${what}`)
}

function saved(r: SaveActionResult) {
  if (!r.ok) throw new Error(`${r.message} ${JSON.stringify(r.errors)}`)
  return r.register
}

async function main() {
  await withDb(async (outer) => {
    try {
      await outer.transaction(async (tx) => {
        const db = tx as unknown as Db
        const [plan] = await tx
          .insert(plans)
          .values({ pbtName: 'ACTION CHECK', title: 'action-check', year: 2026, planText: '' })
          .returning({ id: plans.id })
        const created = await createManualReviewIn(db, plan.id)
        if (!created.ok) throw new Error(created.error)
        const id = created.reviewId
        const score = async (criterionId: string, value: number | null) => {
          const r = await editScoreIn(db, { reviewId: id, criterionId, score: value, note: 'nota – ujian' })
          if (!r.ok) throw new Error(r.error)
        }
        const list = async () => (await listActionsIn(db, id))!
        const row = async (actionId: string) => (await tx.select().from(actions).where(eq(actions.id, actionId)))[0]
        const audits = (entityId: string, field: string) => tx.select().from(auditLog).where(and(eq(auditLog.entityId, entityId), eq(auditLog.field, field)))

        const unknown = '00000000-0000-4000-8000-000000000000'
        check((await listActionsIn(db, unknown)) === null && (await exportCsvIn(db, unknown, 'actions')) === null, 'an unknown review gives nothing')
        check(!(await discardActionIn(db, unknown)).ok && !(await updateActionIn(db, unknown, { owner: 'x' })).ok, 'an unknown action is refused')

        // Two drafts as ticket 07 saves them: the second must be listed first.
        const draft = { reviewId: id, owner: 'to be confirmed by PBT', indicator: 'Peta siap' }
        const [second, first] = await tx
          .insert(actions)
          .values([
            { ...draft, criteriaAddressed: ['3.4'], description: 'Senarai peralatan', sortOrder: 1 },
            { ...draft, criteriaAddressed: ['1.2'], description: 'Peta kawasan banjir', sortOrder: 0 },
          ])
          .returning({ id: actions.id })
        check((await list()).actions.map((a) => a.id).join() === [first.id, second.id].join(), 'drafts are in sort order')
        check((await list()).uncovered.length === 0, 'nothing is uncovered while nothing is verified')

        check(!(await updateActionIn(db, first.id, { confirmed: true })).ok, 'confirming without owner and deadline is refused')
        check((await row(first.id)).confirmed === false && (await audits(first.id, 'confirmed')).length === 0, '… and changes and logs nothing')
        saved(await updateActionIn(db, first.id, { owner: 'Unit Bencana', deadline: '2027-08-31', confirmed: true }))
        check((await list()).actions[0].confirmed, 'a confirmed action is saved')
        for (const f of ['owner', 'deadline', 'confirmed']) check((await audits(first.id, f)).length === 1, `${f} is logged`)
        check((await audits(first.id, 'description')).length === 0, 'an unchanged field is not logged')
        saved(await updateActionIn(db, first.id, { owner: 'Unit Bencana', confirmed: true }))
        check((await audits(first.id, 'owner')).length === 1, 'saving the same value again logs nothing')
        check(!(await updateActionIn(db, first.id, { deadline: null })).ok, 'a confirmed action cannot lose its deadline')
        check(!(await updateActionIn(db, first.id, { deadline: '2027-02-30' })).ok, 'a date that does not exist is refused')

        for (const item of ALL_ITEMS) await score(item.id, 3)
        check((await list()).actions.every((a) => a.raisedItems.length === 1), 'items raised to 3 flag their actions')
        await score('1.2', 1)
        await score('3.4', null)
        await score('5.1', 1)
        await score('2.2', 0)
        const after = await list()
        check(after.actions.every((a) => a.raisedItems.length === 0), 'a low score or N/A does not')
        check(after.actions[0].criticalGaps[0]?.code === 'CG1', 'the action shows its critical gap')
        check(after.uncovered.join() === '2.2,5.1', 'lowered items with no action are uncovered')

        const input = { description: 'Lantik unit', owner: 'Unit', deadline: '2027-01-31', resources: '', indicator: 'Siap', status: 'Not started' }
        check(!(await addActionIn(db, id, { ...input, criteriaAddressed: ['1.1'] })).ok, 'an action for an item scored 3 is refused')
        check(!(await addActionIn(db, id, { ...input, owner: ' ', criteriaAddressed: ['2.2'] })).ok, 'an action without an owner is refused')
        const added = saved(await addActionIn(db, id, { ...input, criteriaAddressed: ['2.2'] }))
        check(added.actions[0].criteriaAddressed.join() === '2.2' && added.uncovered.join() === '5.1', 'an added critical-gap action comes first and covers its item')
        check((await audits(added.actions[0].id, 'created')).length === 1, 'adding is logged')

        saved(await discardActionIn(db, second.id))
        check((await row(second.id)).discarded, 'a discarded action is still in the database, marked discarded')
        check((await list()).actions.every((a) => a.id !== second.id), '… and not in the register')
        saved(await discardActionIn(db, second.id))
        check((await audits(second.id, 'discarded')).length === 1, 'discarding twice logs once')
        check(!(await updateActionIn(db, second.id, { owner: 'x' })).ok, 'a discarded action cannot be changed')

        while ((await list()).actions.length < 10) saved(await addActionIn(db, id, { ...input, criteriaAddressed: ['5.1'] }))
        check(!(await addActionIn(db, id, { ...input, criteriaAddressed: ['5.1'] })).ok, 'an 11th action is refused')
        saved(await discardActionIn(db, first.id))
        check((await addActionIn(db, id, { ...input, criteriaAddressed: ['5.1'] })).ok, 'after a discard there is room for one')

        const actionsFile = (await exportCsvIn(db, id, 'actions'))!
        check(actionsFile.content.startsWith('﻿Draft for officer verification.'), 'the CSV starts with the BOM and the disclaimer')
        check(!actionsFile.content.includes('Senarai peralatan') && actionsFile.content.includes('Lantik unit'), 'actions.csv leaves out discarded actions')
        const reviewFile = (await exportCsvIn(db, id, 'review'))!
        check(ALL_ITEMS.every((i) => reviewFile.content.includes(`\r\n${i.id},`)) && reviewFile.content.includes('nota – ujian'), 'review.csv has all 28 items and the notes')
        throw new Rollback()
      })
    } catch (error) {
      if (!(error instanceof Rollback)) throw error
    }
    const left = await outer.select({ id: plans.id }).from(plans).where(eq(plans.title, 'action-check'))
    check(left.length === 0, 'rolled back: nothing left in the database')
    console.log('PASS')
  })
}

main().catch((error: unknown) => {
  console.error('FAIL:', error instanceof Error ? error.message : error)
  process.exitCode = 1
})
