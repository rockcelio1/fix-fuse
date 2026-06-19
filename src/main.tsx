import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import './styles.css'
import './styles/sla.css'





// Global handler for dynamic import failures (Vite chunk errors)
window.addEventListener('error', (e) => {
  const errorMsg = e.message || '';
  if (errorMsg.includes('Failed to fetch dynamically imported module') || 
      errorMsg.includes('Importing a module script failed')) {
    const hasReloaded = sessionStorage.getItem('chunk-error-reloaded');
    if (!hasReloaded) {
      sessionStorage.setItem('chunk-error-reloaded', 'true');
      console.warn('Chunk load error detected in main. Forcing page reload...');
      window.location.reload();
    }
  }
}, true);


const rootElement = document.getElementById('root')

if (rootElement) {
  const root = createRoot(rootElement)
  root.render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  )
}
