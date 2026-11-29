import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Bug, Check, Trash2, Undo2 } from 'lucide-react'
import { EmptyState } from '@/components/ui/DataPieces'
import { deleteErrorReport, listErrorReports, updateErrorReport, type ErrorReportItem, type ErrorStatus } from '@/api/errorApi'
import { apiError } from '@/api/axiosInstance'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Presence } from '@/hooks/usePresence'
import { useToast } from '@/components/ui/Toast'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatDateTime } from '@/utils/format'
import AdminNav from './AdminNav'
import './admin.css'

const STATUS_TEXT: Record<ErrorStatus, string> = { open: 'Offen', resolved: 'Erledigt' }

/** /admin/fehler: crashes in the app and server errors, grouped with a count. */
export default function AdminErrorsPage() {
  usePageTitle('Fehler · Moderation')
  const [status, setStatus] = useState<ErrorStatus>('open')
  const [items, setItems] = useState<ErrorReportItem[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<ErrorReportItem | null>(null)
  const toast = useToast()

  const load = useCallback(() => {
    setItems(null)
    setLoadError('')
    setActionError('')
    let active = true
    listErrorReports(status)
      .then((list) => {
        if (active) setItems(list)
      })
      .catch((err) => {
        if (active) setLoadError(apiError(err, 'Die Fehler konnten nicht geladen werden.').message)
      })
    return () => {
      active = false
    }
  }, [status])

  useEffect(load, [load])

  const remove = (id: string) => setItems((list) => (list ? list.filter((e) => e._id !== id) : list))

  const move = async (e: ErrorReportItem, resolved: boolean) => {
    setBusy(e._id)
    setActionError('')
    try {
      await updateErrorReport(e._id, resolved)
      remove(e._id)
      toast(resolved ? 'Als erledigt markiert' : 'Wieder geöffnet')
    } catch (err) {
      setActionError(apiError(err).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="page admin">
      <div className="page-head">
        <h1 className="page-title">Moderation</h1>
      </div>
      <AdminNav />

      <div className="admin-filter" role="group" aria-label="Status">
        {(['open', 'resolved'] as ErrorStatus[]).map((s) => (
          <button key={s} type="button" className={`chip${status === s ? ' is-on' : ''}`} aria-pressed={status === s} onClick={() => setStatus(s)}>
            {STATUS_TEXT[s]}
          </button>
        ))}
      </div>

      {loadError && (
        <div className="notice notice-danger" role="alert">
          <AlertTriangle size={18} aria-hidden="true" />
          <div className="notice-body">
            <p>{loadError}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={load}>
              Erneut versuchen
            </button>
          </div>
        </div>
      )}
      {actionError && (
        <p className="notice notice-danger" role="alert">
          <AlertTriangle size={18} aria-hidden="true" />
          {actionError}
        </p>
      )}
      {!items && !loadError && <LoadingSpinner />}
      {items && items.length === 0 && (
        <EmptyState icon={<Bug size={24} aria-hidden="true" />} title={status === 'open' ? 'Keine offenen Fehler.' : 'Noch keine erledigten Fehler.'}>
          {status === 'open' ? 'Abstürze in der App und Serverfehler erscheinen hier.' : undefined}
        </EmptyState>
      )}

      <ul className="admin-list">
        {items?.map((e) => (
          <li key={e._id} className="card admin-item">
            <div className="admin-item-head">
              <span className={`badge ${e.source === 'server' ? 'badge-cancelled' : 'badge-neutral'}`}>{e.source === 'server' ? 'Server' : 'App'}</span>
              <span className="admin-meta">{e.count === 1 ? '1-mal' : `${e.count}-mal`}</span>
            </div>
            <p className="admin-error-message">{e.message}</p>
            <p className="admin-meta admin-error-meta">
              {e.path && (
                <>
                  Pfad: <code>{e.path}</code> ·{' '}
                </>
              )}
              Zuerst: {formatDateTime(e.firstSeen)} · Zuletzt: {formatDateTime(e.lastSeen)}
              {e.release && <> · Version: {e.release}</>}
            </p>
            {(e.stack || e.userAgent) && (
              <details className="admin-error-details">
                <summary>Details</summary>
                {e.userAgent && <p className="admin-meta">Browser: {e.userAgent}</p>}
                {e.stack && <pre className="admin-error-stack">{e.stack}</pre>}
              </details>
            )}
            <div className="admin-actions">
              {!e.resolved ? (
                <button type="button" className="btn btn-secondary btn-sm" disabled={busy === e._id} onClick={() => move(e, true)}>
                  <Check size={14} aria-hidden="true" /> Erledigt
                </button>
              ) : (
                <button type="button" className="btn btn-secondary btn-sm" disabled={busy === e._id} onClick={() => move(e, false)}>
                  <Undo2 size={14} aria-hidden="true" /> Wieder öffnen
                </button>
              )}
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy === e._id} onClick={() => setDeleting(e)}>
                <Trash2 size={14} aria-hidden="true" /> Löschen
              </button>
            </div>
          </li>
        ))}
      </ul>

      <Presence show={!!deleting}>
        {deleting && (
          <ConfirmDialog
            title="Fehler löschen?"
            confirmLabel="Endgültig löschen"
            onClose={() => setDeleting(null)}
            onConfirm={async () => {
              const e = deleting
              try {
                await deleteErrorReport(e._id)
                remove(e._id)
                toast('Fehler gelöscht')
              } catch (err) {
                setActionError(apiError(err).message)
              }
              setDeleting(null)
            }}
          >
            <p>Der Eintrag „{deleting.message.slice(0, 80)}“ wird gelöscht. Tritt der Fehler wieder auf, erscheint er neu.</p>
          </ConfirmDialog>
        )}
      </Presence>
    </div>
  )
}
