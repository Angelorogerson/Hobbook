import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, Check } from 'lucide-react'
import { createEvent, getEvent, updateEvent, type SportEvent } from '@/api/eventApi'
import { createGroup, getGroup, updateGroup } from '@/api/groupApi'
import { getMyPlaces, type RecentPlace } from '@/api/placesApi'
import { apiError } from '@/api/axiosInstance'
import LocationPicker from '@/components/map/LocationPicker'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import { sportLabel } from '@/constants/sports'
import { formatShortWhen } from '@/utils/format'
import Modal from '@/components/common/Modal'
import { Presence } from '@/hooks/usePresence'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useAuthContext } from '@/store/AuthContext'
import {
  computeTimes,
  diff,
  emptyForm,
  fromCopy,
  fromEvent,
  fromGroup,
  suggestedMin,
  toGroupInput,
  toInput,
  validateForm,
  type FormState,
} from '@/components/events/form/formLogic'
import { fieldKit } from '@/components/events/form/fields'
import SportGrid from '@/components/events/form/SportGrid'
import WhenFields from '@/components/events/form/WhenFields'
import CapacityFields from '@/components/events/form/CapacityFields'
import MoreOptions from '@/components/events/form/MoreOptions'
import EventPreview from '@/components/events/form/EventPreview'
import ErrorSummary from '@/components/events/form/ErrorSummary'
import RecentPlaces from '@/components/events/form/RecentPlaces'
import CopyNotice from '@/components/events/form/CopyNotice'
import './EventFormPage.css'

// The pure helpers moved to components/events/form/formLogic; tests and other modules import them from here.
export { addMinutes, dayInput, fromCopy, isoWeekdayOf, nextWeeklyStart, suggestedMin, validateForm } from '@/components/events/form/formLogic'

/**
 * Create / edit form for events and Stammspiele (also "Nochmal veranstalten" via ?kopie=).
 * Three steps (what and when, where, details), a live preview, then publish.
 */
