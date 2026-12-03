import Script from 'next/script'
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
            <>
              <Script
                src="/live/notifications.js"
                type="module"
                strategy="afterInteractive"
              />
              <student-events
                account={session.user.username}
                aria-live="polite"
              />
            </>
          )}
          {children}
        </div>
      </body>
    </html>
  )
}
