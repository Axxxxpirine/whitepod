import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { Catalog } from './components/catalog/Catalog.tsx'

// Dev-only primitive catalogue: `?catalog` replaces the game.
const showCatalog = import.meta.env.DEV && new URLSearchParams(location.search).has('catalog')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {showCatalog ? <Catalog /> : <App />}
  </StrictMode>,
)
