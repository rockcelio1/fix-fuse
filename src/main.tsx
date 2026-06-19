import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { preloadCoreRoutes } from './lib/route-preload'
import './styles.css'
import './styles/sla.css'

// Warm the most-used route chunks shortly after first paint to reduce the chance
// of "Atualização Necessária" caused by late chunk fetches on first navigation.
if (typeof window !== 'undefined') {
  const schedule = (cb: () => void) =>
    (window as any).requestIdleCallback?.(cb, { timeout: 2000 }) ?? window.setTimeout(cb, 1500);
  schedule(() => {
    preloadCoreRoutes().catch(() => {});
  });
}





// Global handler for dynamic import failures (Vite chunk errors).
// Nunca recarrega a página automaticamente para não desmontar o menu lateral.
window.addEventListener('error', (e) => {
  const errorMsg = e.message || '';
  if (errorMsg.includes('Failed to fetch dynamically imported module') || 
      errorMsg.includes('Importing a module script failed')) {
    console.warn('Chunk load error detected in main. Route boundary will handle it without a full reload.');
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
