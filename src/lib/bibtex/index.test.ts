import { describe, expect, it } from 'vitest'
import { clean, defaults, protectTitle, removable } from '.'

describe('BibTeX syntax', () => {
  it('respects nested groups, quotes, escapes, commas and parentheses', () => {
    const source = String.raw`@Book(Key, TITLE="A \"quote\", {a {nested, group}}",year=2020,author={A. Lee})`
    const result = clean(source)
    expect(result.output).toContain(String.raw`title = "A \"quote\", {a {nested, group}}",`)
    expect(result.warnings).toEqual([])
    expect(result.count).toBe(1)
  })
  it('keeps macros, comments, concatenation and preambles', () => {
    const prefix = '@string{j = "A"}\n@preamble{"B"}\n@comment{C}\n% @misc{x}'
    const result = clean(prefix + '\n@misc{k,title=j # " test"}')
    expect(result.output).toContain(prefix)
    expect(result.output).toContain('j # " test"')
    expect(result.count).toBe(1)
  })
  it.each([
    ['@book{k,author={Oops}', { kind: 'unclosed', type: 'book' }],
    ['@misc{k,broken}', { kind: 'malformed', type: 'misc', key: 'k' }],
  ] as const)('preserves malformed input %s', (source, warning) => {
    expect(clean(source)).toMatchObject({ output: source, warnings: [warning] })
  })
  it('retains layout when formatting is disabled', () => {
    const source = '@Book(K, Year=2020, Title = {Fish})'
    expect(clean(source, { ...defaults, format: false }).output).toBe(source)
  })
  it('formats and sorts fields', () => {
    expect(clean('@Book(K, Year=2020, Title = {Fish})').output).toBe(
      '@book{K,\n  title = {Fish},\n  year = 2020,\n}',
    )
  })
})

describe('cleaning', () => {
  it('redirects crossrefs when the referenced record is merged and renamed', () => {
    const result = clean(
      '@inbook{chapter,crossref="dup"}@book{first,author={Lee},title={Algebra},year=2020}@book{dup,title={Algebra}}',
    )
    expect(result.output).toContain('crossref = {lee2020algebra},')
    expect(result.count).toBe(2)
  })
  const input =
    '@misc{x,doi={https://doi.org/10.1/Ab},title={Café: AI},note={n}}' +
    '@misc{y,doi="DOI: 10.1/ab",title={Other}}@misc{z,title={Cafe {AI}!}}'
  it('compares normalized DOIs and titles before stripping', () => {
    expect(clean(input, { ...defaults, strip: removable })).toMatchObject({
      total: 3,
      count: 1,
      stripped: 2,
    })
    expect(clean(input).output).toContain('https://doi.org/')
  })
  it('can keep duplicates and all fields', () => {
    expect(clean(input, { ...defaults, deduplicate: false, strip: [] })).toMatchObject({
      count: 3,
      stripped: 0,
    })
  })
  it('does not merge empty identifiers and checks article-only requirements', () => {
    expect(clean('@article{x,year={ }}@book{y,author="Lee"}').warnings).toEqual([
      { kind: 'missing', key: 'x', fields: ['author', 'title', 'year', 'journal'] },
      { kind: 'missing', key: 'y', fields: ['title', 'year'] },
    ])
  })
  it('suffixes both colliding keys, skipping leading articles and folding accents', () => {
    const source =
      '@book{a,author={García, A and Li, J},year=2022,title={The River Delta}}' +
      '@book{b,author="A Garcia",year=2022,title="A River Walk"}'
    const output = clean(source).output
    expect(output).toContain('@book{garcia2022rivera,')
    expect(output).toContain('@book{garcia2022riverb,')
    expect(clean(output).output).toBe(output)
    expect(clean(source, { ...defaults, keys: false }).output).toContain('@book{a,')
  })
  it.each([
    ['{AI and {DNA} in CO2 at IEEE}', '{{AI} and {DNA} in {CO2} at {IEEE}}'],
    ['"AI {IEEE and DNA}"', '"{AI} {IEEE and DNA}"'],
    ['{{AI}}', '{{AI}}'],
  ])('protects acronyms once in %s', (source, expected) => {
    expect(protectTitle(source)).toBe(expected)
    expect(protectTitle(expected)).toBe(expected)
  })
  it('limits protection to titles and allows disabling it', () => {
    const source = '@misc{k,title={AI},author={IEEE}}'
    expect(clean(source).output).toContain('author = {IEEE},')
    expect(clean(source, { ...defaults, protect: false }).output).toContain('title = {AI},')
  })
})
