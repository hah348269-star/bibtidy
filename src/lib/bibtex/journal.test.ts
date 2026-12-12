import { describe, expect, it } from 'vitest'
import { clean, defaults } from '.'
import { abbreviateJournal, abbreviateJournalField } from './journal'
import journals from './journals.json'

describe('local ISO 4 lookup', () => {
  it.each([
    ['Journal of the American Chemical Society', 'J. Am. Chem. Soc.'],
    ['Chemical Engineering Journal', 'Chem. Eng. J.'],
    ['aDvAnCeD mAtErIaLs', 'Adv. Mater.'],
    [' Nature   Communications.  ', 'Nat. Commun.'],
    ['Journal of Biological Chemistry', 'J. Biol. Chem.'],
    ['The New England Journal of Medicine', 'N. Engl. J. Med.'],
    [
      'IEEE Transactions on Pattern Analysis and Machine Intelligence',
      'IEEE Trans. Pattern Anal. Mach. Intell.',
    ],
    ['ACM Computing Surveys', 'ACM Comput. Surv.'],
    ['Journal of Machine Learning Research', 'J. Mach. Learn. Res.'],
    ['Industrial & Engineering Chemistry Research', 'Ind. Eng. Chem. Res.'],
    ['Industrial and Engineering Chemistry Research', 'Ind. Eng. Chem. Res.'],
    ['Angewandte Chemie, International Edition', 'Angew. Chem. Int. Ed.'],
    ['IEEE/ACM Transactions on Networking', 'IEEE/ACM Trans. Netw.'],
  ])('shortens %s', (name, expected) => {
    expect(abbreviateJournal(name, journals)).toBe(expected)
  })

  it.each([
    'J. Am. Chem. Soc.',
    '  nat. med. ',
    'Nat Commun',
    'Unknown: Journal of Widgets!',
    'Nature',
    'Science',
    'constructor',
    '',
  ])('preserves %s exactly', (name) => {
    expect(abbreviateJournal(name, journals)).toBe(name)
  })

  it('matches every bundled key and never abbreviates a result twice', () => {
    const entries = Object.entries(journals)
    expect(entries.length).toBeGreaterThan(300)
    const invalid = entries.filter(
      ([name, abbr]) =>
        !abbr.trim() ||
        name === abbr ||
        abbreviateJournal(name, journals) !== abbr ||
        abbreviateJournal(abbr, journals) !== abbr,
    )
    expect(invalid).toEqual([])
  })

  it.each([
    'natureMedicine',
    '{Nature} # {Medicine}',
    '"Nature" # "Medicine"',
    '{\\Nature Medicine}',
    '{{Unknown Journal}}',
    '"Nat. Med."',
  ])('keeps nonliteral or unmatched field %s intact', (raw) => {
    expect(abbreviateJournalField(raw, journals)).toBe(raw)
  })
})

describe('journal fields in cleaned entries', () => {
  it('accepts journaltitle as an article journal and preserves quoted field syntax', () => {
    const source =
      '@article{a,author={Wei},title={Nature Medicine},year=2020,JOURNALTITLE="Nature Medicine"}'
    expect(clean(source)).toMatchObject({
      abbreviated: 0,
      warnings: [],
      output: expect.stringContaining('journaltitle = "Nature Medicine"'),
    })
    const result = clean(source, { ...defaults, format: false, keys: false }, journals)
    expect(result.output).toBe(source.replace('"Nature Medicine"', '"Nat. Med."'))
    expect(result.abbreviated).toBe(1)
  })

  it('counts only changed fields in retained entries and leaves other fields alone', () => {
    const source = String.raw`@article{a,journal={{ACS} Applied Materials \& Interfaces},doi={10.1/x}}
@article{b,journal={Nature Medicine},doi={10.1/x}}
@misc{c,journaltitle="Advanced Materials",booktitle={Nature Medicine}}
@misc{d,journal={Nat. Med.}}
@misc{e,journal={Unknown Journal}}`
    const result = clean(source, defaults, journals)
    expect(result).toMatchObject({ count: 4, abbreviated: 2 })
    expect(result.output).toContain('journal = {ACS Appl. Mater. Interfaces}')
    expect(result.output).toContain('journaltitle = "Adv. Mater."')
    expect(result.output).toContain('booktitle = {Nature Medicine}')
    expect(clean(result.output, defaults, journals)).toMatchObject({
      output: result.output,
      abbreviated: 0,
    })
    expect(
      clean(source, { ...defaults, strip: ['journal', 'journaltitle'] }, journals).abbreviated,
    ).toBe(0)
  })
})
