import { describe, expect, it } from 'vitest'
import {
  actionChangesSchema,
  actionDiff,
  checkAction,
  isPlaceholderOwner,
  newActionSchema,
  requiredErrors,
  sortOrderFor,
  uncoveredItems,
  updateActionInput,
  type ActionState,
} from './action-rules'

const draft: ActionState = {
  description: 'Peta kawasan banjir\r\nKemas kini',
  owner: 'to be confirmed by PBT',
  deadline: null,
  resources: '',
  indicator: 'Peta siap',
  status: 'Not started',
  confirmed: false,
}

describe('requiredErrors', () => {
  it('needs an action, a real owner, a deadline and an indicator', () => {
    expect(Object.keys(requiredErrors({ description: ' ', owner: '', deadline: null, indicator: ' ' }))).toEqual(['description', 'owner', 'deadline', 'indicator'])
    expect(requiredErrors({ description: 'a', owner: 'Unit', deadline: '2027-01-31', indicator: 'i' })).toEqual({})
  })
  it('does not take the AI placeholder as an owner', () => {
    expect(isPlaceholderOwner('To be confirmed by PBT')).toBe(true)
    expect(requiredErrors({ ...draft, deadline: '2027-01-31' })).toHaveProperty('owner')
  })
})

describe('schemas', () => {
  it('refuses a date that does not exist', () => {
    expect(actionChangesSchema.safeParse({ deadline: '2027-02-30' }).success).toBe(false)
    expect(actionChangesSchema.safeParse({ deadline: '2028-02-29' }).success).toBe(true)
  })
  it('never un-confirms, and drops fields the officer may not change', () => {
    const id = '00000000-0000-4000-8000-000000000000'
    expect(updateActionInput.safeParse({ id, changes: { confirmed: false } }).success).toBe(false)
    expect(actionChangesSchema.parse({ discarded: true, sortOrder: 9, owner: ' Unit ' })).toEqual({ owner: 'Unit' })
  })
  it('keeps each addressed item once, in rubric order, and refuses unknown ones', () => {
    const input = { ...draft, criteriaAddressed: ['4.1', '1.2', '4.1'] }
    expect(newActionSchema.parse(input).criteriaAddressed).toEqual(['1.2', '4.1'])
    expect(newActionSchema.safeParse({ ...input, criteriaAddressed: ['9.9'] }).success).toBe(false)
    expect(newActionSchema.safeParse({ ...input, criteriaAddressed: [] }).success).toBe(false)
  })
})

describe('actionDiff', () => {
  it('gives one entry per changed field and ignores line endings', () => {
    expect(actionDiff(draft, { description: 'Peta kawasan banjir\nKemas kini', owner: 'Unit', deadline: '2027-01-31', confirmed: true })).toEqual({
      set: { owner: 'Unit', deadline: '2027-01-31', confirmed: true },
      log: [
        { field: 'owner', oldValue: 'to be confirmed by PBT', newValue: 'Unit' },
        { field: 'deadline', oldValue: null, newValue: '2027-01-31' },
        { field: 'confirmed', oldValue: 'false', newValue: 'true' },
      ],
    })
  })
  it('logs a cleared deadline', () => {
    expect(actionDiff({ ...draft, deadline: '2027-01-31' }, { deadline: null }).log).toEqual([{ field: 'deadline', oldValue: '2027-01-31', newValue: null }])
  })
})

describe('checkAction', () => {
  it('flags an action when any addressed item is now 3 or more', () => {
    expect(checkAction(['3.4', '5.1'], { '3.4': 3, '5.1': 1 }).raisedItems).toEqual(['3.4'])
    expect(checkAction(['3.4', '5.1'], { '3.4': 2, '5.1': null }).raisedItems).toEqual([])
  })
  it('shows critical gaps from final scores; an unverified critical item is not known yet', () => {
    expect(checkAction(['4.2', '4.1', '3.6', '3.2'], { '4.1': 1, '3.6': 2, '3.2': null }).criticalGaps).toEqual([
      { code: 'CG6', pending: false },
      { code: 'CG7', pending: true },
    ])
  })
})

describe('uncoveredItems', () => {
  it('lists verified items scored 0–2 that no action addresses', () => {
    const finals = { '1.1': 0, '1.2': 1, '1.3': 2, '1.4': 3, '1.5': null }
    expect(uncoveredItems([{ criteriaAddressed: ['1.2'] }], finals)).toEqual(['1.1', '1.3'])
  })
  it('says nothing about items not verified yet', () => {
    expect(uncoveredItems([], {})).toEqual([])
  })
})

describe('sortOrderFor', () => {
  it('puts an action for a critical gap first, any other last', () => {
    expect(sortOrderFor(['1.2'], { '1.2': 1 }, [0, 1, 2])).toBe(-1)
    expect(sortOrderFor(['1.2'], { '1.2': 2 }, [0, 1, 2])).toBe(3)
    expect(sortOrderFor(['1.1'], { '1.1': 0 }, [])).toBe(0)
  })
})
