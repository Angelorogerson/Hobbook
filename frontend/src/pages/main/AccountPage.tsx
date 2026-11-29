import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthContext } from '@/store/AuthContext'
import { changePassword, deleteAccount } from '@/api/userApi'
import { requestPasswordReset } from '@/api/authApi'
import { apiError } from '@/api/axiosInstance'
import Modal from '@/components/common/Modal'
import { ThemeChoice } from '@/components/ui/Brand'
import { Presence } from '@/hooks/usePresence'
import { usePageTitle } from '@/hooks/usePageTitle'
import { ProfileHead } from '@/components/account/ProfileTabs'
import EmailVerifyNotice from '@/components/account/EmailVerifyNotice'
import DataExportSection from '@/components/account/DataExportSection'
import './ProfilePage.css'

/** /profil/konto: email confirmation, password, data download, appearance, sign out, delete account. */
export default function AccountPage() {
  const navigate = useNavigate()
  const { authState, logout } = useAuthContext()
  const user = authState.user!
  usePageTitle('Konto')

  const [currentPw, setCurrentPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [pwMsg, setPwMsg] = useState<{ type: 'success' | 'danger'; text: string } | null>(null)

  const [showDelete, setShowDelete] = useState(false)
  const [deletePw, setDeletePw] = useState('')
  const [deleteErr, setDeleteErr] = useState('')

  const pwNotice = pwMsg && (
    <p className={`notice notice-${pwMsg.type}`} role={pwMsg.type === 'danger' ? 'alert' : 'status'}>
      {pwMsg.text}
    </p>
  )

  return (
    <div className="page page--narrow profile">
      <ProfileHead title="Konto" />

      <EmailVerifyNotice />

      {user.hasPassword === false ? (
        <section className="card profile-section">
          <h2>Passwort festlegen</h2>
          <p className="hint" style={{ marginBottom: 12 }}>
            Du meldest dich bisher mit einem Link per E-Mail an. Wenn du lieber ein Passwort möchtest, schicken wir dir einen Link zum
            Festlegen an {user.email}.
          </p>
          {pwNotice}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={async () => {
              setPwMsg(null)
              try {
                await requestPasswordReset(user.email)
                setPwMsg({ type: 'success', text: 'Wir haben dir einen Link geschickt. Er gilt 60 Minuten.' })
              } catch (err) {
                setPwMsg({ type: 'danger', text: apiError(err).message })
              }
            }}
          >
            Link zum Festlegen senden
          </button>
        </section>
      ) : (
        <section className="card profile-section">
          <h2>Passwort ändern</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              setPwMsg(null)
              if (newPw.length < 8) {
                setPwMsg({ type: 'danger', text: 'Das neue Passwort muss mindestens 8 Zeichen haben.' })
                return
              }
              try {
                setPwMsg({ type: 'success', text: await changePassword(currentPw, newPw) })
                setCurrentPw('')
                setNewPw('')
              } catch (err) {
                setPwMsg({ type: 'danger', text: apiError(err).message })
              }
            }}
          >
            <div className="field-row">
              <div className="field">
                <label htmlFor="p-cur">Aktuelles Passwort</label>
                <input id="p-cur" type="password" className="input" autoComplete="current-password" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} required />
              </div>
              <div className="field">
                <label htmlFor="p-new">Neues Passwort</label>
                <input id="p-new" type="password" className="input" autoComplete="new-password" value={newPw} onChange={(e) => setNewPw(e.target.value)} minLength={8} required />
              </div>
            </div>
            {pwNotice}
            <button type="submit" className="btn btn-secondary">
              Passwort ändern
            </button>
          </form>
        </section>
      )}

      <DataExportSection />

      <section className="card profile-section">
        <h2>Darstellung</h2>
        <p className="hint" style={{ marginBottom: 12 }}>
          „System“ folgt der Einstellung deines Geräts.
        </p>
        <ThemeChoice />
      </section>

      <section className="card profile-section">
        <h2>Abmelden oder löschen</h2>
        <div className="profile-account-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              logout()
              navigate('/')
            }}
          >
            Abmelden
          </button>
          <button type="button" className="btn btn-danger" onClick={() => setShowDelete(true)}>
            Konto löschen
          </button>
        </div>
      </section>

      <Presence show={!!showDelete}>
        {showDelete && (
          <Modal title="Konto endgültig löschen?" onClose={() => setShowDelete(false)}>
            <p style={{ marginBottom: 12 }}>
              Dein Konto und deine Profildaten werden gelöscht. Deine anstehenden Events mit Anmeldungen werden abgesagt,
              Events ohne weitere Teilnehmende werden entfernt, und du wirst aus allen Events ausgetragen.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                setDeleteErr('')
                try {
                  await deleteAccount(user.hasPassword === false ? { confirmEmail: deletePw.trim() } : { password: deletePw })
                  logout()
                  navigate('/', { replace: true })
                } catch (err) {
                  setDeleteErr(apiError(err).message)
                }
              }}
            >
              {user.hasPassword === false ? (
                <div className="field">
                  <label htmlFor="p-del">Zur Bestätigung deine E-Mail-Adresse</label>
                  <input id="p-del" type="email" className="input" autoComplete="email" value={deletePw} onChange={(e) => setDeletePw(e.target.value)} required />
                </div>
              ) : (
                <div className="field">
                  <label htmlFor="p-del">Zur Bestätigung dein Passwort</label>
                  <input id="p-del" type="password" className="input" autoComplete="current-password" value={deletePw} onChange={(e) => setDeletePw(e.target.value)} required />
                </div>
              )}
              {deleteErr && (
                <p className="error" role="alert">
                  {deleteErr}
                </p>
              )}
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowDelete(false)}>
                  Abbrechen
                </button>
                <button type="submit" className="btn btn-danger">
                  Endgültig löschen
                </button>
              </div>
            </form>
          </Modal>
        )}
      </Presence>
    </div>
  )
}
