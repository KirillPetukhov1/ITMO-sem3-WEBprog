import { requireSession } from '../../../lib/session.js'
import Forbidden from '../../../components/Forbidden.jsx'
import StudentExchange from '../../../components/StudentExchange.jsx'

export default async function ExchangePage() {
  const { user } = await requireSession()

  return user.role === 'ADMIN' ? (
    <StudentExchange key={user.username} account={user.username} />
  ) : (
    <Forbidden />
  )
}
