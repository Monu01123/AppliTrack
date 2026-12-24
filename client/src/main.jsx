import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './workspace.css'
import App from './App.jsx'

const Analytics = import.meta.env.VITE_DISABLE_VERCEL_ANALYTICS === 'true' ? null : lazy(
  () => import('@vercel/analytics/react').then(({ Analytics }) => ({ default: Analytics })),
)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    {Analytics && <Suspense fallback={null}><Analytics /></Suspense>}
  </StrictMode>,
)
