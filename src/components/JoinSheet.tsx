'use client'

import { Check, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAppState, useT } from '@/lib/client/store'
import { API_BASE } from '@/lib/config'
import { useRouter } from 'next/navigation'
import { Sheet } from './Sheet'

interface Preview {
  tripName: string
  ownerName: string
  people: { id: string; name: string; color: string }[]
}

/** Shown when the app is opened from an invite link (?join=…): sign in with Google, pick who you are, join. */
export function JoinSheet() {
  const { ready, pendingJoin, sync, signIn, joinGroup, dismissJoin } = useAppState('ready', 'pendingJoin', 'sync', 'signIn', 'joinGroup', 'dismissJoin')
  const t = useT()
  const router = useRouter()
  const [preview, setPreview] = useState<Preview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [personId, setPersonId] = useState<string | undefined>(undefined)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!pendingJoin) return
    setPreview(null)
    setError(null)
    fetch(`${API_BASE}/invite?code=${encodeURIComponent(pendingJoin)}`)
      .then(async (res) => {
        const body = (await res.json()) as Preview & { error?: string }
        if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`)
        setPreview(body)
        // Opened from a personal invite: their name is already picked (they can still change it).
        const as = localStorage.getItem('np-join-as')
        if (as && body.people?.some((p) => p.id === as)) setPersonId(as)
      })
      .catch((err: Error) => setError(err.message))
  }, [pendingJoin])

  const join = async () => {
    setBusy(true)
    const ok = await joinGroup(personId)
    setBusy(false)
    if (ok) router.push('/stats?tab=peers')
  }

  return (
    <Sheet open={ready && !!pendingJoin} onClose={dismissJoin} title={<span className="flex items-center gap-2"><Users className="size-5 text-aurora" />{t('Join group')}</span>}>
      {error && <p className="rounded-2xl bg-coral/10 p-4 text-sm text-coral">{error}</p>}
      {!error && !preview && <div className="skeleton h-24 rounded-2xl" />}
      {preview && (
        <div className="space-y-4">
          <div className="rounded-3xl bg-gradient-to-br from-[var(--lg-deep)] to-[var(--lg-dark)] p-4 text-white">
            <div className="text-xs text-white/70">{t('{name} invited you to split expenses', { name: preview.ownerName })}</div>
            <div className="mt-0.5 text-xl font-extrabold" dir="auto">{preview.tripName}</div>
            <div className="mt-1 text-xs text-white/70">{t('You’ll see only the expenses you share and who owes whom.')}</div>
          </div>

          {!sync.user ? (
            <button onClick={() => void signIn()} className="w-full rounded-2xl bg-white py-3 font-bold text-[#1f1f1f]">{t('Continue with Google')}</button>
          ) : (
            <>
              {preview.people.length > 0 && (
                <div>
                  <div className="mb-2 text-sm font-semibold">{t('Which one are you?')}</div>
                  <div className="flex flex-wrap gap-2">
                    {preview.people.map((p) => (
                      <button key={p.id} onClick={() => setPersonId(p.id)} className={`inline-flex items-center gap-1.5 rounded-full py-1.5 pe-3 ps-1.5 text-sm font-semibold ${personId === p.id ? 'bg-aurora text-on-accent' : 'bg-surface-2'}`}>
                        <span className="grid size-5 place-items-center rounded-full" style={{ background: p.color }}>{personId === p.id && <Check className="size-3 text-white" />}</span>
                        {p.name}
                      </button>
                    ))}
                    <button onClick={() => setPersonId(undefined)} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${personId === undefined ? 'bg-aurora text-on-accent' : 'bg-surface-2'}`}>{t('I’m new here')}</button>
                  </div>
                </div>
              )}
              <button disabled={busy} onClick={join} className="neon-glow w-full rounded-2xl bg-gradient-to-r from-neon to-aurora py-3.5 font-extrabold text-on-accent disabled:opacity-50">
                {busy ? t('Joining…') : t('Join as {name}', { name: preview.people.find((p) => p.id === personId)?.name ?? sync.user.name ?? sync.user.email })}
              </button>
            </>
          )}
        </div>
      )}
    </Sheet>
  )
}
