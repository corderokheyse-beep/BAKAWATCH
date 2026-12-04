/**
 * Sanitizes strings before passing them to jsPDF's built-in Helvetica font,
 * which only supports WinAnsi / Latin-1 and otherwise renders UTF-16 surrogate
 * pairs (e.g. stylized Unicode bold/italic letters or emojis) as "Ø5Ü...".
 */
export function sanitizePdfText(value: unknown): string {
  if (value === null || value === undefined) return ''
  const raw = typeof value === 'string' ? value : String(value)

  return raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u2022\u2023\u25E6\u2043]/g, '-')
    .replace(/\u00A0/g, ' ')
    .replace(/\u2265/g, '>=')
    .replace(/\u2264/g, '<=')
    .replace(/\u00B1/g, '+/-')
    .replace(/\u00D7/g, 'x')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '')
    .replace(/ {2,}/g, ' ')
    .trim()
}

export function formatPdfFieldValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return ''
  if (key === 'plantings' && Array.isArray(value)) {
    return value
      .map(item => {
        if (item && typeof item === 'object') {
          const entry = item as { species_name?: unknown; seedlings_planted?: unknown }
          const species = sanitizePdfText(entry.species_name ?? 'Species')
          const count = entry.seedlings_planted ?? 0
          return `${species}: ${count} seedlings`
        }
        return sanitizePdfText(item)
      })
      .filter(Boolean)
      .join('; ')
  }
  if (Array.isArray(value)) {
    return value.map(item => formatPdfFieldValue(key, item)).filter(Boolean).join(', ')
  }
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => `${k.replaceAll('_', ' ')}: ${formatPdfFieldValue(k, v)}`)
      .join(', ')
  }
  return sanitizePdfText(value)
}

function sanitizeTextArg(arg: unknown): unknown {
  if (typeof arg === 'string') return sanitizePdfText(arg)
  if (Array.isArray(arg)) return arg.map(item => (typeof item === 'string' ? sanitizePdfText(item) : item))
  return arg
}

/**
 * Patches a jsPDF instance so doc.text, splitTextToSize, and width helpers
 * (including calls made internally by jspdf-autotable) never emit garbled
 * non-Latin-1 glyphs.
 */
export function installPdfTextSanitizer(doc: any): any {
  if (!doc || doc.__pdfTextSanitized) return doc
  doc.__pdfTextSanitized = true

  for (const method of ['text', 'splitTextToSize', 'getTextWidth', 'getStringUnitWidth'] as const) {
    const original = doc[method]
    if (typeof original === 'function') {
      doc[method] = function (text: unknown, ...rest: unknown[]) {
        return original.call(this, sanitizeTextArg(text), ...rest)
      }
    }
  }

  return doc
}
