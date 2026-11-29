import { CopyPlus, Info, X } from 'lucide-react'

/** "Nochmal veranstalten": which event the form copies, or that the template failed to load. */
export default function CopyNotice({ copy, onDismiss }: { copy: { title: string } | 'failed' | null; onDismiss: () => void }) {
  if (!copy) return null
  if (copy === 'failed') {
    return (
      <p className="notice notice-warning" role="status">
        <Info size={18} aria-hidden="true" />
        Die Vorlage konnte nicht geladen werden. Du startest mit einem leeren Formular.
      </p>
    )
  }
  return (
    <div className="notice notice-info copy-hint" role="status">
      <CopyPlus size={18} aria-hidden="true" />
      <p>Kopie von „{copy.title}“ – prüfe Datum und Uhrzeit.</p>
      <button type="button" className="btn btn-ghost btn-sm btn-icon" aria-label="Hinweis schließen" onClick={onDismiss}>
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  )
}
