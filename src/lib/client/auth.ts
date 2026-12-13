'use client'

import { createClient, type Session } from '@supabase/supabase-js'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../config'

/** Supabase client used only for Google sign-in; all data goes through the NomadPay Edge Function. */
export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true, storageKey: 'np-auth' },
})

export interface AuthUser {
  id: string
  email: string
  name?: string
  avatar?: string
}

export function userOf(session: Session | null): AuthUser | null {
  const u = session?.user
  if (!u) return null
  const meta = u.user_metadata as { full_name?: string; name?: string; avatar_url?: string; picture?: string }
  return { id: u.id, email: u.email ?? '', name: meta.full_name ?? meta.name, avatar: meta.avatar_url ?? meta.picture }
}
