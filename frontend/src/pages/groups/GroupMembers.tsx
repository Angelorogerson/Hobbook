import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Star } from 'lucide-react'
import { removeMember, setCoHost, transferGroup, unblockMember, type Group } from '@/api/groupApi'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Avatar } from '@/components/ui/Avatar'
import { Presence } from '@/hooks/usePresence'

interface Props {
  group: Group
  viewerId?: string
  busy: boolean
  /** Runs an action, shows the updated Stammspiel and says `success`. */
  act: (fn: () => Promise<Group>, success?: string) => Promise<void>
}

/** Who belongs to the Stammspiel; hosts manage members, co-hosts and blocks here. */
export default function GroupMembers({ group, viewerId, busy, act }: Props) {
  const [memberAction, setMemberAction] = useState<{ kind: 'remove' | 'transfer'; id: string; name: string } | null>(null)
  const [alsoBlock, setAlsoBlock] = useState(false)

  return (
    <>
      {group.members && (
        <section className="card card-pad group-members" aria-labelledby="members-title">
          <h2 id="members-title" className="section-title">
            Mitglieder <span className="num">{group.members.length}</span>
          </h2>
          <ul>
            {group.members.map((m) => {
              const isCo = !!group.coHosts?.some((c) => c._id === m._id)
              const isOrg = m._id === group.organizer._id
              return (
                <li key={m._id}>
                  <Avatar name={m.displayName} size="sm" />
                  <Link to={`/leute/${m._id}`}>{m._id === viewerId ? 'Du' : m.displayName}</Link>
                  {(isOrg || isCo) && (
                    <span className="badge badge-neutral">
                      <Star size={12} aria-hidden="true" /> {isOrg ? 'Orga' : 'Co-Host'}
                    </span>
                  )}
                  {group.isHost && !isOrg && m._id !== viewerId && (
                    <span className="member-actions">
                      {group.isOrganizer && (
                        <button
                          type="button"
                          className="link-btn"
                          disabled={busy}
                          onClick={() => act(() => setCoHost(group._id, m._id!, !isCo), isCo ? 'Co-Host entfernt' : 'Co-Host hinzugefügt')}
                        >
                          {isCo ? 'Co-Host entfernen' : 'Co-Host'}
                        </button>
                      )}
                      {group.isOrganizer && (
                        <button type="button" className="link-btn" onClick={() => setMemberAction({ kind: 'transfer', id: m._id!, name: m.displayName })}>
                          Übergeben
                        </button>
                      )}
                      {(!isCo || group.isOrganizer) && (
                        <button
                          type="button"
                          className="link-btn danger-text"
                          aria-label={`${m.displayName} entfernen`}
                          onClick={() => {
                            setAlsoBlock(false)
                            setMemberAction({ kind: 'remove', id: m._id!, name: m.displayName })
                          }}
                        >
                          Entfernen
                        </button>
                      )}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {group.isHost && group.blocked && group.blocked.length > 0 && (
        <section className="card card-pad group-members" aria-labelledby="blocked-title">
          <h2 id="blocked-title" className="section-title">
            Gesperrt <span className="num">{group.blocked.length}</span>
          </h2>
          <ul>
            {group.blocked.map((b) => (
              <li key={b._id}>
                <Avatar name={b.displayName} size="sm" /> {b.displayName}
                <button type="button" className="link-btn" disabled={busy} onClick={() => act(() => unblockMember(group._id, b._id!), 'Sperre aufgehoben')}>
                  Sperre aufheben
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Presence show={memberAction?.kind === 'remove'}>
        {memberAction?.kind === 'remove' && (
          <ConfirmDialog
            title={`${memberAction.name} entfernen?`}
            confirmLabel={alsoBlock ? 'Entfernen und sperren' : 'Entfernen'}
            onClose={() => setMemberAction(null)}
            onConfirm={async () => {
              await act(() => removeMember(group._id, memberAction.id, alsoBlock), alsoBlock ? 'Entfernt und gesperrt' : 'Entfernt')
              setMemberAction(null)
            }}
          >
            <p>
              {memberAction.name} ist dann nicht mehr Mitglied. Eine Zusage für den nächsten Termin entfällt, und jemand von der Warteliste rückt
              nach. Die Person bekommt einen kurzen Hinweis in der App.
            </p>
            <label className="check-row">
              <input type="checkbox" checked={alsoBlock} onChange={(e) => setAlsoBlock(e.target.checked)} />
              Auch sperren (kann nicht wieder beitreten)
            </label>
          </ConfirmDialog>
        )}
      </Presence>
      <Presence show={memberAction?.kind === 'transfer'}>
        {memberAction?.kind === 'transfer' && (
          <ConfirmDialog
            title={`An ${memberAction.name} übergeben?`}
            confirmLabel="Übergeben"
            onClose={() => setMemberAction(null)}
            onConfirm={async () => {
              await act(() => transferGroup(group._id, memberAction.id), `${memberAction.name} organisiert jetzt das Stammspiel`)
              setMemberAction(null)
            }}
          >
            <p>
              {memberAction.name} wird Organisator:in und bekommt Bescheid. Du bleibst als Co-Host dabei und kannst weiter erinnern und Termine
              absagen.
            </p>
          </ConfirmDialog>
        )}
      </Presence>
    </>
  )
}
