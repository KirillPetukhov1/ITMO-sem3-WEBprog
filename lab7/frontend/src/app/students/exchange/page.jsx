import { requireSession } from '../../../lib/session.js'
import Forbidden from '../../../components/shared/Forbidden.jsx'
import StudentExchange from '../../../components/student/represintation/StudentExchange.jsx'

export default async function ExchangePage() {
  const { user } = await requireSession()

  return user.role === 'ADMIN' ? (
    <StudentExchange key={user.username} account={user.username} />
  ) : (
    <Forbidden />
  )
}
