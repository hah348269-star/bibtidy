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

import { LanguageProvider, useLanguage } from './lib/i18n/context'

const switches = ['deduplicate', 'keys', 'protect', 'format'] as const

function App() {
  const { language, selectLanguage, t } = useLanguage()
  const [input, setInput] = useState(sample)
  const [options, setOptions] = useState(defaults)
  const [drag, setDrag] = useState(false)
  const [error, setError] = useState<'invalidFile' | 'readError' | 'clipboardError' | null>(null)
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
    setError(null)
    textarea.current?.scrollTo(0, 0)
  }
  async function upload(f?: File) {
    if (!f) return
    if (!/\.bib$/i.test(f.name)) return setError('invalidFile')
    try {
      replace(await f.text())
    } catch {
      setError('readError')
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(output)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      setError('clipboardError')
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
        <div className="wrap header-content">
          <h1 className="flex items-center">
            <span className="brand">
              <BookOpen size={24} />
            </span>
            BibTidy <span className="subtitle">— {t.subtitle}</span>
          </h1>
          <div className="privacy">
            <ShieldCheck />
            {t.privacy}
          </div>
          <div className="languages" role="group" aria-label={t.language}>
            <button lang="en" aria-pressed={language === 'en'} onClick={() => selectLanguage('en')}>
              EN
            </button>
            <span aria-hidden="true">/</span>
            <button lang="zh" aria-pressed={language === 'zh'} onClick={() => selectLanguage('zh')}>
              中文
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <section className="settings">
          <div className="flex justify-between items-center">
            <h2>
              <SlidersHorizontal />
              {t.options}
            </h2>
            <button className="quiet" onClick={() => setOptions(defaults)}>
              <RotateCcw />
              {t.reset}
            </button>
          </div>
          <div className="fields flex items-center flex-wrap gap-2">
            <strong>{t.strip}</strong>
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
            {switches.map((key) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={options[key]}
                  onChange={(e) => setOptions({ ...options, [key]: e.target.checked })}
                />
                <span>
                  {t[key]}
                  <small>{t[`${key}Hint`]}</small>
                </span>
              </label>
            ))}
          </div>
        </section>
        {error && (
          <p role="alert" className="text-red-700 mb-3">
            {t[error]}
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
                {t.input}
              </h2>
              <div className="actions">
                <button className="sample" onClick={() => replace(sample)}>
                  <FlaskConical />
                  {t.sample}
                </button>
                <button onClick={() => file.current?.click()}>
                  <Upload />
                  {t.upload}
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
                aria-label={t.inputLabel}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                wrap="off"
                placeholder={t.placeholder}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value)
                  setError(null)
                }}
                onScroll={(e) => {
                  if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop
                }}
              />
            </div>
            <footer>
              <span>
                <Upload />
                {t.drop}
              </span>
              <button className="quiet" onClick={() => replace('')}>
                <Trash2 />
                {t.clear}
              </button>
            </footer>
          </section>
          <section>
            <div className="toolbar">
              <h2>
                <FileCheck2 />
                {t.output}
              </h2>
              <div className="actions">
                <button disabled={!output} onClick={copy}>
                  {copied ? <Check /> : <Copy />}
                  {copied ? t.copied : t.copy}
                </button>
                <button className="primary" disabled={!output} onClick={download}>
                  <Download />
                  {t.download}
                </button>
              </div>
            </div>
            <pre className="editor output" aria-label={t.outputLabel} tabIndex={0}>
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
                {t.entries(total)} <ArrowRight />
                {options.deduplicate ? t.unique(count) : t.kept(count)}
              </span>
              <span>
                <Scissors />
                {t.stripped(stripped)}
              </span>
              <span className={warnings.length ? 'warn' : ''}>
                <TriangleAlert />
                {t.warnings(warnings.length)}
              </span>
            </footer>
          </section>
        </div>
        <section className="validation">
          <h2>
            {warnings.length ? <TriangleAlert className="warn" /> : <CircleCheck />}
            {t.validation} <span>{warnings.length}</span>
          </h2>
          {warnings.length ? (
            <ul>
              {warnings.map((warning, i) => (
                <li key={i}>
                  {warning.kind === 'missing' ? (
                    <>
                      <code>{warning.key || t.noKey}</code> — {t.missing}{' '}
                      <code>{warning.fields.join(t.separator)}</code>
                    </>
                  ) : (
                    <>
                      <code>
                        @{warning.type}
                        {warning.kind === 'malformed' && ' ' + warning.key}
                      </code>{' '}
                      — {t[warning.kind]}
                    </>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p>{count ? t.valid : t.empty}</p>
          )}
        </section>
      </main>
    </>
  )
}
createRoot(document.getElementById('root')!).render(
  <LanguageProvider>
    <App />
  </LanguageProvider>,
)
