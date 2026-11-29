import { useEffect, useState } from 'react'
import { Smartphone } from 'lucide-react'
import './InstallHint.css'

/** The browser's install offer (Chrome, Edge, Samsung Internet). Not in the TS DOM lib. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export const INSTALL_DISMISSED_KEY = 'hobbook:install-hint-dismissed'
const PROMPT_EVENT = 'hobbook:install-prompt'

let deferred: InstallPromptEvent | null = null

/**
 * Call once at start-up: the browser fires `beforeinstallprompt` early, often
 * before the start page is shown. We keep it for the "Installieren" button.
 */
export function captureInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferred = event as InstallPromptEvent
    window.dispatchEvent(new Event(PROMPT_EVENT))
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    window.dispatchEvent(new Event(PROMPT_EVENT))
  })
}

const media = (query: string) => {
  try {
    return !!window.matchMedia?.(query)?.matches
  } catch {
    return false
  }
}

function isInstalled() {
  return media('(display-mode: standalone)') || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

function isPhone() {
  return media('(pointer: coarse)') || media('(max-width: 640px)')
}

function isIos() {
  const ua = navigator.userAgent || ''
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

function wasDismissed() {
  try {
    return localStorage.getItem(INSTALL_DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

/** Small, quiet card on the start page: put Hobbook on the home screen. Phones only. */
export default function InstallHint() {
  const [visible, setVisible] = useState(() => isPhone() && !isInstalled() && !wasDismissed())
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(deferred)

  useEffect(() => {
    const update = () => {
      setPrompt(deferred)
      if (isInstalled()) setVisible(false)
    }
    window.addEventListener(PROMPT_EVENT, update)
    return () => window.removeEventListener(PROMPT_EVENT, update)
  }, [])

  if (!visible) return null

  const dismiss = () => {
    try {
      localStorage.setItem(INSTALL_DISMISSED_KEY, '1')
    } catch {
      // Private mode: hide it for now anyway.
    }
    setVisible(false)
  }

  const install = async () => {
    if (!prompt) return
    try {
      await prompt.prompt()
      const choice = await prompt.userChoice
      deferred = null
      setPrompt(null)
      if (choice.outcome === 'accepted') setVisible(false)
    } catch {
      // The offer can only be used once; nothing else to do.
    }
  }

  const how = prompt
    ? 'Dann hast du deine Spiele mit einem Tipp vom Home-Bildschirm aus im Blick.'
    : isIos()
      ? 'Tippe in Safari auf „Teilen“ und dann auf „Zum Home-Bildschirm“.'
      : 'Öffne das Menü deines Browsers und wähle „App installieren“ oder „Zum Startbildschirm hinzufügen“.'

  return (
    <aside className="install-hint card" aria-labelledby="install-hint-title">
      <span className="install-hint-icon" aria-hidden="true">
        <Smartphone size={18} />
      </span>
      <div className="install-hint-body">
        <p id="install-hint-title" className="install-hint-title">
          Hobbook auf deinen Home-Bildschirm
        </p>
        <p className="install-hint-text">{how}</p>
        <div className="install-hint-actions">
          {prompt && (
            <button type="button" className="btn btn-primary btn-sm" onClick={install}>
              Installieren
            </button>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={dismiss}>
            Nicht jetzt
          </button>
        </div>
      </div>
    </aside>
  )
}
