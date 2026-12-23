import { describe, expect, it, vi } from 'vitest'
import { createCrossrefLookup, enrichFromCrossref } from './crossref'
import { parse } from './parser'

const work = {
  DOI: '10.1234/demo',
  title: ['A study on café deposits'],
  published: { 'date-parts': [[2021]] },
  'published-print': { 'date-parts': [[2022, 6]] },
  volume: '17',
  page: 'S14–S26',
}
const bib = '@article{id,title={A study on café deposits},doi={https://doi.org/10.1234/DEMO}}'
const reply = (message: unknown) => Response.json({ message })
const signal = () => new AbortController().signal
const lookupWith = (request: typeof fetch) => createCrossrefLookup(request, () => 0)

describe('Crossref requests', () => {
  it('prefers DOI, escapes it, and maps print date, volume and BibTeX page range', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(reply(work))
    const lookup = lookupWith(request)
    const result = await enrichFromCrossref(bib, lookup, signal())
    expect(request).toHaveBeenCalledExactlyOnceWith(
      'https://api.crossref.org/works/10.1234%2Fdemo',
      expect.objectContaining({ referrerPolicy: 'no-referrer' }),
    )
    expect(result).toMatchObject({ added: 3, updated: 1, failed: 0 })
    expect(result.input).toContain('year = {2022},\n  volume = {17},\n  pages = {S14--S26},')
  })

  it('uses a unique exact title after a DOI 404 and sends only the title', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(reply({ items: [{ ...work, title: ['Another work'] }, work] }))
    const result = await enrichFromCrossref(bib, lookupWith(request), signal())
    const query = new URL(String(request.mock.calls[1][0]))
    expect(query.searchParams.get('query.title')).toBe(work.title[0])
    expect(query.search).not.toContain('demo')
    expect(result.added).toBe(3)
  })

  it.each([
    [{ ...work, title: ['A different study on café deposits'] }],
    [work, { ...work, DOI: '10.1234/other' }],
  ])('skips missing or ambiguous title matches', async (...items) => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(reply({ items }))
    const source = '@article{id,title={A study on CAFE deposits}}'
    expect(await enrichFromCrossref(source, lookupWith(request), signal())).toMatchObject({
      input: source,
      unresolved: 1,
      added: 0,
    })
  })

  it('matches titles with markup and a separate subtitle', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      reply({
        items: [
          {
            ...work,
            title: ['<i>Analysis</i>'],
            subtitle: ['Energy &amp; matter'],
          },
        ],
      }),
    )
    const source = '@article{id,title={Analysis: Energy \\& Matter}}'
    expect((await enrichFromCrossref(source, lookupWith(request), signal())).added).toBe(3)
  })
})

describe('applying Crossref metadata', () => {
  it('preserves comments, formatting and populated values while filling empty literals', async () => {
    const source =
      '% keep 100%\r\n@article(I, TITLE = "Original",\r\n  year=1999, VOLUME = " ",\r\n)\r\n'
    const result = await enrichFromCrossref(
      source,
      vi.fn().mockResolvedValue({
        year: '2022',
        volume: '17',
        pages: 'S14--S26',
      }),
      signal(),
    )
    expect(result).toMatchObject({ added: 2, updated: 1 })
    expect(result.input).toBe(
      '% keep 100%\r\n@article(I, TITLE = "Original",\r\n  year=1999, VOLUME = {17},\r\n  pages = {S14--S26},\r\n)\r\n',
    )
    expect(parse(result.input).warnings).toEqual([])
  })

  it('skips complete entries, reused journal macros, entries without identifiers and malformed entries', async () => {
    const source = [
      '@book{a,title={A book},year=1990,pages={1--5},volume={1}}',
      '@article{b,title=myTitle,journal=myJournal}',
      '@article{c,author={Nobody}}',
      '@article{d,title={Incomplete}',
    ].join('\n')
    const lookup = vi.fn()
    expect(await enrichFromCrossref(source, lookup, signal())).toMatchObject({
      input: source,
      total: 0,
    })
    expect(lookup).not.toHaveBeenCalled()
  })

  it('reuses matching requests and preserves macro field values', async () => {
    const lookup = vi.fn().mockResolvedValue({ year: '2020', volume: '14', pages: '1--3' })
    const source = '@article{a,title={Test},year=ypub}\n@article{b,title={Test},volume=myvol}'
    const result = await enrichFromCrossref(source, lookup, signal())
    expect(lookup).toHaveBeenCalledTimes(1)
    expect(result).toMatchObject({ added: 4, updated: 2 })
    expect(result.input).toContain('year=ypub,')
    expect(result.input).toContain('volume=myvol,')
  })

  it('filters unsafe field text and falls back to issued date', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      reply({
        issued: { 'date-parts': [[2024]] },
        volume: '{1} # other',
        page: '5% extra text',
      }),
    )
    const result = await enrichFromCrossref(bib, lookupWith(request), signal())
    expect(result.input).toContain('year = {2024},')
    expect(result).toMatchObject({ added: 1, updated: 1 })
  })

  it('retains successful changes and stops querying on 429', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(reply(work))
      .mockResolvedValueOnce(new Response(null, { status: 429 }))
    const later = '@article{b,doi={10.1234/b}}\n@article{c,doi={10.1234/c}}'
    const result = await enrichFromCrossref(bib + '\n' + later, lookupWith(request), signal())
    expect(result.input).toContain(later)
    expect(result).toMatchObject({ added: 3, updated: 1, total: 3, rateLimited: true })
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('reports an unavailable service and preserves the input', async () => {
    const request = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'))
    expect(await enrichFromCrossref(bib, lookupWith(request), signal())).toMatchObject({
      input: bib,
      added: 0,
      failed: 1,
    })
  })

  it('discards pending results on cancellation', async () => {
    const controller = new AbortController()
    const lookup = vi.fn().mockImplementation(async () => {
      controller.abort()
      return { year: '2020' }
    })
    await expect(enrichFromCrossref(bib, lookup, controller.signal)).rejects.toThrow(/abort/i)
  })
})
