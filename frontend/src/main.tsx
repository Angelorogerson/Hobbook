import React from 'react'
import ReactDOM from 'react-dom/client'
// Self-hosted fonts (no requests to Google servers): Inter for UI, Bricolage Grotesque for display.
import '@fontsource-variable/inter'
import '@fontsource-variable/bricolage-grotesque'
import 'maplibre-gl/dist/maplibre-gl.css'
import App from './App.tsx'
import { reportError, reloadForNewVersion } from './utils/reportError'
import { captureInstallPrompt } from './components/layout/InstallHint'
import './index.css'

// Crashes outside React's render (event handlers, timers, promises) reach the operators too.
window.addEventListener('error', (event) => reportError(event.error ?? event.message, { source: 'window' }))
window.addEventListener('unhandledrejection', (event) => reportError(event.reason, { source: 'promise' }))
// Vite: a code file of the old version is gone after a deploy. Reload once instead of crashing.
window.addEventListener('vite:preloadError', (event) => {
  if (reloadForNewVersion()) event.preventDefault()
})

// Keep the browser's install offer for the hint on the start page.
captureInstallPrompt()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
