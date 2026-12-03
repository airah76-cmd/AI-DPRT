import { describe, expect, it } from 'vitest'
import { planChanges, type PlanFields } from './plan-changes'
import { planChangesSchema } from './plan-schema'

const before: PlanFields = {
  pbtName: 'Majlis Dummy',
  title: 'Dummy plan',
  year: 2018,
  planText: '[p.1]\r\nIntro\r\n[p.2]\r\nMore\r\n',
  missingDocuments: ['Lampiran A'],
}

describe('planChanges', () => {
  it('finds one changed field and logs old and new values under the column name', () => {
    expect(planChanges(before, { ...before, year: 2019 })).toEqual({
      set: { year: 2019 },
      log: [{ field: 'year', oldValue: '2018', newValue: '2019' }],
    })
  })

  it('logs every changed field, with the full plan text and the document list', () => {
    const { set, log } = planChanges(before, { title: 'New', planText: '[p.1]\nOther', missingDocuments: ['Lampiran A', 'PTO'] })
    expect(Object.keys(set).sort()).toEqual(['missingDocuments', 'planText', 'title'])
    expect(log).toContainEqual({ field: 'plan_text', oldValue: before.planText, newValue: '[p.1]\nOther' })
    expect(log).toContainEqual({ field: 'missing_documents', oldValue: '["Lampiran A"]', newValue: '["Lampiran A","PTO"]' })
    expect(log).toHaveLength(3)
  })

  it('does not count line endings or outer spaces as a change', () => {
    expect(planChanges(before, { planText: '[p.1]\nIntro\n[p.2]\nMore' }).log).toEqual([])
  })

  it('ignores fields that were not sent', () => {
    expect(planChanges(before, {})).toEqual({ set: {}, log: [] })
  })

  it('logs an emptied document list', () => {
    expect(planChanges(before, { missingDocuments: [] }).log).toEqual([{ field: 'missing_documents', oldValue: '["Lampiran A"]', newValue: '[]' }])
  })
})

describe('planChangesSchema', () => {
  it('checks sent fields with the New plan rules and drops unknown fields', () => {
    expect(planChangesSchema.parse({ title: ' T ', id: 'x' })).toEqual({ title: 'T' })
    expect(planChangesSchema.safeParse({ year: 1979 }).success).toBe(false)
    expect(planChangesSchema.safeParse({ planText: 'no markers' }).success).toBe(false)
  })
})
