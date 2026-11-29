import axios from 'axios'
import { sendErrorReport } from '@/api/errorApi'

export type ReportSource = 'boundary' | 'window' | 'promise'

const MAX_PER_LOAD = 10
const RELOAD_KEY = 'hobbook:chunk-reload'
/** After an automatic reload, don't reload again for this long (never a loop). */
const RELOAD_GUARD_MS = 5 * 60 * 1000

let sent = 0
const seen = new Set<string>()

export const RELEASE: string = (import.meta.env.VITE_RELEASE as string | undefined) || import.meta.env.MODE || ''

/** Test hook: forget what was reported in this "page load". */
export function resetErrorReports() {
  sent = 0
  seen.clear()
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message || error.name || 'Error'
  if (typeof error === 'string') return error
  if (error && typeof error === 'object' && 'message' in error && typeof (error as { message: unknown }).message === 'string') {
    return (error as { message: string }).message
  }
  try {
    return JSON.stringify(error) ?? String(error)
  } catch {
    return String(error)
  }
}

const NOISE = [/ResizeObserver loop/i, /^Script error\.?$/i]

const CHUNK = [
  /Failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /Importing a module script failed/i,
  /Loading (CSS )?chunk [\w-]+ failed/i,
  /ChunkLoadError/i,
  /Unable to preload CSS/i,
]

export function isChunkLoadError(error: unknown): boolean {
  const msg = messageOf(error)
  return CHUNK.some((re) => re.test(msg)) || (error instanceof Error && error.name === 'ChunkLoadError')
}

/** Aborted requests, axios client errors and network drops are not bugs in the app. */
export function isIgnorable(error: unknown): boolean {
  if (axios.isCancel(error)) return true
  if (axios.isAxiosError(error)) {
    if (error.code === 'ERR_CANCELED' || error.code === 'ECONNABORTED') return true
    const status = error.response?.status
    // No response: offline or the API is asleep. 4xx: handled by the page.
    if (!status || status < 500) return true
  }
  if (error && typeof error === 'object' && 'name' in error) {
    const name = (error as { name: unknown }).name
    if (name === 'AbortError' || name === 'CanceledError') return true
  }
  const msg = messageOf(error)
  return NOISE.some((re) => re.test(msg)) || /\b(aborted|canceled|cancelled)\b/i.test(msg)
}

/**
 * After a deploy, old pages ask for code files that no longer exist. Reload once
 * to get the new version. Returns true if a reload was started.
 */
export function reloadForNewVersion(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0)
    if (last && Date.now() - last < RELOAD_GUARD_MS) return false
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
  } catch {
    // Without sessionStorage we cannot guard against a loop: don't reload.
    return false
  }
  window.location.reload()
  return true
}

/**
 * Report an error to the operators. Never throws, never loops: identical messages
 * once per page load, at most 10 reports per page load, failures of the report ignored.
 */
export function reportError(error: unknown, options: { source?: ReportSource } = {}): void {
  try {
    if (isIgnorable(error)) return
    if (isChunkLoadError(error)) {
      if (reloadForNewVersion()) return
    }
    const message = messageOf(error).trim().slice(0, 500) || 'Unbekannter Fehler'
    // A boundary crash is usually also seen by the window listener: same message, one report.
    if (seen.has(message) || sent >= MAX_PER_LOAD) return
    seen.add(message)
    sent += 1

    const stack = error instanceof Error && typeof error.stack === 'string' ? error.stack.slice(0, 4000) : undefined
    const path = (typeof window !== 'undefined' && window.location.pathname) || '/'
    sendErrorReport({
      message: options.source && options.source !== 'boundary' ? `[${options.source}] ${message}`.slice(0, 500) : message,
      ...(stack && { stack }),
      path: path.startsWith('/') ? path.slice(0, 200) : '/',
      ...(RELEASE && { release: RELEASE.slice(0, 60) }),
    }).catch(() => {})
  } catch {
    // Reporting must never cause another error.
  }
}
