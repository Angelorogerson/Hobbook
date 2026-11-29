import { useState } from 'react'
import { markNoShows, type SportEvent } from '@/api/eventApi'
import { apiError } from '@/api/axiosInstance'
import { Avatar } from '@/components/ui/Avatar'

/** After the game, hosts note who didn't come (24 h window; the person can dispute). */
export default function NoShowForm({ event, onSaved, viewerId }: { event: SportEvent; onSaved: (e: SportEvent) => void; viewerId?: string }) {
  const [marked, setMarked] = useState<string[]>(() => (event.noShows || []).map((n) => n._id))
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState('')
  const people = (event.participants || []).filter((p) => p._id && p._id !== viewerId)
  if (!people.length) return null
  const toggle = (id: string) => setMarked((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]))
  const save = async () => {
    setSaving(true)
    setDone('')
    try {
      onSaved(await markNoShows(event._id, marked))
      setDone('Gespeichert. Markierte bekommen Bescheid und können widersprechen.')
    } catch (err) {
      setDone(apiError(err).message)
    } finally {
      setSaving(false)
    }
  }
  return (
    <section className="event-participants card card-pad no-show-form">
      <h2>Wer war nicht da?</h2>
      <p className="hint">Nur wer zugesagt hatte und nicht kam. Bis 24 Stunden nach dem Spiel; die Person kann widersprechen.</p>
      <ul className="check-list">
        {people.map((p) => (
          <li key={p._id}>
            <label className="check-row">
              <input type="checkbox" checked={marked.includes(p._id!)} onChange={() => toggle(p._id!)} />
              <Avatar name={p.displayName} size="sm" /> {p.displayName}
            </label>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-secondary" disabled={saving} onClick={save}>
        {saving ? 'Speichern …' : 'Speichern'}
      </button>
      {done && (
        <p className="hint" role="status">
          {done}
        </p>
      )}
    </section>
  )
}
