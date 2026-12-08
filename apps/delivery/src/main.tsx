import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

const FEEDO_APP_RELEASE = '2026.12.08-clean-v1';
try {
  if (localStorage.getItem('feedo_app_release') !== FEEDO_APP_RELEASE) {
    Object.keys(localStorage).forEach((k) => {
      if (k.startsWith('feedo_') || k.startsWith('cravecart_') || k.startsWith('sb-')) {
        localStorage.removeItem(k);
      }
    });
    sessionStorage.clear();
    localStorage.setItem('feedo_app_release', FEEDO_APP_RELEASE);
  }
} catch {}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
