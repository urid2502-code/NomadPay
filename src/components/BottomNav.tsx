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
  { href: '/stats', label: 'Stats', icon: BarChart3 },
  { href: '/settings', label: 'Settings', icon: Settings },
] as const

/** Floating iOS-style glass tab bar with a separate round "+" button beside it. */
export function BottomNav() {
  const pathname = usePathname()
  const openSheet = useApp((s) => s.openSheet)
  const t = useT()
  return (
    <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-40 pb-[max(env(safe-area-inset-bottom),14px)]">
      <div className="pointer-events-auto mx-auto flex max-w-lg items-center gap-2.5 px-4">
        <div className="liquid-glass flex flex-1 items-center rounded-full p-1.5">
          {TABS.map((tab) => {
            const active = tab.href === '/' ? pathname === '/' : pathname.startsWith(tab.href)
            const Icon = tab.icon
            return (
              <Link key={tab.href} href={tab.href} onClick={() => haptic(4)} className="relative flex flex-1 flex-col items-center gap-0.5 rounded-full py-1.5">
                {active && (
                  <motion.span
                    layoutId="nav-pill"
                    className="liquid-pill absolute inset-0 rounded-full"
                    transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                  />
                )}
                <Icon className={`relative size-[22px] transition-colors ${active ? 'text-aurora' : 'text-ink/80'}`} strokeWidth={active ? 2.3 : 1.8} />
                <span className={`relative text-[10.5px] font-semibold ${active ? 'text-aurora' : 'text-ink/80'}`}>{t(tab.label)}</span>
              </Link>
            )
          })}
        </div>
        <motion.button
          whileTap={{ scale: 0.9 }}
          onClick={() => { haptic(12); openSheet() }}
          className="fab-glow grid size-[62px] shrink-0 place-items-center rounded-full bg-gradient-to-br from-neon to-aurora text-on-accent"
          aria-label={t('Add expense')}
        >
          <Plus className="size-7" strokeWidth={2.8} />
        </motion.button>
      </div>
    </nav>
  )
}
