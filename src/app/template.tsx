'use client'

import { motion } from 'framer-motion'
import type { ReactNode } from 'react'

/** Re-mounts on every navigation: a short fade/rise so switching tabs feels native rather than abrupt. */
export default function Template({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  )
}
