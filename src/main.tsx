import { useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BookOpen,
  ShieldCheck,
  SlidersHorizontal,
  RotateCcw,
  FileInput,
  FileCheck2,
  FlaskConical,
  Upload,
  Download,
  Copy,
  Check,
  TriangleAlert,
  Trash2,
  ArrowRight,
  CircleCheck,
  Scissors,
} from 'lucide-react'
import { clean, defaults, removable } from './lib/bibtex'
import { sample } from './sample'
import './style.css'

const switches = [
  ['deduplicate', 'Deduplicate entries', 'Match by DOI or title'],
  ['keys', 'Standardize citation keys', 'Author + year + title word'],
  ['protect', 'Protect acronyms', 'Keep uppercase letters in titles'],
  ['format', 'Normalize formatting', '2-space indent and field order'],
] as const

function App() {
  const [input, setInput] = useState(sample)
  const [options, setOptions] = useState(defaults)
  const [drag, setDrag] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const gutter = useRef<HTMLDivElement>(null)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const { output, total, count, stripped, warnings } = useMemo(
    () => clean(input, options),
    [input, options],
  )

  function replace(text: string) {
    setInput(text)
    setError('')
    textarea.current?.scrollTo(0, 0)
  }
  async function upload(f?: File) {
    if (!f) return
    if (!/\.bib$/i.test(f.name)) return setError('Choose a .bib file to import.')
    try {
      replace(await f.text())
    } catch {
      setError('Unable to read this file.')
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(output)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      setError('Clipboard unavailable. Select the output and copy it manually.')
    }
  }
  function download() {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([output], { type: 'text/plain;charset=utf-8' }))
    link.download = 'cleaned.bib'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  return (
    <>
      <header>
        <div className="wrap flex flex-wrap items-center justify-between gap-3">
          <h1 className="flex items-center">
            <span className="brand">
              <BookOpen size={24} />
            </span>
            BibTidy <span className="subtitle">— BibTeX Cleaner &amp; Formatter</span>
          </h1>
          <div className="privacy">
            <ShieldCheck />
            100% Local Processing — Your references never leave your browser
          </div>
        </div>
      </header>
      <main className="wrap">
        <section className="settings">
          <div className="flex justify-between items-center">
            <h2>
              <SlidersHorizontal />
              Cleaning options
            </h2>
            <button className="quiet" onClick={() => setOptions(defaults)}>
              <RotateCcw />
              Reset defaults
            </button>
          </div>
          <div className="fields flex items-center flex-wrap gap-2">
            <strong>Strip fields</strong>
            {removable.map((name) => (
              <label key={name}>
                <input
                  type="checkbox"
                  checked={options.strip.includes(name)}
                  onChange={(e) =>
                    setOptions({
                      ...options,
                      strip: e.target.checked
                        ? [...options.strip, name]
                        : options.strip.filter((n) => n !== name),
                    })
                  }
                />
                {name}
              </label>
            ))}
          </div>
          <div className="switches grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
            {switches.map(([key, label, hint]) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={options[key]}
                  onChange={(e) => setOptions({ ...options, [key]: e.target.checked })}
                />
                <span>
                  {label}
                  <small>{hint}</small>
                </span>
              </label>
            ))}
          </div>
        </section>
        {error && (
          <p role="alert" className="text-red-700 mb-3">
            {error}
          </p>
        )}
        <div className="grid gap-4 lg:grid-cols-2">
          <section
            className={drag ? 'ring-2 ring-blue-500' : ''}
            onDragOver={(e) => {
              e.preventDefault()
              setDrag(true)
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false)
            }}
            onDrop={(e) => {
              e.preventDefault()
              setDrag(false)
              upload(e.dataTransfer.files[0])
            }}
          >
            <div className="toolbar">
              <h2>
                <FileInput />
                Input
              </h2>
              <div className="actions">
                <button className="sample" onClick={() => replace(sample)}>
                  <FlaskConical />
                  Load Sample Dirty BibTeX
                </button>
                <button onClick={() => file.current?.click()}>
                  <Upload />
                  Upload .bib
                </button>
                <input
                  hidden
                  type="file"
                  ref={file}
                  accept=".bib"
                  onChange={(e) => {
                    upload(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </div>
            </div>
            <div className="editor flex">
              <div className="numbers" aria-hidden ref={gutter}>
                {input
                  .split('\n')
                  .map((_, i) => i + 1)
                  .join('\n')}
              </div>
              <textarea
                ref={textarea}
                aria-label="BibTeX input"
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                wrap="off"
                placeholder="Paste BibTeX or drop a .bib file here…"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value)
                  setError('')
                }}
                onScroll={(e) => {
                  if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop
                }}
              />
            </div>
            <footer>
              <span>
                <Upload />
                Drag &amp; drop a .bib file here
              </span>
              <button className="quiet" onClick={() => replace('')}>
                <Trash2 />
                Clear
              </button>
            </footer>
          </section>
          <section>
            <div className="toolbar">
              <h2>
                <FileCheck2 />
                Cleaned output
              </h2>
              <div className="actions">
                <button disabled={!output} onClick={copy}>
                  {copied ? <Check /> : <Copy />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button className="primary" disabled={!output} onClick={download}>
                  <Download />
                  Download .bib
                </button>
              </div>
            </div>
            <pre className="editor output" aria-label="Cleaned BibTeX" tabIndex={0}>
              {output.split('\n').map((line, i) => {
                const [, prefix = '', rest = line] =
                  line.match(/^(@[\w-]+|\s*[\w-]+(?=\s*=))(.*)$/) ?? []
                return (
                  <div key={i}>
                    <i aria-hidden>{i + 1}</i>
                    <b className={prefix.startsWith('@') ? 'entry' : ''}>{prefix}</b>
                    {rest}
                    {'\n'}
                  </div>
                )
              })}
            </pre>
            <footer className="stats" aria-live="polite">
              <span>
                <CircleCheck />
                {total} {total === 1 ? 'entry' : 'entries'} <ArrowRight />
                {count} {options.deduplicate ? 'unique' : 'kept'}
              </span>
              <span>
                <Scissors />
                {stripped} {stripped === 1 ? 'field' : 'fields'} stripped
              </span>
              <span className={warnings.length ? 'warn' : ''}>
                <TriangleAlert />
                {warnings.length} warning{warnings.length === 1 ? '' : 's'}
              </span>
            </footer>
          </section>
        </div>
        <section className="validation">
          <h2>
            {warnings.length ? <TriangleAlert className="warn" /> : <CircleCheck />}Validation
            warnings <span>{warnings.length}</span>
          </h2>
          {warnings.length ? (
            <ul>
              {warnings.map((warning, i) => (
                <li key={i}>{warning}</li>
              ))}
            </ul>
          ) : (
            <p>
              {count
                ? 'All required fields are present.'
                : 'Add references to check required fields.'}
            </p>
          )}
        </section>
      </main>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
