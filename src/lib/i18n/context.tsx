import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { detectLanguage, dictionaries, type Language } from '.'

const storageKey = 'bibtidy.language'
const LanguageContext = createContext<{
  language: Language
  selectLanguage: (language: Language) => void
} | null>(null)

function initialLanguage() {
  let saved = null
  try {
    saved = localStorage.getItem(storageKey)
  } catch {
    // Browser privacy settings can disable storage.
  }
  return detectLanguage(saved, navigator.language)
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState(initialLanguage)

  function selectLanguage(next: Language) {
    setLanguage(next)
    try {
      localStorage.setItem(storageKey, next)
    } catch {
      // The selection still applies to this session.
    }
  }

  useEffect(() => {
    document.documentElement.lang = language
    document.title = 'BibTidy — ' + dictionaries[language].subtitle
  }, [language])

  return (
    <LanguageContext.Provider value={{ language, selectLanguage }}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const context = useContext(LanguageContext)
  if (!context) throw new Error('useLanguage requires LanguageProvider')
  return { ...context, t: dictionaries[context.language] }
}
