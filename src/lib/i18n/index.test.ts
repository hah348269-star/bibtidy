import { describe, expect, it } from 'vitest'
import { detectLanguage, dictionaries } from '.'

describe('translations', () => {
  const { en, zh } = dictionaries
  it('has the same keys in English and Simplified Chinese', () => {
    expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort())
  })
  it('localizes counts including English plurals', () => {
    expect(en.entries(1)).toBe('1 entry')
    expect(en.stripped(2)).toBe('2 fields stripped')
    expect(en.warnings(0)).toBe('0 warnings')
    expect(zh.unique(3)).toBe('去重后 3 条')
    expect(zh.warnings(1)).toBe('1 条警告')
  })
})

describe('language detection', () => {
  it.each([
    ['en', 'zh-CN', 'en'],
    ['zh', 'en-US', 'zh'],
    [null, 'zh', 'zh'],
    [null, 'zh-Hant-TW', 'zh'],
    ['fr', 'ZH-CN', 'zh'],
    [null, 'de-DE', 'en'],
    ['', '', 'en'],
  ])('uses saved %s and browser %s to select %s', (saved, browser, expected) => {
    expect(detectLanguage(saved, browser)).toBe(expected)
  })
})
