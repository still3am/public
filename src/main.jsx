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
import '@/components/identity/system.css'
import '@/components/identity/spotlight.css'
import '@/components/identity/listening.css'
import '@/components/identity/browsing.css'

// Text inputs can match :focus-visible even after a tap. Keep keyboard cues by default.
const pointerFocus=()=>document.documentElement.setAttribute('data-pm-pointer','');
const keyFocus=e=>{if(e.key==='Tab'||e.key==='Escape'||e.key.startsWith('Arrow'))document.documentElement.removeAttribute('data-pm-pointer');};
document.addEventListener('pointerdown',pointerFocus,true);
document.addEventListener('keydown',keyFocus,true);
if(import.meta.hot)import.meta.hot.dispose(()=>{
  document.removeEventListener('pointerdown',pointerFocus,true);
  document.removeEventListener('keydown',keyFocus,true);
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <App />
)

// Deliver the replacement worker to installs that still have the old offline page.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}