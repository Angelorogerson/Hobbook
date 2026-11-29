import { NavLink } from 'react-router-dom'
import { useAuthContext } from '@/store/AuthContext'
import './ProfileTabs.css'

const TABS = [
  { to: '/profil', label: 'Profil' },
  { to: '/profil/benachrichtigungen', label: 'Benachrichtigungen' },
  { to: '/profil/konto', label: 'Konto' },
]

/** The three parts of the profile. NavLink sets aria-current="page" on the open one. */
export default function ProfileTabs() {
  return (
    <nav className="tabs profile-tabs" aria-label="Profilbereiche">
      {TABS.map((t) => (
        <NavLink key={t.to} to={t.to} end className={({ isActive }) => `tab${isActive ? ' tab-active' : ''}`}>
          {t.label}
        </NavLink>
      ))}
    </nav>
  )
}

/** Title, email and the tab bar shared by the three profile pages. */
export function ProfileHead({ title }: { title: string }) {
  const { authState } = useAuthContext()
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">{title}</h1>
          <p className="page-subtitle">{authState.user?.email}</p>
        </div>
      </div>
      <ProfileTabs />
    </>
  )
}
