export type Field = { name: string; prefix: string; value: string; end: string }
export type Entry = {
  type: string
  key: string
  open: string
  tail: string
  fields: Field[]
}

export type Warning =
  | { kind: 'missing'; key: string; fields: string[] }
  | { kind: 'unclosed'; type: string }
  | { kind: 'malformed'; type: string; key: string }

export function parse(source: string) {
  const blocks: (Entry | string)[] = []
  const warnings: Warning[] = []
  const start = /%[^\n]*|@([\w-]+)\s*([{(])/g
  let cursor = 0
  for (let match; (match = start.exec(source));) {
    if (!match[1]) continue
    const type = match[1].toLowerCase()
    const close = match[2] === '(' ? ')' : '}'
    const parts: string[] = []
    let from = start.lastIndex
    let depth = 0
    let quoted = false
    let i = from
    // Only delimit fields outside both quoted strings and nested groups.
    for (; i < source.length; i++) {
      const c = source[i]
      if (c === '\\') {
        i++
        continue
      }
      if (c === '{') depth++
      else if (depth && c === '}') depth--
      else if (!depth && c === '"') quoted = !quoted
      else if (!depth && !quoted && (c === ',' || c === close)) {
        parts.push(source.slice(from, i))
        from = i + 1
        if (c === close) break
      }
    }
    if (i >= source.length) {
      warnings.push({ kind: 'unclosed', type })
      break
    }
    start.lastIndex = i + 1
    if (['string', 'preamble', 'comment'].includes(type)) continue
    const key = parts.shift()!.trim()
    const fields: Field[] = []
    let tail = close
    for (const [index, part] of parts.entries()) {
      if (!part.trim() && index === parts.length - 1) {
        tail = part + close
        break
      }
      const field = part.match(/^(\s*([^\s=,]+)\s*=\s*)([\s\S]+?)(\s*)$/)
      if (!field) {
        warnings.push({ kind: 'malformed', type, key })
        tail = ''
        break
      }
      fields.push({
        name: field[2].toLowerCase(),
        prefix: field[1],
        value: field[3],
        end: field[4] + (index < parts.length - 1 ? ',' : ''),
      })
    }
    if (!tail) continue
    const before = source.slice(cursor, match.index).trim()
    if (before) blocks.push(before)
    blocks.push({ type, key, open: match[0], fields, tail })
    cursor = i + 1
  }
  const rest = source.slice(cursor).trim()
  if (rest) blocks.push(rest)
  return { blocks, warnings }
}
