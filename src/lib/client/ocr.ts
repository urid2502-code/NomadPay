/** Lazily loads Tesseract (wasm + English data from CDN on first use) and extracts text from a screenshot. */
export async function ocrImage(file: Blob, onProgress?: (p: number) => void): Promise<string> {
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker('eng', 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') onProgress?.(m.progress)
    },
  })
  try {
    const { data } = await worker.recognize(file)
    return data.text
  } finally {
    await worker.terminate()
  }
}

/** Words with their positions (for layouts such as TravelSpend lists). Hebrew + English; data comes from the CDN once. */
export async function ocrWords(files: Blob[], onProgress?: (fileIndex: number, p: number) => void): Promise<{ width: number; height: number; words: { text: string; x0: number; y0: number; x1: number; y1: number }[] }[]> {
  const { createWorker } = await import('tesseract.js')
  let current = 0
  const worker = await createWorker(['heb', 'eng'], 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') onProgress?.(current, m.progress)
    },
  })
  try {
    const pages = []
    for (let i = 0; i < files.length; i++) {
      current = i
      const bitmap = await createImageBitmap(files[i])
      const { width, height } = bitmap
      bitmap.close()
      const { data } = await worker.recognize(files[i], {}, { blocks: true })
      const words = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)))
        .map((w) => ({ text: w.text, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 }))
      pages.push({ width, height, words })
    }
    return pages
  } finally {
    await worker.terminate()
  }
}
