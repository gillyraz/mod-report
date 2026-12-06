import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/ibm-plex-sans-hebrew/400.css'
import '@fontsource/ibm-plex-sans-hebrew/500.css'
import '@fontsource/ibm-plex-sans-hebrew/600.css'
import '@fontsource/ibm-plex-sans-hebrew/700.css'
import App from './App.tsx'
import { initUpdates } from './UpdateBar'

// מבקש מהדפדפן לא למחוק את המידע כשחסר מקום
navigator.storage?.persist?.().catch(() => {})

// גרסה חדשה יורדת ברקע ונטענת רק כשלוחצים "עדכן עכשיו" בפס העדכון, או בפתיחה הבאה של הכלי.
// אחרי הטעינה הכלי נפתח שוב במסך הנעילה, וכל המידע נשאר שמור בתיקייה.
initUpdates()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
