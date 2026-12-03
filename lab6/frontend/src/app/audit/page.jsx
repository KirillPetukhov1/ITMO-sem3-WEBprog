import Link from 'next/link'
import { readAuthorized, requireSession } from '../../lib/session.js'
import { serviceFetch } from '../../lib/backend.js'
import Forbidden from '../../components/shared/Forbidden.jsx'

const methods = { POST: 'Создание', PATCH: 'Изменение', DELETE: 'Удаление' }
const states = {
  pending: 'Выполняется',
  uncertain: 'Требует сверки',
  success: 'Успешно',
  rejected: 'Отклонено',
}

export default async function Audit({ searchParams }) {
  const { user } = await requireSession()
  if (user.role !== 'ADMIN') return <Forbidden />

  const query = await searchParams
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1)
  const rows = await readAuthorized((token) =>
    serviceFetch('/live/audit', { query: { page }, token }),
  )

  return (
    <>
      <h1>Журнал действий</h1>
      <div className="table-responsive">
        <table className="table">
          <thead>
            <tr>
              {[
                'Время (UTC)',
                'Пользователь',
                'Действие',
                'ИСУ',
                'Источник',
                'Результат',
              ].map((label) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.time.replace('T', ' ').slice(0, 19)}</td>
                <td>{row.actor}</td>
                <td>{methods[row.method]}</td>
                <td>{row.isu}</td>
                <td>{row.source === 'csv' ? 'CSV' : 'Форма'}</td>
                <td>{states[row.status]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p>Записей нет.</p>}
      <nav className="d-flex gap-3">
        {page > 1 && <Link href={'/audit?page=' + (page - 1)}>Назад</Link>}
        {rows.length === 50 && (
          <Link href={'/audit?page=' + (page + 1)}>Далее</Link>
        )}
      </nav>
    </>
  )
}
