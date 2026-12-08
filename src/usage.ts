import { DEMO, lsKey, STAGING } from './env'
import { PROTO } from './proto'

/*
 * נתוני שימוש: ספירות בלבד, בלי שום פרט על מטופלים.
 * - רק אירועים מהרשימה הסגורה EVENTS, ורק מספרים (או מילה מתוך רשימה קבועה) בתוך כל אירוע.
 *   השרת בודק את אותה רשימה ודוחה כל דבר אחר.
 * - כל מחשב מקבל מזהה אקראי. בלי שם, בלי מייל.
 * - בלי אינטרנט: האירועים מחכים בתור ונשלחים כשיש חיבור.
 * - הדגמה וגרסת ניסיון לא שולחות כלום. סביבת הבדיקה שולחת עם סימון env=staging, והדשבורד מפריד ביניהן.
 * - אפשר לכבות בהגדרות. אחרי הכיבוי נשלח אירוע אחד ״usage_off״ ומאז שום דבר.
 */

export const USAGE_URL = (import.meta.env.VITE_USAGE_URL as string | undefined) ?? ''

import { EVENTS, n, type Kind } from './usageEvents'
export { EVENTS }

export type EventName = keyof typeof EVENTS
type Props<E extends EventName> = { [K in keyof (typeof EVENTS)[E]]?: (typeof EVENTS)[E][K] extends readonly string[] ? (typeof EVENTS)[E][K][number] : number }

export type Ev = { e: string; t: number; sid: string; p?: Record<string, number | string> }

const ENV = STAGING ? 'staging' : 'prod'
const VERSION = (import.meta.env.VITE_BUILD as string | undefined) ?? 'dev'
const QUEUE = lsKey('usage-queue')
const ID = lsKey('usage-id')
const OFF = lsKey('usage-off')
const MAX_QUEUE = 500
const sid = crypto.randomUUID().slice(0, 8)

/** האם המכשיר הזה בכלל יכול לשלוח (לא בהדגמה, ויש לאן) */
const capable = () => !DEMO && !PROTO && !!USAGE_URL
/** האם להציג את סעיף נתוני השימוש בהגדרות (בהדגמה אין מה לכבות) */
export const usageAvailable = capable

export const usageOff = () => localStorage.getItem(OFF) === '1'

/** מזהה אקראי של המחשב, נוצר בפעם הראשונה. נראה כמו 7F3A-21C9 */
export function installId(): string {
  let id = localStorage.getItem(ID)
  if (!id || !/^[0-9A-F]{4}-[0-9A-F]{4}$/.test(id)) {
    const b = crypto.getRandomValues(new Uint8Array(4))
    const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase()
    id = `${h.slice(0, 4)}-${h.slice(4)}`
    localStorage.setItem(ID, id)
  }
  return id
}

/** אחרי פתיחת התיקייה: המזהה השמור בתיקייה מנצח, כדי שאותו מחשב יישאר אותו מזהה גם אחרי ניקוי הדפדפן */
export function adoptInstall(saved: { installId?: string; usageOff?: boolean }) {
  if (saved.installId && /^[0-9A-F]{4}-[0-9A-F]{4}$/.test(saved.installId)) localStorage.setItem(ID, saved.installId)
  if (saved.usageOff !== undefined) localStorage.setItem(OFF, saved.usageOff ? '1' : '0')
  return { installId: installId(), usageOff: usageOff() }
}

function clean<E extends EventName>(e: E, p?: Props<E>) {
  const spec = EVENTS[e] as Record<string, Kind>
  if (!p) return undefined
  const out: Record<string, number | string> = {}
  for (const [k, v] of Object.entries(p)) {
    const kind = spec[k]
    if (kind === n && typeof v === 'number' && Number.isFinite(v)) out[k] = Math.max(0, Math.round(v))
    else if (Array.isArray(kind) && typeof v === 'string' && kind.includes(v)) out[k] = v
  }
  return Object.keys(out).length ? out : undefined
}