export default function EventFormPage() {
  const { id, groupId } = useParams<{ id?: string; groupId?: string }>()
  const isEdit = !!id || !!groupId
  const isGroupEdit = !!groupId
  const navigate = useNavigate()
  const { authState } = useAuthContext()
  const [params] = useSearchParams()
  // "Nochmal veranstalten": create mode with ?kopie=<eventId>.
  const copyId = isEdit ? null : params.get('kopie')

  const [form, setForm] = useState<FormState>(() => ({ ...emptyForm(), weekly: params.get('woche') === '1' }))
  const minTouched = useRef(isEdit)
  const [original, setOriginal] = useState<SportEvent | null>(null)
  const [loading, setLoading] = useState(isEdit || !!copyId)
  const [copy, setCopy] = useState<{ title: string } | 'failed' | null>(null)
  // Places used before (create mode only): one tap instead of a new search.
  const [recentPlaces, setRecentPlaces] = useState<RecentPlace[]>([])
  // The map reads its start position once: a new key shows a place chosen from outside.
  const [pickerKey, setPickerKey] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  // Until the organizer types a title, it follows sport and meeting point.
  const titleTouched = useRef(isEdit)
  const [moreOpen, setMoreOpen] = useState(isEdit)
  // Stammspiel edit: the game that is already open (it may or may not take the changes).
  const [openGame, setOpenGame] = useState<{ startAt: string; timezone: string } | null>(null)
  const [askScope, setAskScope] = useState(false)
  usePageTitle(isGroupEdit ? 'Stammspiel bearbeiten' : isEdit ? 'Event bearbeiten' : form.weekly ? 'Stammspiel anlegen' : 'Event erstellen')

  useEffect(() => {
    if (!groupId) return
    getGroup(groupId)
      .then((g) => {
        if (!g.isHost) setLoadError('Nur Organisator:innen dürfen dieses Stammspiel bearbeiten.')
        else if (!g.active) setLoadError('Dieses Stammspiel wurde beendet.')
        else {
          setForm(fromGroup(g))
          const up = g.upcoming
          if (up && (up.status === 'open' || up.status === 'full') && new Date(up.startAt) > new Date()) {
            setOpenGame({ startAt: up.startAt, timezone: up.timezone })
          }
        }
      })
      .catch((err) => setLoadError(apiError(err, 'Stammspiel konnte nicht geladen werden.').message))
      .finally(() => setLoading(false))
  }, [groupId])

  // The minimum follows the maximum until the organizer sets it.
  useEffect(() => {
    if (minTouched.current) return
    const max = Number(form.maxParticipants)
    if (Number.isInteger(max) && max >= 2) setForm((f) => ({ ...f, minPlayers: String(suggestedMin(max)) }))
  }, [form.maxParticipants])

  useEffect(() => {
    if (!id) return
    getEvent(id)
      .then((e) => {
        if (!e.isOrganizer && authState.user?.role !== 'admin') {
          setLoadError('Nur der Organisator darf dieses Event bearbeiten.')
        } else if (e.status === 'cancelled' || e.status === 'completed') {
          setLoadError('Abgesagte oder vergangene Events können nicht bearbeitet werden.')
        } else {
          setOriginal(e)
          setForm(fromEvent(e))
        }
      })
      .catch((err) => setLoadError(apiError(err, 'Event konnte nicht geladen werden.').message))
      .finally(() => setLoading(false))
  }, [id, authState.user?.role])

  useEffect(() => {
    if (!copyId) return
    let active = true
    getEvent(copyId)
      .then((e) => {
        if (!active) return
        // The copied title is the organizer's own: no automatic suggestion over it.
        titleTouched.current = true
        setForm((f) => ({ ...fromCopy(e), weekly: f.weekly }))
        if (e.description || e.bring || e.level !== 'all' || e.visibility !== 'public') setMoreOpen(true)
        setCopy({ title: e.title })
      })
      .catch(() => {
        if (active) setCopy('failed')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [copyId])

  useEffect(() => {
    if (isEdit) return
    let active = true
    getMyPlaces()
      .then((places) => {
        if (active) setRecentPlaces(places)
      })
      // The form works without the shortcuts.
      .catch(() => {})
    return () => {
      active = false
    }
  }, [isEdit])

  const clearError = (...keys: string[]) =>
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k))))

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setForm((f) => ({ ...f, [k]: v }))
    clearError(k as string)
  }

  // Suggest a title from sport + meeting point while the organizer has not written one.
  useEffect(() => {
    if (titleTouched.current) return
    const place = form.location.placeName.trim()
    const suggestion = form.sport ? (place ? `${sportLabel(form.sport)} – ${place}` : sportLabel(form.sport)) : ''
    setForm((f) => (f.title === suggestion ? f : { ...f, title: suggestion.slice(0, 100) }))
  }, [form.sport, form.location.placeName])

  if (loading) return <LoadingSpinner fullScreen />
  if (loadError) {
    return (
      <div className="page">
        <h1 className="page-title">Bearbeiten nicht möglich</h1>
        <p className="page-subtitle">{loadError}</p>
        <Link to="/meine-events" className="btn btn-primary">Zu meinen Events</Link>
      </div>
    )
  }

  const focusFirstInvalid = () =>
    setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0)

  const saveGroupEdit = async (applyToUpcoming: boolean) => {
    setAskScope(false)
    setSubmitting(true)
    setSubmitError('')
    try {
      const g = await updateGroup(groupId!, { ...toGroupInput(form), applyToUpcoming })
      navigate(`/stammspiel/${g._id}`, { replace: true, state: { updated: true, appliedToUpcoming: applyToUpcoming } })
    } catch (err) {
      const info = apiError(err)
      setSubmitError(info.message)
      setErrors(info.errors)
    } finally {
      setSubmitting(false)
    }
  }

  const publish = async (e: React.FormEvent) => {
    e.preventDefault()
    const v = validateForm(form)
    setErrors(v)
    if (Object.keys(v).length) {
      if (v.description || v.bring) setMoreOpen(true)
      // Wait for the error state to render, then move focus to the first invalid field.
      focusFirstInvalid()
      return
    }
    // Editing a Stammspiel with an open game: ask whether it takes the changes too.
    if (isGroupEdit && openGame) {
      setAskScope(true)
      return
    }
    setSubmitting(true)
    setSubmitError('')
    try {
      if (form.weekly) {
        const input = toGroupInput(form)
        const g = isGroupEdit ? await updateGroup(groupId!, input) : await createGroup(input)
        navigate(`/stammspiel/${g._id}`, { replace: true, state: isGroupEdit ? { updated: true } : { created: true } })
        return
      }
      const input = toInput(form)
      const saved = isEdit && original ? await updateEvent(original._id, diff(original, input)) : await createEvent(input)
      navigate(`/events/${saved._id}`, { replace: true, state: isEdit ? { updated: true } : { created: true } })
    } catch (err) {
      const info = apiError(err)
      setSubmitError(info.message)
      setErrors(info.errors)
      if (Object.keys(info.errors).length) {
        setMoreOpen(true)
        focusFirstInvalid()
      }
    } finally {
      setSubmitting(false)
    }
  }

  const pickRecentPlace = (p: RecentPlace) => {
    setForm((f) => ({
      ...f,
      location: { placeName: p.placeName, address: p.address, city: p.city, countryCode: p.countryCode, lat: p.lat, lng: p.lng },
    }))
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith('location'))))
    setPickerKey((k) => k + 1)
  }

  const kit = fieldKit(errors)

  const times = computeTimes(form)
  const summaryReady = !!(form.sport && (form.weekly || (times.startAt && times.endAt)) && form.location.placeName.trim())
  const materialChange =
    isEdit &&
    !form.weekly &&
    original &&
    summaryReady &&
    form.location.lat !== null &&
    (() => {
      const d = diff(original, toInput(form))
      return !!(d.startAt || d.endAt || d.location)
    })()

  return (
    <div className="page page--narrow event-form">
      <button
        type="button"
        className="btn btn-ghost btn-sm back-link"
        onClick={() =>
          window.history.length > 1
            ? navigate(-1)
            : navigate(isGroupEdit ? `/stammspiel/${groupId}` : isEdit && original ? `/events/${original._id}` : '/entdecken')
        }
      >
        <ArrowLeft size={16} aria-hidden="true" /> Abbrechen
      </button>
      <div className="page-head">
        <div>
          <h1 className="page-title">
            {isGroupEdit ? 'Stammspiel bearbeiten' : isEdit ? 'Event bearbeiten' : form.weekly ? 'Stammspiel anlegen' : 'Event erstellen'}
          </h1>
          <p className="page-subtitle">
            {isGroupEdit
              ? 'Änderungen gelten ab dem nächsten Termin, der noch nicht geöffnet ist.'
              : form.weekly
                ? 'Einmal anlegen – Hobbook öffnet jede Woche den nächsten Termin und fragt alle, wer dabei ist.'
                : 'Drei kurze Schritte. Kostenlos und offen für alle.'}
          </p>
        </div>
      </div>

      <CopyNotice copy={copy} onDismiss={() => setCopy(null)} />

      <form onSubmit={publish} noValidate>
        <section className="form-section card">
          <h2>
            <span className="form-step">1</span> Was und wann?
          </h2>
          <SportGrid value={form.sport} onChange={(s) => set('sport', s)} invalid={!!errors.sport} error={kit.err('sport')} />

          <WhenFields form={form} setForm={setForm} set={set} clearError={clearError} isEdit={isEdit} kit={kit} />
        </section>

        <section className="form-section card">
          <h2>
            <span className="form-step">2</span> Wo trefft ihr euch?
          </h2>
          {!isEdit && <RecentPlaces places={recentPlaces} current={form.location} onPick={pickRecentPlace} />}
          <LocationPicker
            key={pickerKey}
            value={form.location}
            onChange={(v) => {
              setForm((f) => ({ ...f, location: v }))
              setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith('location'))))
            }}
            errors={errors}
          />
        </section>

        <section className="form-section card">
          <h2>
            <span className="form-step">3</span> Details
          </h2>
          <div className="field">
            <label htmlFor="ev-title">{form.weekly ? 'Name des Stammspiels *' : 'Titel *'}</label>
            <input
              id="ev-title"
              className="input"
              value={form.title}
              maxLength={100}
              onChange={(e) => {
                titleTouched.current = true
                set('title', e.target.value)
              }}
              placeholder="z. B. Feierabend-Kick im Park"
              {...kit.fieldProps('title')}
            />
            {!titleTouched.current && form.title && <span className="hint">Vorschlag – du kannst ihn ändern.</span>}
            {kit.err('title')}
          </div>

          <CapacityFields form={form} set={set} minTouched={minTouched} kit={kit} />

          <MoreOptions form={form} set={set} open={moreOpen} onOpenChange={setMoreOpen} kit={kit} />
        </section>

        {summaryReady && <EventPreview form={form} />}

        {materialChange && (
          <p className="notice notice-warning">
            <AlertTriangle size={18} aria-hidden="true" />
            Du änderst Zeit oder Ort. Angemeldete sehen auf der Eventseite einen Hinweis auf die Änderung.
          </p>
        )}

        {submitError && (
          <p className="notice notice-danger" role="alert">
            <AlertTriangle size={18} aria-hidden="true" />
            {submitError}
          </p>
        )}

        <ErrorSummary errors={errors} onOpenMore={() => setMoreOpen(true)} />

        <div className="form-actions">
          <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
            <Check size={18} aria-hidden="true" />{' '}
            {submitting ? 'Wird gespeichert …' : isEdit ? 'Änderungen speichern' : form.weekly ? 'Stammspiel starten' : 'Veröffentlichen'}
          </button>
        </div>
      </form>

      <Presence show={askScope}>
        {askScope && openGame && (
          <Modal title="Wofür gelten die Änderungen?" onClose={() => setAskScope(false)}>
            <p>
              Der Termin am {formatShortWhen(openGame.startAt, openGame.timezone)} ist schon geöffnet. Ändern sich Zeit oder Ort, bekommen alle, die
              zugesagt haben, Bescheid.
            </p>
            <div className="modal-actions scope-actions">
              <button type="button" className="btn btn-secondary" onClick={() => saveGroupEdit(false)}>
                Nur ab nächster Woche
              </button>
              <button type="button" className="btn btn-primary" onClick={() => saveGroupEdit(true)}>
                Auch für {formatShortWhen(openGame.startAt, openGame.timezone)}
              </button>
            </div>
          </Modal>
        )}
      </Presence>
    </div>
  )
}
