import { parse, type Entry } from './parser'

const fields = ['year', 'volume', 'pages'] as const
type MetadataField = (typeof fields)[number]
type Metadata = Partial<Record<MetadataField, string>>
type Reference = { doi: string; title: string }
type Edit = { start: number; end: number; text: string }
type Work = {
  title?: string[]
  subtitle?: string[]
  published?: DateParts
  'published-print'?: DateParts
  'published-online'?: DateParts
  issued?: DateParts
  volume?: string
  page?: string
}
type DateParts = { 'date-parts'?: number[][] }

const api = 'https://api.crossref.org/works'
const titleFields = 'title,subtitle,published,published-print,published-online,issued,volume,page'

function literal(value = '') {
  const match = value.match(/^(?:\{([^#"]*)\}|"([^#"]*)")$/)
  return (match?.[1] ?? match?.[2] ?? '').replace(/[{}]/g, '').trim()
}

function doiKey(value: string) {
  const doi = value
    .trim()
    .replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, '')
    .replace(/\\([_%&])/g, '$1')
    .toLowerCase()
  return /^10\.\d{4,}\/[^\s{}"\\]+$/u.test(doi) ? doi : ''
}

function titleKey(value: string) {
  return value
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&amp;|\\&/gi, '&')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

function pickTitle(title: string, items: Work[]) {
  const key = titleKey(title)
  const matches = items.filter((work) => {
    const candidate = work.title?.[0]
    if (!candidate) return false
    const subtitle = work.subtitle?.[0]
    return titleKey(candidate) === key || (subtitle && titleKey(candidate + ' ' + subtitle) === key)
  })
  return matches.length === 1 ? matches[0] : undefined
}

function metadata(work?: Work): Metadata {
  if (!work) return {}
  const result: Metadata = {}
  for (const date of [
    work['published-print'],
    work.published,
    work['published-online'],
    work.issued,
  ]) {
    const year = date?.['date-parts']?.[0]?.[0]
    if (typeof year === 'number' && Number.isInteger(year) && year >= 1000 && year <= 9999) {
      result.year = String(year)
      break
    }
  }
  const cleanValue = (value?: string) => {
    const text = typeof value === 'string' ? value.trim() : ''
    return /^[\p{L}\p{N}][\p{L}\p{N} ./,:–—-]{0,99}$/u.test(text) ? text : undefined
  }
  result.volume = cleanValue(work.volume)
  result.pages = cleanValue(work.page)?.replace(/([a-z]*\d+)\s*[-–—]+\s*([a-z]*\d+)/gi, '$1--$2')
  return result
}

class CrossrefRateLimit extends Error {}

export function createCrossrefLookup(request = fetch, now = Date.now) {
  let nextDoiAt = 0
  let nextSearchAt = 0

  async function waitUntil(time: number, signal: AbortSignal) {
    const delay = time - now()
    if (delay > 0) await new Promise<void>((resolve) => setTimeout(resolve, delay))
    signal.throwIfAborted()
  }

  async function get(url: string, signal: AbortSignal) {
    const response = await request(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
      referrerPolicy: 'no-referrer',
    })
    if (response.status === 429) throw new CrossrefRateLimit()
    if (response.status === 404) return undefined
    if (!response.ok) throw new Error('Crossref HTTP ' + response.status)
    return (await response.json()).message
  }

  return async function lookup({ doi, title }: Reference, signal: AbortSignal): Promise<Metadata> {
    if (doi) {
      await waitUntil(nextDoiAt, signal)
      nextDoiAt = now() + 250
      const work: Work | undefined = await get(api + '/' + encodeURIComponent(doi), signal)
      if (work) return metadata(work)
    }

    if (!title) return {}
    // Crossref applies separate rate limits to searches and single DOI requests.
    await waitUntil(nextSearchAt, signal)
    nextSearchAt = now() + 1100
    const params = new URLSearchParams({ 'query.title': title, rows: '5', select: titleFields })
    const result = await get(api + '?' + params, signal)
    return metadata(pickTitle(title, Array.isArray(result?.items) ? result.items : []))
  }
}

function missing(entry: Entry) {
  return fields.filter(
    (name) =>
      !entry.fields.some(
        (field) => field.name === name && !/^(?:\{\s*\}|"\s*"|\s*)$/.test(field.value),
      ),
  )
}

function plan(source: string) {
  return parse(source).blocks.flatMap((entry) => {
    if (typeof entry === 'string') return []
    const needs = missing(entry)
    if (!needs.length) return []
    const doi = doiKey(literal(entry.fields.find((field) => field.name === 'doi')?.value))
    const title = literal(entry.fields.find((field) => field.name === 'title')?.value)
    if (!doi && !titleKey(title)) return []
    return [{ entry, needs, reference: { doi, title } }]
  })
}

function entryEdits(
  source: string,
  entry: Entry,
  needs: MetadataField[],
  data: Metadata,
  newline: string,
) {
  const edits: Edit[] = []
  const newFields: string[] = []
  let added = 0
  for (const name of needs) {
    const value = data[name]
    if (!value) continue
    const field = entry.fields.find((field) => field.name === name)
    if (field) {
      edits.push({
        start: field.valueStart,
        end: field.valueStart + field.value.length,
        text: '{' + value + '}',
      })
    } else {
      newFields.push('  ' + name + ' = {' + value + '},')
    }
    added++
  }
  if (newFields.length) {
    let start = entry.closeAt
    while (start > 0 && /\s/.test(source[start - 1])) start--
    const comma = source[start - 1] === ',' ? '' : ','
    const trailingNewline = source.slice(start, entry.closeAt).includes('\n') ? '' : newline
    edits.push({
      start,
      end: start,
      text: comma + newline + newFields.join(newline) + trailingNewline,
    })
  }
  return { edits, added }
}

export type EnrichmentResult = Awaited<ReturnType<typeof enrichFromCrossref>>

export async function enrichFromCrossref(
  source: string,
  lookup: ReturnType<typeof createCrossrefLookup>,
  signal: AbortSignal,
) {
  const targets = plan(source)
  const newline = source.includes('\r\n') ? '\r\n' : '\n'
  const results = new Map<string, Metadata>()
  const edits: Edit[] = []
  let updated = 0
  let added = 0
  let unresolved = 0
  let failed = 0
  let rateLimited = false
  for (const { entry, reference, needs } of targets) {
    signal.throwIfAborted()
    const key = JSON.stringify(reference)
    try {
      const data = results.get(key) ?? (await lookup(reference, signal))
      signal.throwIfAborted()
      results.set(key, data)
      const patch = entryEdits(source, entry, needs, data, newline)
      if (!patch.added) {
        unresolved++
        continue
      }
      edits.push(...patch.edits)
      added += patch.added
      updated++
    } catch (error) {
      signal.throwIfAborted()
      if (error instanceof CrossrefRateLimit) {
        rateLimited = true
        break
      }
      failed++
    }
  }
  const pieces: string[] = []
  let end = 0
  for (const edit of edits.sort((a, b) => a.start - b.start || a.end - b.end)) {
    pieces.push(source.slice(end, edit.start), edit.text)
    end = edit.end
  }
  pieces.push(source.slice(end))
  return {
    input: pieces.join(''),
    total: targets.length,
    updated,
    added,
    unresolved,
    failed,
    rateLimited,
  }
}