function load(): Ev[] {
  try {
    const q = JSON.parse(localStorage.getItem(QUEUE) ?? '[]')
    return Array.isArray(q) ? q : []
  } catch {
    return []
  }
}
const store = (q: Ev[]) => {
  try {
    localStorage.setItem(QUEUE, JSON.stringify(q.slice(-MAX_QUEUE)))
  } catch {
    /* אחסון מלא: מוותרים על הספירה, לא על הכלי */
  }
}

/** רישום אירוע. אם השליחה כבויה, לא נרשם כלום (חוץ מאירוע הכיבוי עצמו) */
export function track<E extends EventName>(e: E, p?: Props<E>) {
  if (!capable()) return
  if (usageOff() && e !== 'usage_off') return
  const q = load()
  q.push({ e, t: Date.now(), sid, p: clean(e, p) })
  store(q)
  schedule()
}

let timer: number | undefined
function schedule() {
  window.clearTimeout(timer)
  timer = window.setTimeout(flush, 4000)
}

let sending = false
/** שליחת התור. מה שלא נשלח נשאר לפעם הבאה */
export async function flush(beacon = false) {
  if (!capable() || sending) return
  const q = load()
  if (!q.length || !navigator.onLine) return
  const batch = q.slice(0, 100)
  const body = JSON.stringify({ id: installId(), env: ENV, v: VERSION, ev: batch })
  if (beacon && navigator.sendBeacon) {
    if (navigator.sendBeacon(USAGE_URL, new Blob([body], { type: 'text/plain' }))) store(load().slice(batch.length))
    return
  }
  sending = true
  try {
    // text/plain כדי שהדפדפן לא ישלח בקשת preflight
    const r = await fetch(USAGE_URL, { method: 'POST', body, headers: { 'content-type': 'text/plain' }, keepalive: true })
    if (r.ok || r.status === 400) store(load().slice(batch.length)) // 400 = נדחה לצמיתות, אין טעם לנסות שוב
  } catch {
    /* אין חיבור: ננסה שוב אחר כך */
  } finally {
    sending = false
  }
  if (load().length && batch.length === 100) schedule()
}

/** כיבוי או הדלקה מההגדרות */
export function setUsage(on: boolean) {
  if (!on) {
    track('usage_off')
    localStorage.setItem(OFF, '1')
    // מה שחיכה בתור ולא נשלח, לא יישלח: נשאר רק אירוע הכיבוי
    store(load().filter((x) => x.e === 'usage_off').slice(-1))
    flush()
  } else {
    localStorage.setItem(OFF, '0')
    track('usage_on')
  }
}

let started = false
export function startUsage() {
  if (started || !capable()) return
  started = true
  addEventListener('online', () => flush())
  addEventListener('pagehide', () => flush(true))
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush(true))
  window.setInterval(() => flush(), 60_000)
  flush()
}

// ---------- משך הפקת דיווח ----------
type Step = 'dept' | 'select' | 'invoice' | 'save'
let run: { start: number; step: Step; at: number; ms: Record<Step, number> } | null = null

export const report = {
  start(monthPatients: number, firstStep: Step) {
    const now = Date.now()
    run = { start: now, step: firstStep, at: now, ms: { dept: 0, select: 0, invoice: 0, save: 0 } }
    track('report_start', { month_patients: monthPatients })
  },
  step(s: Step) {
    if (!run || run.step === s) return
    const now = Date.now()
    run.ms[run.step] += now - run.at
    run.step = s
    run.at = now
  },
  saved(p: { patients: number; tables: number; detect_match: number; detect_fixed: number }) {
    if (!run) return
    const now = Date.now()
    run.ms[run.step] += now - run.at
    track('report_saved', { ...p, ms: now - run.start, ms_dept: run.ms.dept, ms_select: run.ms.select, ms_invoice: run.ms.invoice, ms_save: run.ms.save })
    run = null
  },
  abandon() {
    if (!run) return
    track('report_abandon', { step: run.step })
    run = null
  },
  get active() {
    return !!run
  },
}

/** מחיקת כל המידע: גם המזהה, התור וההגדרה נמחקים מהדפדפן */
export function forgetUsage() {
  try {
    ;[QUEUE, ID, OFF].forEach((k) => localStorage.removeItem(k))
  } catch {
    /* */
  }
}
