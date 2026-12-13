'use client'

import { useCallback } from 'react'
import { formatMoney } from '../currencies'
import { useApp } from './store'

/** Formatter for home-currency amounts. */
export function useCurrency() {
  const home = useApp((s) => s.trip.homeCurrency)
  return useCallback((v: number, opts?: Parameters<typeof formatMoney>[2]) => formatMoney(v, home, opts), [home])
}
