import { describe, expect, it } from 'vitest'
import { mergeLocalIntoCloud } from './mergeLocal'
import type { SyncRecord } from './types'

const rec = (kind: SyncRecord['kind'], data: Record<string, unknown>): SyncRecord =>
  ({ id: data.id as string, kind, updatedAt: 1, data: { updatedAt: 1, ...data } }) as unknown as SyncRecord

const trip = (meId: string, people: { id: string; name: string }[]) =>
  rec('trip', { id: 'trip', name: 'T', meId, people, customCategories: [] })
const dest = (id: string, countryCode: string) => rec('destination', { id, name: countryCode, countryCode })
const exp = (id: string, destinationId: string | null, split?: object) =>
  rec('expense', { id, title: id, amount: 10, currency: 'THB', destinationId, ...(split ? { split } : {}) })

describe('mergeLocalIntoCloud', () => {
  it('adds local expenses without overwriting the cloud', () => {
    const cloud = [trip('me_c', [{ id: 'me_c', name: 'Uri' }]), dest('d_c', 'TH'), exp('e_cloud', 'd_c')]
    const local = [trip('me_l', [{ id: 'me_l', name: 'You' }, { id: 'p_noa', name: 'Noa' }]), dest('d_l', 'TH'), dest('d_vn', 'VN'),
      exp('e_cloud', 'd_l'), exp('e1', 'd_l', { paidBy: 'me_l', mode: 'equal', shares: { me_l: 1, p_noa: 1 } }), exp('e2', 'd_vn')]
    const { records, added } = mergeLocalIntoCloud(local, cloud)
    expect(added).toBe(2)
    const ids = records.map((r) => r.id)
    expect(ids).not.toContain('e_cloud') // already in the cloud: untouched
    expect(ids).not.toContain('d_l') // same country as a cloud destination: folded into it
    expect(ids).toContain('d_vn')
    const e1 = records.find((r) => r.id === 'e1')!.data as { destinationId: string; split: { paidBy: string; shares: Record<string, number> } }
    expect(e1.destinationId).toBe('d_c')
    expect(e1.split.paidBy).toBe('me_c')
    expect(Object.keys(e1.split.shares).sort()).toEqual(['me_c', 'p_noa'])
    const t = records.find((r) => r.id === 'trip')!.data as { people: { id: string }[]; meId: string }
    expect(t.meId).toBe('me_c')
    expect(t.people.map((p) => p.id)).toEqual(['me_c', 'p_noa'])
  })

  it('skips demo records and leaves the trip alone when nothing new is needed', () => {
    const cloud = [trip('me_c', [{ id: 'me_c', name: 'Uri' }])]
    const local = [trip('me_l', [{ id: 'me_l', name: 'You' }]), dest('seed_d', 'TH'), exp('seed_e', 'seed_d'), exp('mine', 'seed_d')]
    const { records, added } = mergeLocalIntoCloud(local, cloud, (id) => id.startsWith('seed_'))
    expect(added).toBe(1)
    expect(records.map((r) => r.id)).toEqual(['mine'])
    expect((records[0].data as { destinationId: string | null }).destinationId).toBeNull()
  })
})
