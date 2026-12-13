'use client'

import { motion } from 'framer-motion'
import { BarChart3, House, Plus, ReceiptText, Settings } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useApp, useT } from '@/lib/client/store'
import { haptic } from './ui'

const TABS = [
  { href: '/', label: 'Home', icon: House },
  { href: '/feed', label: 'Feed', icon: ReceiptText },
  null,
  { href: '/stats', label: 'Stats', icon: BarChart3 },
  { href: '/settings', label: 'Settings', icon: Settings },
] as const

export function BottomNav() {
  const pathname = usePathname()
  const openSheet = useApp((s) => s.openSheet)
  const t = useT()
  return (
    <nav className="glass safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line">
      <div className="mx-auto grid max-w-lg grid-cols-5 items-end px-2 pt-1.5">
        {TABS.map((tab) => {
          if (!tab) {
            return (
              <div key="fab" className="flex justify-center">
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  whileHover={{ scale: 1.04 }}
                  onClick={() => { haptic(12); openSheet() }}
                  className="fab-glow -mt-7 grid size-[60px] place-items-center rounded-[22px] bg-gradient-to-br from-neon to-aurora text-on-accent"
                  aria-label={t('Add expense')}
                >
                  <Plus className="size-7" strokeWidth={2.8} />
                </motion.button>
              </div>
            )
          }
          const active = tab.href === '/' ? pathname === '/' : pathname.startsWith(tab.href)
          const Icon = tab.icon
          return (
            <Link key={tab.href} href={tab.href} className="relative flex flex-col items-center gap-0.5 py-1.5" onClick={() => haptic(4)}>
              {active && <motion.span layoutId="nav-pill" className="absolute top-0.5 h-8 w-12 rounded-full bg-aurora/12" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
              <Icon className={`relative size-[22px] transition-colors ${active ? 'text-aurora' : 'text-muted'}`} strokeWidth={active ? 2.3 : 1.8} />
              <span className={`relative text-[10.5px] font-semibold ${active ? 'text-ink' : 'text-muted'}`}>{t(tab.label)}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
