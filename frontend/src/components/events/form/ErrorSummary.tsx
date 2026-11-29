import { AlertTriangle } from 'lucide-react'
import { FIELD_LINKS } from './formLogic'
import type { Errors } from './fields'

/** Error summary with links to the fields (WCAG 3.3.1). `onOpenMore` unfolds "Mehr Optionen" first. */
export default function ErrorSummary({ errors, onOpenMore }: { errors: Errors; onOpenMore: () => void }) {
  if (!Object.keys(errors).length) return null
  return (
    <div className="notice notice-danger error-summary" role="alert">
      <AlertTriangle size={18} aria-hidden="true" />
      <div>
        <p>Bitte prüfe die markierten Felder.</p>
        <ul>
          {Object.keys(errors)
            .filter((k) => FIELD_LINKS[k])
            .map((k) => (
              <li key={k}>
                <a
                  href={`#${FIELD_LINKS[k].id}`}
                  onClick={(e) => {
                    e.preventDefault()
                    if (k === 'description' || k === 'bring') onOpenMore()
                    setTimeout(() => document.getElementById(FIELD_LINKS[k].id)?.focus(), 0)
                  }}
                >
                  {FIELD_LINKS[k].label}
                </a>
              </li>
            ))}
        </ul>
      </div>
    </div>
  )
}
