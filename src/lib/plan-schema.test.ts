import { describe, expect, it } from 'vitest'
import { YEAR_MESSAGE, fieldErrors, newPlanSchema } from './plan-schema'

const valid = {
  pbtName: ' Majlis Dummy ',
  title: 'Dummy plan',
  year: 2018,
  planText: '[p.1]\nIntro\n[p.2]\nMore',
  missingDocuments: ['Lampiran A', 'Lampiran A', 'PTO Banjir'],
}

const errorsFor = (input: unknown) => {
  const r = newPlanSchema.safeParse(input)
  if (r.success) throw new Error('expected a validation error')
  return fieldErrors(r.error)
}

describe('newPlanSchema', () => {
  it('accepts a valid plan, trims names and drops duplicate documents', () => {
    const r = newPlanSchema.parse(valid)
    expect(r.pbtName).toBe('Majlis Dummy')
    expect(r.missingDocuments).toEqual(['Lampiran A', 'PTO Banjir'])
  })

  it.each([Number.NaN, 0, 1979, 2101, 2018.5])('rejects year %s with the year message', (year) => {
    expect(errorsFor({ ...valid, year }).year).toBe(YEAR_MESSAGE)
  })

  it('accepts the year limits 1980 and 2100', () => {
    expect(newPlanSchema.safeParse({ ...valid, year: 1980 }).success).toBe(true)
    expect(newPlanSchema.safeParse({ ...valid, year: 2100 }).success).toBe(true)
  })

  it('needs at least one [p.N] page marker', () => {
    expect(errorsFor({ ...valid, planText: 'No markers here' }).planText).toMatch(/page markers/)
    expect(errorsFor({ ...valid, planText: '   ' }).planText).toBe('Paste the plan text.')
  })

  it('needs a PBT name and title', () => {
    const e = errorsFor({ ...valid, pbtName: '  ', title: '' })
    expect(e.pbtName).toBe('Enter the PBT name.')
    expect(e.title).toBe('Enter the plan title.')
  })
})
