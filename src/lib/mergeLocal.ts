import type { Destination, Expense, Settlement, SyncRecord, Trip } from './types'

/**
 * Merge what someone made on this phone before signing in into an account that already has a trip in the
 * cloud. Nothing in the cloud is overwritten: local expenses, settlements and destinations are added,
 * a local destination with the same country (or name) as a cloud one is folded into it, and local people
 * are matched to cloud people by name (the local "me" becomes the cloud "me").
 * Returns the records to commit and how many expenses were added.
 */
export function mergeLocalIntoCloud(
  local: SyncRecord[],
  cloud: SyncRecord[],
  isSeed: (id: string) => boolean = () => false,
): { records: SyncRecord[]; added: number } {
  const live = (rs: SyncRecord[]) => rs.filter((r) => !r.deleted)
  const cloudTrip = live(cloud).find((r) => r.kind === 'trip')?.data as Trip | undefined
  const localTrip = live(local).find((r) => r.kind === 'trip')?.data as Trip | undefined
  if (!cloudTrip) return { records: [], added: 0 }
  const cloudIds = new Set(cloud.map((r) => r.id))
  const now = Date.now()

  // People: local "me" → cloud "me"; others matched by name, or appended to the cloud trip.
  const personMap = new Map<string, string>()
  const people = [...cloudTrip.people]
  if (localTrip) {
    personMap.set(localTrip.meId, cloudTrip.meId)
    for (const p of localTrip.people) {
      if (p.id === localTrip.meId) continue
      const same = people.find((c) => c.id === p.id || c.name.trim().toLowerCase() === p.name.trim().toLowerCase())
      if (same) personMap.set(p.id, same.id)
    }
  }
  const localPeople = new Map((localTrip?.people ?? []).map((p) => [p.id, p]))
  const pid = (id: string) => {
    const known = personMap.get(id)
    if (known) return known
    const p = localPeople.get(id)
    if (p) people.push(p)
    personMap.set(id, id)
    return id
  }

  // Destinations: fold into a cloud destination of the same country or name.
  const cloudDests = live(cloud).filter((r) => r.kind === 'destination').map((r) => r.data as Destination)
  const destMap = new Map<string, string>()
  const out: SyncRecord[] = []
  for (const r of live(local)) {
    if (r.kind !== 'destination' || cloudIds.has(r.id)) continue
    const d = r.data as Destination
    const same = cloudDests.find(
      (c) => (d.countryCode && c.countryCode === d.countryCode) || c.name.trim().toLowerCase() === d.name.trim().toLowerCase(),
    )
    if (same) destMap.set(d.id, same.id)
    else if (isSeed(d.id)) destMap.set(d.id, '')
    else out.push({ ...r, updatedAt: now, data: { ...d, updatedAt: now } })
  }

  let added = 0
  for (const r of live(local)) {
    if (cloudIds.has(r.id) || isSeed(r.id)) continue
    if (r.kind === 'expense') {
      const e = r.data as Expense
      const split = e.split && {
        ...e.split,
        paidBy: pid(e.split.paidBy),
        shares: Object.fromEntries(Object.entries(e.split.shares).map(([k, v]) => [pid(k), v])),
      }
      const destinationId = e.destinationId ? (destMap.get(e.destinationId) ?? e.destinationId) || null : null
      out.push({ ...r, updatedAt: now, data: { ...e, destinationId, ...(split ? { split } : {}), updatedAt: now } })
      added++
    } else if (r.kind === 'settlement') {
      const s = r.data as Settlement
      out.push({ ...r, updatedAt: now, data: { ...s, from: pid(s.from), to: pid(s.to), updatedAt: now } })
    }
  }

  // Custom categories used by local expenses must exist in the cloud trip too.
  const cats = [...(cloudTrip.customCategories ?? [])]
  for (const c of localTrip?.customCategories ?? []) if (!cats.some((x) => x.id === c.id)) cats.push(c)

  if (people.length !== cloudTrip.people.length || cats.length !== (cloudTrip.customCategories ?? []).length) {
    const trip: Trip = { ...cloudTrip, people, customCategories: cats, updatedAt: now }
    out.push({ id: 'trip', kind: 'trip', updatedAt: now, data: trip })
  }
  return { records: added || out.length ? out : [], added }
}
