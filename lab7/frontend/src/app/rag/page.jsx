import { requireSession } from '../../lib/session.js'
import IndexPanel from '../../components/rag/IndexPanel.jsx'
import QuestionForm from '../../components/rag/QuestionForm.jsx'

export default async function RagPage() {
  const { user } = await requireSession()

  return (
    <>
      <h1>Вязьма Барахолка</h1>
      {user.role === 'ADMIN' && <IndexPanel />}
      <QuestionForm />
    </>
  )
}
