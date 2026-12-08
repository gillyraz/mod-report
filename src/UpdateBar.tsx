import { useEffect, useState, useSyncExternalStore } from 'react'
import { RefreshCw, Sparkles } from 'lucide-react'
import { Button } from './ui'
import { track } from './usage'

/*
 * פס "יש גרסה חדשה".
 * הגרסה החדשה יורדת ברקע, אבל נטענת רק כשלוחצים "עדכן עכשיו". מי שמתעלם ממשיך לעבוד כרגיל,
 * ובפתיחה הבאה של הכלי הגרסה החדשה כבר נטענת לבד.
 * שורת "חדש" נקראת מהשרת (whats-new.json של הגרסה החדשה), ומוצגת רק כשיש בה טקסט.
 */

type State = { ready: boolean; note: string; apply?: () => void }
let state: State = { ready: false, note: '' }
const subs = new Set<() => void>()
const set = (s: Partial<State>) => {
  state = { ...state, ...s }
  subs.forEach((f) => f())
}

/*
 * הפעלת הגרסה החדשה וטעינה מחדש.
 * כשהכלי פתוח גם בלשונית אחרת, הספרייה מפעילה את הגרסה אבל לא טוענת את הדף מחדש, ונראה שהכפתור לא עובד.
 * לכן: מבקשים מהגרסה הממתינה להיכנס, טוענים מחדש ברגע שהיא נכנסת, ובכל מקרה אחרי 3 שניות.
 */
async function apply(update: (reload?: boolean) => Promise<void>) {
  let done = false
  const reload = () => !done && ((done = true), location.reload())
  navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true })
  setTimeout(reload, 3000)
  await update(true).catch(() => {})
  const r = await navigator.serviceWorker.getRegistration().catch(() => undefined)
  r?.waiting?.postMessage({ type: 'SKIP_WAITING' })
}

/** נקרא פעם אחת בעליית הכלי */
export async function initUpdates() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return
  try {
    const { registerSW } = await import('virtual:pwa-register')
    const update = registerSW({
      onNeedRefresh: async () => {
        let note = ''
        try {
          const r = await fetch(`${import.meta.env.BASE_URL}whats-new.json`, { cache: 'no-store' })
          if (r.ok) note = String((await r.json())?.note ?? '').trim()
        } catch {
          /* בלי שורת "חדש" */
        }
        track('update_shown')
        set({ ready: true, note, apply: () => (track('update_applied'), apply(update)) })
      },
    })
  } catch {
    /* דפדפן בלי service worker: אין פס */
  }
}


/** חלון פתוח או בחירת מטופלים להפקה: לחיצה עכשיו הייתה מוחקת עבודה באמצע */
function useBusy() {
  const check = () => !!document.querySelector('[role="dialog"]') || document.body.dataset.selecting === '1'
  const [busy, setBusy] = useState(check)
  useEffect(() => {
    const o = new MutationObserver(() => setBusy(check()))
    o.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-selecting'] })
    return () => o.disconnect()
  }, [])
  return busy
}

export function UpdateBar({ wide }: { wide: boolean }) {
  const s = useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => state,
  )
  const busy = useBusy()
  if (!s.ready) return null
  return (
    <div role="status" style={{ background: '#0F8C7E', borderBottom: '1px solid #0B7569' }}>
      <div style={{ maxWidth: 1184, margin: '0 auto', minHeight: 56, padding: wide ? '8px 32px' : '8px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
        <span style={{ width: 32, height: 32, borderRadius: 10, background: 'rgba(255,255,255,0.18)', display: 'grid', placeItems: 'center', color: '#fff', flex: 'none' }}>
          <Sparkles size={16} />
        </span>
        <span style={{ fontSize: 15, fontWeight: 600, color: '#fff', whiteSpace: 'nowrap' }}>יש גרסה חדשה</span>
        <span style={{ fontSize: 14, lineHeight: '20px', color: '#D7F5EF', flex: 1, minWidth: 0 }}>{s.note && `חדש: ${s.note}`}</span>
        <Button
          icon={<RefreshCw size={16} />}
          disabled={busy}
          title={busy ? 'אפשר לעדכן אחרי שסוגרים את החלון או מסיימים את הבחירה' : undefined}
          onClick={() => s.apply?.()}
          style={{ height: 36, fontSize: 14, background: '#FFFFFF', color: '#0B6E63', borderColor: '#FFFFFF', fontWeight: 600, flex: 'none' }}
        >
          עדכן עכשיו
        </Button>
      </div>
    </div>
  )
}
