'use client'

import { BarChart3, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { AppHeader, ScopeSwitcher } from '@/components/AppHeader'
import { PageSkeleton } from '@/components/ExpenseRow'
import { PeersView } from '@/components/PeersView'
import { StatsView } from '@/components/StatsView'
import { Segmented } from '@/components/ui'
import { useApp, useT } from '@/lib/client/store'
import { asset } from '@/lib/config'

type Tab = 'stats' | 'peers'

export default function StatsPage() {
  const ready = useApp((s) => s.ready)
  const people = useApp((s) => s.trip.people.length)
  const t = useT()
  const [tab, setTab] = useState<Tab>('stats')

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('tab') === 'peers') setTab('peers')
  }, [])

  const select = (v: Tab) => {
    setTab(v)
    window.history.replaceState(null, '', asset(v === 'peers' ? '/stats/?tab=peers' : '/stats/'))
  }

  if (!ready) return <PageSkeleton />

  return (
    <>
      <AppHeader title={tab === 'stats' ? t('Stats') : t('Peers')} subtitle={tab === 'stats' ? t('Analytics') : t('{n} travellers', { n: people })}>
        <div className="mt-2.5">
          <Segmented<Tab>
            id="stats-tab" value={tab} onChange={select}
            options={[
              { value: 'stats', label: <span className="inline-flex items-center gap-1.5"><BarChart3 className="size-3.5" />{t('Stats')}</span> },
              { value: 'peers', label: <span className="inline-flex items-center gap-1.5"><Users className="size-3.5" />{t('Peers')}</span> },
            ]}
          />
        </div>
        {tab === 'stats' && <ScopeSwitcher />}
      </AppHeader>
      <div className="px-4 pt-4">{tab === 'stats' ? <StatsView /> : <PeersView />}</div>
    </>
  )
}
