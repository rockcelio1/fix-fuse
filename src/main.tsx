import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from '@tanstack/react-router'
import { getRouter } from './router'
import './styles.css'

// Logic to always return to home page on refresh as requested
if (window.location.pathname !== '/' && 
    window.location.pathname !== '/login' && 
    window.location.pathname !== '/register') {
  window.history.replaceState(null, '', '/');
}

const router = getRouter()

const rootElement = document.getElementById('root')

if (rootElement && !rootElement.innerHTML) {
  const root = createRoot(rootElement)
  root.render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  )
}
