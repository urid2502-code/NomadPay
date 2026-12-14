import { uid } from './ids'
import type { Person } from './types'

export const PERSON_COLORS = ['#FF7AB8', '#5CB8FF', '#FFA94D', '#C77DFF', '#4ADE80', '#FF6B6B', '#3D9BFF']

/** A new travel partner by name, with a colour nobody uses yet. `null` when the name is empty or already taken. */
export function newPerson(name: string, people: Person[]): Person | null {
  const clean = name.trim()
  if (!clean || people.some((p) => p.name.trim().toLowerCase() === clean.toLowerCase())) return null
  const used = new Set(people.map((p) => p.color))
  const color = PERSON_COLORS.find((c) => !used.has(c)) ?? PERSON_COLORS[people.length % PERSON_COLORS.length]
  return { id: uid('p'), name: clean, color }
}
