import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { CopyPlus, Pencil, Printer, Settings2, XCircle } from 'lucide-react'
import type { SportEvent } from '@/api/eventApi'
import { duplicateEventPath } from '@/components/events/DuplicateEventButton'
import './detail.css'

export interface ManageRules {
  /** Host or admin of this event. */
  canManage: boolean
  /** Open or full (not cancelled, not over). */
  isActive: boolean
  /** A game of a Stammspiel. */
  isSeries: boolean
}

type ActionKey = 'edit' | 'again' | 'poster' | 'cancel'

/** Which host actions this viewer gets (the same rules the page had before the menu). */
export function manageActions({ canManage, isActive, isSeries }: ManageRules): ActionKey[] {
  if (!canManage) return []
  const out: ActionKey[] = []
  if (isActive) out.push('edit')
  if (!isSeries) out.push('again')
  if (isActive) out.push('poster')
  if (isActive) out.push('cancel')
  return out
}

interface Props extends ManageRules {
  event: SportEvent
  /** Phone layout: one collapsed "Verwalten" menu instead of the visible group. */
  compact: boolean
  onCancel: () => void
}

/**
 * Host actions on the event page: Bearbeiten, Nochmal veranstalten, Aushang drucken, Absagen.
 *
 * Desktop (wider than 860px, which includes Playwright's "Desktop Chrome" project at 1280px)
 * shows them directly as a labelled group in the side card: there is room, and the actions
 * keep their plain link/button roles ("Bearbeiten", "Aushang drucken", … are clicked by the
 * E2E specs without opening anything). Phones get a single "Verwalten" button that opens a
 * small anchored menu (menu/menuitem roles, arrow keys, Escape closes, focus returns).
 */
export default function ManageMenu({ event, compact, onCancel, ...rules }: Props) {
  const actions = manageActions(rules)
  if (!actions.length) return null
  return compact ? (
    <CompactMenu event={event} actions={actions} onCancel={onCancel} />
  ) : (
    <InlineActions event={event} actions={actions} onCancel={onCancel} />
  )
}

interface PartProps {
  event: SportEvent
  actions: ActionKey[]
  onCancel: () => void
}

function InlineActions({ event, actions, onCancel }: PartProps) {
  const labelId = useId()
  return (
    <div className="manage-group" role="group" aria-labelledby={labelId}>
      <p id={labelId} className="manage-group-label">
        Verwalten
      </p>
      <div className="manage-group-grid">
        {actions.includes('edit') && (
          <Link to={`/events/${event._id}/bearbeiten`} className="btn btn-secondary btn-block">
            <Pencil size={16} aria-hidden="true" /> Bearbeiten
          </Link>
        )}
        {actions.includes('poster') && (
          <Link to={`/events/${event._id}/aushang`} className="btn btn-secondary btn-block">
            <Printer size={16} aria-hidden="true" /> Aushang drucken
          </Link>
        )}
        {actions.includes('again') && (
          <Link to={duplicateEventPath(event._id)} className="btn btn-secondary btn-block manage-wide">
            <CopyPlus size={16} aria-hidden="true" /> Nochmal veranstalten
          </Link>
        )}
        {actions.includes('cancel') && (
          <button type="button" className="btn btn-danger btn-block manage-wide" onClick={onCancel}>
            <XCircle size={16} aria-hidden="true" /> Absagen
          </button>
        )}
      </div>
    </div>
  )
}

function CompactMenu({ event, actions, onCancel }: PartProps) {
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const wrapRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const items = () => Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') || [])
  const close = (returnFocus = true) => {
    setOpen(false)
    if (returnFocus) buttonRef.current?.focus()
  }

  // Focus the first entry when the menu opens.
  useEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
  }, [open])

  // A tap or click anywhere else closes the menu (focus stays where the user went).
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const onMenuKey = (e: ReactKeyboardEvent) => {
    const list = items()
    const at = list.indexOf(document.activeElement as HTMLElement)
    const move = (i: number) => {
      e.preventDefault()
      list[(i + list.length) % list.length]?.focus()
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
    } else if (e.key === 'ArrowDown') move(at + 1)
    else if (e.key === 'ArrowUp') move(at - 1)
    else if (e.key === 'Home') move(0)
    else if (e.key === 'End') move(list.length - 1)
    else if (e.key === 'Tab') close(false)
  }

  const onButtonKey = (e: ReactKeyboardEvent) => {
    if (e.key === 'ArrowDown' && !open) {
      e.preventDefault()
      setOpen(true)
    } else if (e.key === 'Escape' && open) {
      e.preventDefault()
      close()
    }
  }

  return (
    <div className="manage-menu" ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        className="btn btn-secondary btn-block"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onButtonKey}
      >
        <Settings2 size={16} aria-hidden="true" /> Verwalten
      </button>
      {open && (
        <div id={menuId} ref={menuRef} className="manage-menu-list" role="menu" aria-label="Verwalten" onKeyDown={onMenuKey}>
          {actions.includes('edit') && (
            <Link role="menuitem" tabIndex={-1} to={`/events/${event._id}/bearbeiten`} className="manage-menu-item">
              <Pencil size={16} aria-hidden="true" /> Bearbeiten
            </Link>
          )}
          {actions.includes('again') && (
            <Link role="menuitem" tabIndex={-1} to={duplicateEventPath(event._id)} className="manage-menu-item">
              <CopyPlus size={16} aria-hidden="true" /> Nochmal veranstalten
            </Link>
          )}
          {actions.includes('poster') && (
            <Link role="menuitem" tabIndex={-1} to={`/events/${event._id}/aushang`} className="manage-menu-item">
              <Printer size={16} aria-hidden="true" /> Aushang drucken
            </Link>
          )}
          {actions.includes('cancel') && (
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="manage-menu-item is-danger"
              onClick={() => {
                // Back on the button first: the dialog returns focus there when it closes.
                close()
                onCancel()
              }}
            >
              <XCircle size={16} aria-hidden="true" /> Absagen
            </button>
          )}
        </div>
      )}
    </div>
  )
}
