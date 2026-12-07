import StudentNotifications from '../components/student/notice/StudentNotifications.jsx'
import 'bootstrap/dist/css/bootstrap.min.css'
import Navigation from '../components/shared/Navigation.jsx'
import { getSession } from '../lib/session.js'

export const metadata = {
  title: {
    default: 'система управления разумом',
    template: '%s | система управления разумом',
  },
  description: 'Учёт студентов общежитий',
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
}

export default async function RootLayout({ children }) {
  const session = await getSession()

  return (
    <html lang="ru" data-bs-theme="dark">
      <body>
        <Navigation user={session?.user ?? null} />
        <div className="container pb-4">
          {session?.user.role === 'ADMIN' && (
            <StudentNotifications
              key={session.user.username}
              account={session.user.username}
            />
          )}
          {children}
        </div>
      </body>
    </html>
  )
}
