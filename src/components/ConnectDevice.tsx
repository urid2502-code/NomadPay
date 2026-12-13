'use client'

import { Check, Copy, QrCode, Smartphone } from 'lucide-react'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { useApp, useT } from '@/lib/client/store'
import { SITE_URL } from '@/lib/config'

/**
 * "Open on your iPhone": a QR code / link to the public app that carries the sync token in the URL hash
 * (#connect=…), so the phone is linked to the same trip on first open. The hash is never sent to a server.
 */
export function ConnectDevice() {
  const token = useApp((s) => s.sync.token)
  const t = useT()
  const [qr, setQr] = useState<string | null>(null)
  const [show, setShow] = useState(false)
  const [copied, setCopied] = useState(false)
  const link = token ? `${SITE_URL}/#connect=${encodeURIComponent(token)}` : null

  useEffect(() => {
    if (!link || !show) return
    void QRCode.toDataURL(link, { margin: 1, width: 240, color: { dark: '#031716', light: '#ffffff' } }).then(setQr)
  }, [link, show])

  if (!link) return null

  return (
    <div className="card mt-2 p-4 text-sm">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-aurora/10 text-aurora"><Smartphone className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{t('Open on your iPhone')}</div>
          <div className="text-xs text-muted">{t('Scan with the iPhone camera – the app opens already connected to this trip')}</div>
        </div>
        <button onClick={() => setShow((v) => !v)} className="inline-flex items-center gap-1 rounded-lg bg-surface-2 px-2.5 py-1.5 text-xs font-semibold">
          <QrCode className="size-3.5" />{show ? t('Hide') : t('Show QR')}
        </button>
      </div>
      {show && (
        <div className="mt-3 flex flex-col items-center gap-3">
          {qr ? <img src={qr} alt="QR" className="size-56 rounded-xl" /> : <div className="skeleton size-56" />}
          <button
            onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500) }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-surface-2 px-3 py-2 text-xs font-semibold"
          >
            {copied ? <Check className="size-3.5 text-aurora" /> : <Copy className="size-3.5" />}{t('Copy link')}
          </button>
          <p className="text-center text-xs text-muted">{t('Then tap Share → Add to Home Screen to install it like an app. Keep this link private – it gives access to your trip.')}</p>
        </div>
      )}
    </div>
  )
}
