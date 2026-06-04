import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import './styles.css'

// Validação de variáveis de ambiente obrigatórias no runtime
const requiredEnvVars = [
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY',
];

requiredEnvVars.forEach((varName) => {
  if (!import.meta.env[varName]) {
    console.error(`Variável de ambiente obrigatória ausente: ${varName}`);
    if (import.meta.env.PROD) {
      throw new Error(`Configuração de sistema incompleta: ${varName} não definida.`);
    }
  }
});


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
