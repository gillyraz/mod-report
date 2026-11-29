// גרסת הדגמה לתיק העבודות: נבנית אחרי כל build רגיל ונשמרת ב-dist/demo/
// (בגרסה האמיתית: ‎/demo/‎, בסביבת הבדיקה: ‎/staging/demo/‎).
// המידע בה נשמר רק בזיכרון (VITE_PROTO=1), והיא נפתחת ישר עם מטופלים בדויים.
import { execSync } from 'node:child_process'
import { cpSync, mkdirSync, rmSync } from 'node:fs'

execSync('vite build', { stdio: 'inherit', env: { ...process.env, VITE_PROTO: '1', VITE_APP_ENV: 'demo' } })
rmSync('dist/demo', { recursive: true, force: true })
mkdirSync('dist/demo', { recursive: true })
cpSync('dist-demo/index.html', 'dist/demo/index.html')
