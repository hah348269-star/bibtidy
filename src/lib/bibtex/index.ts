import { parse, type Entry } from './parser'
import { abbreviateJournalField, type JournalDictionary } from './journal'

export const removable = ['abstract', 'file', 'keywords', 'note', 'urldate', 'month', 'doi', 'url']
export const defaults = {
  strip: removable.slice(0, 6),
  deduplicate: true,
  keys: true,
  protect: true,
  format: true,
}
const order = [
  'author',
  'title',
  'journal',
  'journaltitle',
  'booktitle',
  'editor',
  'publisher',
  'year',
  'month',
  'volume',
  'number',
  'pages',
  'doi',
  'url',
]
const stopWords = new Set('a an the on of in for to and with from by at as is'.split(' '))

function value(entry: Entry, name: string) {
  const raw = entry.fields.find((f) => f.name === name)?.value ?? ''
  return raw.replace(/[{}"]/g, '').trim()
}

function words(s: string) {
  return (
    s
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  )
}

function baseKey(entry: Entry) {
  const first = value(entry, 'author')
    .split(/\s+and\s+/i)[0]
    .split(',')[0]
    .trim()
  const last = words(first.split(/\s+/).at(-1) ?? '').join('')
  const word = words(value(entry, 'title')).find((w) => !stopWords.has(w))
  const year = words(value(entry, 'year')).join('')
  return last && word && year ? last + year + word : entry.key
}

function suffix(index: number): string {
  return (
    (index >= 26 ? suffix(Math.floor(index / 26) - 1) : '') + String.fromCharCode(97 + (index % 26))
  )
}

function standardize(entries: Entry[]) {
  const bases = entries.map(baseKey)
  const counts = new Map<string, number>()
  const used = new Set(bases)
  const next = new Map<string, number>()
  for (const key of bases) counts.set(key, (counts.get(key) ?? 0) + 1)
  entries.forEach((entry, i) => {
    const base = bases[i]
    let key = base
    if (counts.get(base)! > 1) {
      let n = next.get(base) ?? 0
      while (used.has(key)) key = base + suffix(n++)
      next.set(base, n)
    }
    used.add(key)
    entry.key = key
  })
}

export function protectTitle(raw: string) {
  let depth = 0
  let quoted = false
  return raw.replace(/\\(?:[a-zA-Z]+|.)|[{}"]|\b[A-Z][A-Z0-9]+\b/g, (token) => {
    if (token === '{') depth++
    else if (token === '}') depth--
    else if (token === '"' && !depth) quoted = !quoted
    else if (token[0] !== '\\' && depth === (quoted ? 0 : 1)) return '{' + token + '}'
    return token
  })
}

function render(entry: Entry, format: boolean) {
  const { type, key, fields, open, tail } = entry
  if (!format)
    return open + key + ',' + fields.map((f) => f.prefix + f.value + f.end).join('') + tail
  const rank = (name: string) => (order.includes(name) ? order.indexOf(name) : order.length)
  fields.sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name))
  return [
    '@' + type + '{' + key + ',',
    ...fields.map((f) => '  ' + f.name + ' = ' + f.value + ','),
    '}',
  ].join('\n')
}

export function clean(source: string, options = defaults, journals?: JournalDictionary) {
  const { blocks, warnings } = parse(source)
  const dois = new Map<string, Entry>()
  const titles = new Map<string, Entry>()
  const targets = new Map<string, Entry>()
  let total = 0
  let stripped = 0
  let abbreviated = 0
  const kept = blocks.filter((entry) => {
    if (typeof entry === 'string') return true
    total++
    const doi = value(entry, 'doi')
      .toLowerCase()
      .replace(/^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)/, '')
    const title = words(value(entry, 'title')).join(' ')
    const duplicate = dois.get(doi) ?? titles.get(title)
    if (options.deduplicate && duplicate) {
      targets.set(entry.key, duplicate)
      return false
    }
    targets.set(entry.key, entry)
    if (doi) dois.set(doi, entry)
    if (title) titles.set(title, entry)
    return true
  })
  const entries = kept.filter((block): block is Entry => typeof block !== 'string')
  if (options.keys) standardize(entries)
  for (const entry of entries) {
    // Resolve against original keys after replacements and collision suffixes are final.
    const original = value(entry, 'crossref')
    const target = targets.get(original)
    if (original && target && original !== target.key) {
      const link = entry.fields.find((f) => f.name === 'crossref')!
      link.value = '{' + target.key + '}'
    }
    const required = ['author', 'title', 'year']
    if (entry.type === 'article' && !value(entry, 'journaltitle')) required.push('journal')
    const missing = required.filter((name) => !value(entry, name))
    if (missing.length) warnings.push({ kind: 'missing', key: entry.key, fields: missing })
    entry.fields = entry.fields.filter((f) => {
      if (options.strip.includes(f.name)) {
        stripped++
        return false
      }
      if (options.protect && f.name === 'title') f.value = protectTitle(f.value)
      if (journals && (f.name === 'journal' || f.name === 'journaltitle')) {
        const shortened = abbreviateJournalField(f.value, journals)
        if (shortened !== f.value) abbreviated++
        f.value = shortened
      }
      return true
    })
  }
  const output = kept
    .map((block) => (typeof block === 'string' ? block : render(block, options.format)))
    .join('\n\n')
  return { output, total, count: entries.length, stripped, abbreviated, warnings }
}
