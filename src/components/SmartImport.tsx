'use client'

import { motion } from 'framer-motion'
import { ChevronRight, ClipboardPaste, ImageUp, ListPlus, ScanText, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { currentDestination } from '@/lib/budget'
import { useCategories } from '@/lib/client/hooks'
import { useAppState, useT } from '@/lib/client/store'
import { formatMoney } from '@/lib/currencies'
import { formatDay } from '@/lib/dates'
import { parseTransactionText } from '@/lib/parse'
import { CategoryIcon } from './CategoryIcon'
import { ApplePayBadge } from './ExpenseRow'
import { Sheet } from './Sheet'
import { TravelSpendImportSheet } from './TravelSpendImport'

const SAMPLES = [
  { label: 'Israeli card SMS', text: 'בכרטיסך המסתיים ב-4821 אושרה עסקה ב-12/12 בסך 1,250.00 THB בבית עסק KHAO SOI KHUN YAI.' },
  { label: 'Bank SMS', text: 'Revolut: You spent ฿389.00 at 7-ELEVEN SUKHUMVIT 11 on Dec 12, 2026 18:42 with card ending 9932.' },
  { label: 'Wallet screenshot text', text: 'Apple Pay\nGrab\n฿146.00\nToday, 9:15 PM\nMax Mastercard' },
]

export function SmartImportSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { destinations, trip, convert, openSheet, showToast } = useAppState('destinations', 'trip', 'convert', 'openSheet', 'showToast')
  const t = useT()
  const cats = useCategories()
  const [text, setText] = useState('')
  const [travelSpend, setTravelSpend] = useState(false)
  const [ocr, setOcr] = useState<{ busy: boolean; progress: number; preview?: string }>({ busy: false, progress: 0 })
  const hint = currentDestination(destinations)?.currency
  const parsed = useMemo(() => (text.trim() ? parseTransactionText(text, hint) : null), [text, hint])

  async function runOcr(file: File) {
    const preview = URL.createObjectURL(file)
    setOcr({ busy: true, progress: 0, preview })
    try {
      const { ocrImage } = await import('@/lib/client/ocr')
      const out = await ocrImage(file, (p) => setOcr((o) => ({ ...o, progress: p })))
      setText(out.trim())
      if (!out.trim()) showToast(t('No text found in screenshot'), 'error')
    } catch {
      showToast(t('Could not read the screenshot (OCR needs a connection the first time)'), 'error')
    } finally {
      setOcr((o) => ({ ...o, busy: false }))
      URL.revokeObjectURL(preview)
    }
  }

  useEffect(() => {
    if (!open) return
    const onPaste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
      if (file) { e.preventDefault(); void runOcr(file) }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  })

  async function pasteClipboard() {
    try {
      if ('read' in navigator.clipboard) {
        const items = await navigator.clipboard.read()
        for (const item of items) {
          const type = item.types.find((x) => x.startsWith('image/'))
          if (type) return runOcr(new File([await item.getType(type)], 'clipboard.png', { type }))
        }
      }
      setText(await navigator.clipboard.readText())
    } catch {
      showToast(t('Clipboard blocked — long-press the box and paste instead'), 'info')
    }
  }

  function proceed() {
    if (!parsed?.amount) return
    openSheet({
      prefill: {
        amount: parsed.amount,
        currency: parsed.currency,
        title: parsed.merchant,
        date: parsed.date,
        time: parsed.time,
        category: parsed.category,
        paymentMethod: parsed.isApplePay ? 'apple_pay' : 'card',
        source: parsed.isApplePay ? 'apple_pay' : 'import',
        cardName: parsed.cardLast4 ? `•••• ${parsed.cardLast4}` : undefined,
      },
    })
    setText('')
    onClose()
  }

  const home = trip.homeCurrency
  const conv = parsed?.amount && parsed.currency ? convert(parsed.amount, parsed.currency) : null

  return (
    <>
    <TravelSpendImportSheet open={travelSpend} onClose={() => setTravelSpend(false)} />
    <Sheet
      open={open} onClose={onClose} title={<span className="flex items-center gap-2"><Sparkles className="size-5 text-aurora" />{t('Smart import')}</span>}
      footer={
        <button disabled={!parsed?.amount} onClick={proceed} className="w-full rounded-2xl bg-aurora py-3.5 font-extrabold text-on-accent disabled:opacity-40">
          {t('Review & save')}
        </button>
      }
    >
      <button onClick={() => { onClose(); setTravelSpend(true) }} className="mb-4 flex w-full items-center gap-3 rounded-2xl bg-surface-2 p-3 text-start active:bg-surface-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-aurora/15 text-aurora"><ListPlus className="size-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold">{t('Import from TravelSpend')}</span>
          <span className="block text-xs text-muted">{t('A whole trip from screenshots of its expense list')}</span>
        </span>
        <ChevronRight className="flip-rtl size-4 text-faint" />
      </button>
      <p className="text-sm text-muted">{t('Paste a card SMS, bank notification or drop a screenshot of an Apple Wallet transaction. Amount, currency, merchant and date are extracted on your device.')}</p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button onClick={pasteClipboard} className="flex items-center justify-center gap-2 rounded-2xl bg-surface-2 py-3 text-sm font-semibold"><ClipboardPaste className="size-4" />{t('Paste')}</button>
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-surface-2 py-3 text-sm font-semibold">
          <ImageUp className="size-4" />{t('Screenshot / receipt')}
          <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void runOcr(f); e.target.value = '' }} />
        </label>
      </div>

      <div
        className="relative mt-3"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('image/'))
          if (f) void runOcr(f)
          else setText(e.dataTransfer.getData('text'))
        }}
      >
        <textarea className="field min-h-32 resize-none font-mono text-[13px]" dir="auto" placeholder={t('…or type / drop here')} value={text} onChange={(e) => setText(e.target.value)} />
        {ocr.busy && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-[0.875rem] bg-surface/90 backdrop-blur">
            {ocr.preview && <img src={ocr.preview} alt="" className="h-16 rounded-lg opacity-70" />}
            <div className="num flex items-center gap-2 text-sm font-semibold"><ScanText className="size-4 animate-pulse text-aurora" />{t('Reading screenshot…')} {Math.round(ocr.progress * 100)}%</div>
            <div className="h-1.5 w-40 overflow-hidden rounded-full bg-surface-3"><motion.div className="h-full bg-aurora" animate={{ width: `${ocr.progress * 100}%` }} /></div>
          </div>
        )}
      </div>

      {!text && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-faint">{t('Try:')}</span>
          {SAMPLES.map((s) => <button key={s.label} onClick={() => setText(s.text)} className="rounded-full border border-line px-2.5 py-1 text-xs text-muted hover:text-ink">{t(s.label)}</button>)}
        </div>
      )}

      {parsed && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card mt-4 p-4">
          <div className="flex items-center gap-3">
            <CategoryIcon id={parsed.category} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-bold" dir="auto">{parsed.merchant ?? t('Unknown merchant')}</span>
                {parsed.isApplePay && <ApplePayBadge small />}
              </div>
              <div className="num text-xs text-muted">{cats.meta(parsed.category).label} · {parsed.date ? formatDay(parsed.date) : t('Today')}{parsed.time ? ` · ${parsed.time}` : ''}{parsed.cardLast4 ? ` · •••• ${parsed.cardLast4}` : ''}</div>
            </div>
            <div className="text-end">
              <div className="num font-extrabold">{parsed.amount ? formatMoney(parsed.amount, parsed.currency ?? home, { decimals: 2 }) : '—'}</div>
              {conv && parsed.currency !== home && <div className="num text-xs text-aurora">≈ {formatMoney(conv.homeAmount, home)}</div>}
            </div>
          </div>
          {!parsed.amount && <div className="mt-2 text-xs font-semibold text-amber">{t('Couldn’t find an amount — edit the text above.')}</div>}
        </motion.div>
      )}
    </Sheet>
    </>
  )
}
