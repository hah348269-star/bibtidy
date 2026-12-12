export type JournalDictionary = Readonly<Record<string, string>>

function journalKey(name: string) {
  return name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[{}'’]/g, '')
    .replace(/\\?&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^the /, '')
}

export function abbreviateJournal(name: string, journals: JournalDictionary) {
  const key = journalKey(name)
  return Object.hasOwn(journals, key) ? journals[key] : name
}

export function abbreviateJournalField(raw: string, journals: JournalDictionary) {
  // Only rewrite a single literal. Preserve macros, concatenation and TeX commands.
  const literal = raw.match(/^(?:\{([^#"]+)\}|"([^#"]+)")$/)
  if (!literal) return raw
  const name = literal[1] ?? literal[2]
  if (/\\(?!&)/.test(name)) return raw
  return raw[0] + abbreviateJournal(name, journals) + raw.at(-1)
}
