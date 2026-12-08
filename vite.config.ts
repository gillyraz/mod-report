import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'

const proto = process.env.VITE_PROTO === '1'
// סביבת הבדיקה: נבנית לתת-תיקייה staging/ באותו אתר, עם אחסון נפרד בדפדפן (ראו src/env.ts)
const staging = process.env.VITE_APP_ENV === 'staging'
// גרסת הדגמה לתיק העבודות: נבנית לתת-תיקייה demo/ (ראו scripts/build-demo.mjs)
const demo = process.env.VITE_APP_ENV === 'demo'
// נתוני שימוש: הכתובת היחידה מחוץ לאתר שהכלי רשאי לשלוח אליה (ספירות בלבד, ראו src/usage.ts)
// הכתובת נשמרת ב-usage.config.json (ריקה = לא נשלח כלום). אפשר לדרוס אותה ב-VITE_USAGE_URL לבדיקה מקומית
const usageUrl: string = process.env.VITE_USAGE_URL ?? JSON.parse(readFileSync(new URL('./usage.config.json', import.meta.url), 'utf8')).url ?? ''
const usageOrigin = usageUrl ? new URL(usageUrl).origin : ''

export default defineConfig({
  base: './',
  // גרסת הבנייה, כדי לראות בדשבורד כמה מחשבים כבר עברו לגרסה החדשה
  define: {
    'import.meta.env.VITE_BUILD': JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')),
    'import.meta.env.VITE_USAGE_URL': JSON.stringify(usageUrl),
  },
  build: proto ? { outDir: demo ? 'dist-demo' : 'dist-proto', assetsInlineLimit: 100_000_000 } : undefined,
  plugins: [
    react(),
    proto && viteSingleFile(),
    // בגרסת ההדגמה אין service worker, אז גם אין עדכונים: פס העדכון לא מופיע
    proto && {
      name: 'no-pwa-register',
      resolveId: (id: string) => (id === 'virtual:pwa-register' ? '\0no-pwa-register' : undefined),
      load: (id: string) => (id === '\0no-pwa-register' ? 'export const registerSW = () => () => {}' : undefined),
    },
    proto && {
      name: 'proto-html',
      transformIndexHtml: (html: string) => html.replace(', viewport-fit=cover', '').replace(/<link rel="icon"[^>]*>/, ''),
    },
    // מדיניות אבטחה: הכלי לא יכול לטעון קוד או לשלוח מידע לשום כתובת חוץ מהאתר עצמו
    !proto && {
      name: 'csp',
      apply: 'build' as const,
      transformIndexHtml: (html: string) =>
        html.replace(
          '<meta charset="UTF-8" />',
          `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self'${usageOrigin ? ' ' + usageOrigin : ''}; object-src 'none'; base-uri 'self'; form-action 'none'" />\n    <meta name="referrer" content="no-referrer" />`,
        ),
    },
    demo && {
      name: 'demo-title',
      transformIndexHtml: (html: string) => html.replace('<title>', '<title>הדגמה · '),
    },
    staging && {
      name: 'staging-title',
      transformIndexHtml: (html: string) => html.replace('<title>', '<title>סביבת בדיקה · '),
    },
    !proto && VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2,mjs}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        // הגרסה האמיתית לא מגישה את עצמה במקום סביבת הבדיקה שיושבת מתחתיה
        navigateFallbackDenylist: staging ? [/\/demo\//] : [/\/staging\//, /\/demo\//],
      },
      manifest: {
        name: staging ? 'סביבת בדיקה · דיווח חודשי' : 'דיווח חודשי',
        short_name: staging ? 'בדיקה · דיווח' : 'דיווח חודשי',
        lang: 'he',
        dir: 'rtl',
        start_url: './',
        display: 'standalone',
        background_color: '#F6F8FD',
        theme_color: '#4566E8',
        icons: [{ src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
    }),
  ],
})
