import { lazy, Suspense } from 'react'

// Dimuat terpisah: responden yang membuka QR dari HP tidak perlu mengunduh seluruh dashboard petugas.
const AuthGate = lazy(() => import('./AuthGate'))
const PublicSurveyPage = lazy(() => import('./components/PublicSurveyPage'))

// Alamat di QR survei: /s/<token>. Satu-satunya halaman yang bisa dibuka tanpa login.
const surveyToken = window.location.pathname.match(/^\/s\/([\w-]+)\/?$/)?.[1]

function App() {
  return (
    <Suspense fallback={null}>
      {surveyToken ? <PublicSurveyPage token={surveyToken} /> : <AuthGate />}
    </Suspense>
  )
}

export default App
