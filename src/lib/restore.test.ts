import { describe, expect, it } from 'vitest'
import { backupRecords, photosLeftOut, planRestore, type BackupFile } from './restore'
import type { SyncRecord } from './types'

const rec = (kind: SyncRecord['kind'], data: Record<string, unknown>, deleted = false): SyncRecord =>
  ({ id: data.id as string, kind, updatedAt: 1, deleted, data: { updatedAt: 1, ...data } }) as unknown as SyncRecord
const trip = (people: { id: string; name: string }[]) => rec('trip', { id: 'trip', name: 'T', meId: 'me', people, customCategories: [] })
const dest = (id: string, countryCode: string) => rec('destination', { id, name: countryCode, countryCode })
const exp = (id: string, title: string, amount = 10, deleted = false) =>
  rec('expense', { id, title, amount, currency: 'THB', date: '2026-12-01', destinationId: 'd_th' }, deleted)

describe('planRestore', () => {
  const backup = [trip([{ id: 'me', name: 'Uri' }, { id: 'p_noa', name: 'Noa' }]), dest('d_th', 'TH'),
    exp('e1', 'Pad thai'), exp('e2', 'Hostel', 300), exp('e3', 'Taxi', 80), exp('e_old', 'Gone', 5, true)]

  it('brings everything back into an empty account', () => {
    const plan = planRestore(backup, [])
    expect(plan.expenses).toBe(3)
    expect(plan.destinations).toBe(1)
    expect(plan.records.map((r) => r.id).sort()).toEqual(['d_th', 'e1', 'e2', 'e3', 'trip'])
    expect(plan.records.every((r) => !r.deleted && r.updatedAt > 1)).toBe(true)
  })

  it('never re-adds what the account already has', () => {
    const current = [trip([{ id: 'me', name: 'Uri' }]), dest('d_th', 'TH'),
      exp('e1', 'Pad thai'), // same id
      exp('x9', 'hostel ', 300), // same details, other id
      exp('e3', 'Taxi', 80, true)] // deleted by the user: comes back
    const plan = planRestore(backup, current)
    expect(plan.records.filter((r) => r.kind === 'expense').map((r) => r.id)).toEqual(['e3'])
    expect(plan.skipped).toBe(2)
    expect(plan.records.some((r) => r.id === 'd_th')).toBe(false)
    expect(plan.records.find((r) => r.id === 'trip')).toBeUndefined() // Noa is not needed by e3
  })

  it('reads one user out of the backup file and notes missing photos', () => {
    const file: BackupFile = { app: 'NomadPay', createdAt: '', users: [], records: [
      { user_id: 'u1', id: 'e1', kind: 'expense', data: { id: 'e1', receipt: '[photo omitted]' } as never, updated_at: '5', deleted: false },
      { user_id: 'u2', id: 'e2', kind: 'expense', data: { id: 'e2' } as never, updated_at: 5, deleted: false },
    ] }
    const mine = backupRecords(file, 'u1')
    expect(mine).toHaveLength(1)
    expect(mine[0].updatedAt).toBe(5)
    expect('receipt' in mine[0].data).toBe(false)
    expect([...photosLeftOut(file, 'u1')]).toEqual(['e1'])
  })
})
