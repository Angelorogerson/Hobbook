import { usePageTitle } from '@/hooks/usePageTitle'
import AlertsSection from '@/components/account/AlertsSection'
import CalendarFeedSection from '@/components/account/CalendarFeedSection'
import NotificationSettings from './NotificationSettings'
import { ProfileHead } from '@/components/account/ProfileTabs'
import './ProfilePage.css'

/** /profil/benachrichtigungen: email, push, categories, daily summary, search alerts, calendar subscription. */
export default function ProfileNotificationsPage() {
  usePageTitle('Benachrichtigungen')
  return (
    <div className="page page--narrow profile">
      <ProfileHead title="Benachrichtigungen" />
      <NotificationSettings />
      <AlertsSection />
      <CalendarFeedSection />
    </div>
  )
}
