import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import '@/index.css'
import '@/public-redesign.css'
import '@/components/theme-palettes.css'
import '@/desktop.css'
import '@/mobile-music.css'
import '@/navigation-controls.css'
import '@/public-song-cards.css'
import '@/release.css'
import '@/motion.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <App />
)

// Deliver the replacement worker to installs that still have the old offline page.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}