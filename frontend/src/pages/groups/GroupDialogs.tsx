import { endGroup, leaveGroup, skipNextGame, type Group } from '@/api/groupApi'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Presence } from '@/hooks/usePresence'

export type GroupDialog = 'skip' | 'end' | 'leave' | null

interface Props {
  group: Group
  dialog: GroupDialog
  onClose: () => void
  act: (fn: () => Promise<Group>, success?: string) => Promise<void>
}

/** Confirmations before a Stammspiel pauses for a week, ends, or somebody leaves it. */
export default function GroupDialogs({ group, dialog, onClose, act }: Props) {
  return (
    <>
      <Presence show={dialog === 'skip'}>
        {dialog === 'skip' && (
          <ConfirmDialog
            title="Diese Woche aussetzen?"
            confirmLabel="Aussetzen"
            onClose={onClose}
            onConfirm={async () => {
              await act(() => skipNextGame(group._id), 'Ausgesetzt. Alle, die zugesagt hatten, wissen Bescheid.')
              onClose()
            }}
          >
            <p>Der nächste Termin fällt aus. Alle, die schon zugesagt haben, bekommen Bescheid. Danach geht es normal weiter.</p>
          </ConfirmDialog>
        )}
      </Presence>
      <Presence show={dialog === 'end'}>
        {dialog === 'end' && (
          <ConfirmDialog
            title="Stammspiel beenden?"
            confirmLabel="Beenden"
            onClose={onClose}
            onConfirm={async () => {
              await act(() => endGroup(group._id), 'Das Stammspiel ist beendet.')
              onClose()
            }}
          >
            <p>Es werden keine neuen Termine mehr geöffnet. Ein offener Termin wird abgesagt und alle bekommen Bescheid.</p>
          </ConfirmDialog>
        )}
      </Presence>
      <Presence show={dialog === 'leave'}>
        {dialog === 'leave' && (
          <ConfirmDialog
            title="Stammspiel verlassen?"
            confirmLabel="Verlassen"
            onClose={onClose}
            onConfirm={async () => {
              await act(() => leaveGroup(group._id), 'Du bist nicht mehr dabei.')
              onClose()
            }}
          >
            <p>Du bekommst keine Einladungen mehr. Hattest du für den nächsten Termin zugesagt, rückt jemand von der Warteliste nach.</p>
          </ConfirmDialog>
        )}
      </Presence>
    </>
  )
}
