import logo from '../public/favicon.svg'
import { PROTO, ProtoBar } from './proto'
import { CoinRain } from './screens/CoinRain'
import { useCallback, useEffect, useRef, useState } from 'react'
import { CalendarDays, Lock, Settings as SettingsIcon, ShieldCheck, Users } from 'lucide-react'
import { c, EASE, Toast, useWide } from './ui'
import { UpdateBar } from './UpdateBar'
import { adoptInstall, startUsage, track } from './usage'
import { monthKey, type Data, type Scan } from './model'
import * as vault from './vault'
import Gate from './screens/Gate'
import { DEMO, STAGING } from './env'
import { addDemo, demoSummary, hasDemo, StagingBar, StagingChip } from './staging'
import MonthScreen from './screens/MonthScreen'
import PatientsScreen from './screens/PatientsScreen'
import SettingsScreen from './screens/SettingsScreen'

export type Tab = 'month' | 'patients' | 'settings'

export type Ctx = {
  data: Data
  setData: (fn: (d: Data) => Data) => void
  scans: Scan[]
  setScans: (fn: (s: Scan[]) => Scan[]) => void
  month: string
  setMonth: (m: string) => void
  toast: (t: string, action?: ToastAction) => void
  go: (t: Tab) => void
  wide: boolean
  /** בדסקטופ: המקום בפס העליון שבו כל עמוד מציג את הכותרת והפעולות שלו */
  headerH: number
  /** נעילת הכלי: המידע יוצא מהזיכרון ונשאר רק מוצפן בתיקייה */
  lock: () => void
  /** אחרי מחיקת כל המידע: חזרה לבחירת תיקייה */
  restart: () => void
}

export type ToastAction = { label: string; run: () => void }

export default function App() {
  const [data, setDataRaw] = useState<Data | null>(null)
  const [scans, setScansRaw] = useState<Scan[]>([])
  const [tab, setTab] = useState<Tab>('month')
  const [month, setMonth] = useState(() => monthKey(new Date()))
  const [toastText, setToastText] = useState<{ text: string; action?: ToastAction } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const wide = useWide()
  // גובה הפס העליון, כדי שכותרות הטבלה ייצמדו מתחתיו
  const [headerH, setHeaderH] = useState(64)
  const ro = useRef<ResizeObserver | null>(null)
  const headerRef = useCallback((el: HTMLElement | null) => {
    ro.current?.disconnect()
    if (!el) return
    ro.current = new ResizeObserver(() => setHeaderH(el.offsetHeight))
    ro.current.observe(el)
  }, [])

  const [boot, setBoot] = useState<vault.Boot | null>(null)
  useEffect(() => {
    if (DEMO) {
      // הדגמה: בלי תיקייה וסיסמה. כספת בזיכרון עם המטופלים הבדויים, ישר לעמוד החודש
      ;(async () => {
        await vault.pickFolder()
        const r = await vault.create(crypto.randomUUID())
        setScansRaw(r.scans)
        setDataRaw(addDemo(r.data, monthKey(new Date())))
        setBoot({ state: 'setup', legacy: false })
      })()
      return
    }
    vault.boot().then(setBoot)
  }, [])
  const dataRef = useRef<Data | null>(null)
  const scansRef = useRef<Scan[]>([])
  dataRef.current = data
  scansRef.current = scans

  // כל שינוי נשמר מוצפן בתיקייה
  const setData = useCallback((fn: (d: Data) => Data) => {
    setDataRaw((d) => {
      const n = fn(d!)
      vault.save(n, scansRef.current)
      dataRef.current = n
      return n
    })
  }, [])
  const setScans = useCallback((fn: (s: Scan[]) => Scan[]) => {
    setScansRaw((s) => {
      const n = fn(s)
      scansRef.current = n
      if (dataRef.current) vault.save(dataRef.current, n)
      return n
    })
  }, [])
  const open = useCallback(({ data: d, scans: s }: { data: Data; scans: Scan[] }) => {
    // נתוני שימוש: המזהה וההגדרה נשמרים גם בתיקייה, כדי שיישארו אחרי ניקוי הדפדפן
    const u = adoptInstall(d.settings)
    const settings = d.settings.installId === u.installId && d.settings.usageOff === u.usageOff ? d.settings : { ...d.settings, installId: u.installId, usageOff: u.usageOff }
    const next = settings === d.settings ? d : { ...d, settings }
    if (next !== d) vault.save(next, s)
    setScansRaw(s)
    setDataRaw(next)
    setTab('month')
    const m = next.months[monthKey(new Date())] ?? {}
    track('app_open', { month_patients: Object.values(m).filter((e) => e.signed + e.cancelled > 0).length })
    startUsage()
  }, [])
  // נתוני שימוש: איזה עמוד נפתח, ומעבר בין חודשים
  const isOpen = !!data
  useEffect(() => void (isOpen && track('screen', { s: tab })), [tab, isOpen])
  const firstMonth = useRef(true)
  useEffect(() => {
    if (firstMonth.current) return void (firstMonth.current = false)
    track('month_switch')
  }, [month])
  const lock = useCallback(async () => {
    // בהדגמה אין סיסמה לפתוח בה, אז נעילה מתחילה את ההדגמה מחדש
    if (DEMO) return location.reload()
    await vault.flush()
    vault.lock()
    setCoins(false)
    setDataRaw(null)
    setScansRaw([])
    setBoot({ state: 'locked', label: vault.folderLabel(), needsPermission: false })
  }, [])
  const restart = useCallback(() => {
    if (DEMO) return location.reload()
    setDataRaw(null)
    setScansRaw([])
    setBoot({ state: 'setup', legacy: false })
  }, [])

  // נעילה אוטומטית אחרי זמן בלי שימוש
  const lockMinutes = data?.settings.lockMinutes ?? 15
  useEffect(() => {
    if (!data) return
    let t = window.setTimeout(lock, lockMinutes * 60_000)
    const reset = () => (window.clearTimeout(t), (t = window.setTimeout(lock, lockMinutes * 60_000)))
    const ev = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const
    ev.forEach((e) => addEventListener(e, reset, { passive: true }))
    return () => (window.clearTimeout(t), ev.forEach((e) => removeEventListener(e, reset)))
  }, [!!data, lockMinutes, lock])
  // שמירה מיידית כשהחלון נסגר או מוסתר
  useEffect(() => {
    const out = () => document.visibilityState === 'hidden' && vault.flush()
    addEventListener('visibilitychange', out)
    addEventListener('pagehide', out)
    return () => (removeEventListener('visibilitychange', out), removeEventListener('pagehide', out))
  }, [])

  // גשם מטבעות אחרי סימון טבלה כשולמה (ההחלטה אם לשחק נמצאת ב-claimCoinRain)
  const [coins, setCoins] = useState(false)
  useEffect(() => {
    const on = () => setCoins(true)
    addEventListener('coin-rain', on)
    return () => removeEventListener('coin-rain', on)
  }, [])
  const coinRain = coins && <CoinRain lift={!wide} onEnd={() => setCoins(false)} />

  const toast = useCallback((t: string, action?: ToastAction) => {
    setToastText({ text: t, action })
    window.clearTimeout(timer.current)
    // הודעה עם פעולה נשארת יותר זמן, כדי שיהיה זמן ללחוץ
    timer.current = window.setTimeout(() => setToastText(null), action ? 6000 : 4000)
  }, [])

  useEffect(() => vault.onSaveError(() => toast('השמירה בתיקייה נכשלה. בודקים שהתיקייה עדיין קיימת ושיש גישה אליה.')), [toast])

  if (!boot) return null
  if (!data)
    return STAGING ? (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <StagingBar wide={wide} />
        <Gate key={boot.state} boot={boot} wide={wide} onOpen={open} />
      </div>
    ) : (
      <Gate key={boot.state} boot={boot} wide={wide} onOpen={open} />
    )
  const stagingBar = STAGING && (
    <StagingBar
      wide={wide}
      demoAdded={hasDemo(data)}
      onDemo={() => {
        setData((d) => addDemo(d, month))
        toast(demoSummary())
      }}
    />
  )

  const ctx: Ctx = { data, setData, scans, setScans, month, setMonth, toast, go: setTab, wide, headerH, lock, restart }
  const tabs: { id: Tab; label: string; icon: typeof Users }[] = [
    { id: 'month', label: 'החודש', icon: CalendarDays },
    { id: 'patients', label: 'מטופלים', icon: Users },
    { id: 'settings', label: 'הגדרות', icon: SettingsIcon },
  ]

  const screen = (
    <>
      {tab === 'month' && <MonthScreen ctx={ctx} />}
      {tab === 'patients' && <PatientsScreen ctx={ctx} />}
      {tab === 'settings' && <SettingsScreen ctx={ctx} />}
    </>
  )

  // דסקטופ: פס עליון קבוע עם הלשוניות, ומתחתיו פס העמוד (כותרת ופעולות של העמוד הנוכחי)
  if (wide)
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        {PROTO && <ProtoBar patients={data.patients} />}
        {stagingBar}
        <header ref={headerRef} style={{ position: 'sticky', top: 0, zIndex: 20, background: 'rgba(255,255,255,0.78)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', borderBottom: '1px solid rgba(230,235,243,0.9)' }}>
          <UpdateBar wide />
          <div style={{ maxWidth: 1184, margin: '0 auto', height: 64, padding: '0 32px', display: 'flex', alignItems: 'center', gap: 40 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <img src={logo} alt="" width={36} height={36} style={{ borderRadius: 12, boxShadow: '0 4px 10px -4px rgba(69,102,232,0.6)' }} />
              <span style={{ fontSize: 16, fontWeight: 600, whiteSpace: 'nowrap', letterSpacing: -0.1 }}>דיווח חודשי</span>
              {STAGING && <StagingChip />}
            </div>
            <nav aria-label="ניווט ראשי" style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 14, background: c.sub }}>
              {tabs.map((t) => {
                const on = tab === t.id
                return (
                  <button
                    key={t.id}
                    onClick={() => setTab(t.id)}
                    aria-current={on ? 'page' : undefined}
                    style={{ display: 'flex', alignItems: 'center', gap: 8, height: 36, padding: '0 14px', borderRadius: 10, background: on ? c.surface : 'transparent', boxShadow: on ? '0 1px 2px rgba(16,24,40,0.08)' : 'none', border: 'none', color: on ? c.ink : c.ink3, fontSize: 15, fontWeight: on ? 600 : 500, cursor: 'pointer', transition: `background 200ms ${EASE}, color 200ms ${EASE}` }}
                  >
                    <t.icon size={17} style={{ color: on ? c.primary : undefined }} />
                    {t.label}
                  </button>
                )
              })}
            </nav>
            <span style={{ flex: 1 }} />
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: c.ink3, height: 32, padding: '0 12px', borderRadius: 999, background: c.okSurf }}>
              <ShieldCheck size={15} style={{ color: c.ok }} />
              פרטי המטופלים נשמרים רק במחשב הזה
            </span>
            <button onClick={lock} title="הכלי ננעל, והמידע נשאר מוצפן בתיקייה" style={{ display: 'flex', alignItems: 'center', gap: 8, height: 36, padding: '0 14px', borderRadius: 12, border: '1px solid #E1E7F2', background: c.surface, color: c.primary, fontSize: 14, fontWeight: 500, cursor: 'pointer' }}>
              <Lock size={16} />
              נעילה
            </button>
          </div>
        </header>
        <main style={{ flex: 1, width: '100%', maxWidth: 1184, margin: '0 auto', padding: '0 32px 48px' }}>{screen}</main>
        {coinRain}
        <Toast t={toastText} onDone={() => setToastText(null)} />
      </div>
    )

  // נייד: כותרת למעלה ותפריט בתחתית
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {stagingBar}
      <header style={{ position: 'sticky', top: 0, zIndex: 20, background: c.primary, color: '#fff' }}>
        <UpdateBar wide={false} />
        <div style={{ height: 64, padding: '0 16px', display: 'flex', alignItems: 'center', gap: 8 }}>
          <img src={logo} alt="" width={32} height={32} style={{ borderRadius: 8, boxShadow: '0 0 0 1px rgba(255,255,255,0.25)' }} />
          <span style={{ fontSize: 17, fontWeight: 600 }}>דיווח חודשי</span>
          {STAGING && <StagingChip />}
          <span style={{ flex: 1 }} />
          <button onClick={lock} aria-label="נעילת הכלי" style={{ width: 40, height: 40, borderRadius: 12, border: 'none', background: 'rgba(255,255,255,0.16)', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
            <Lock size={18} />
          </button>
        </div>
      </header>
      {PROTO && <ProtoBar patients={data.patients} />}
      <main style={{ flex: 1, width: '100%', padding: '16px 16px 104px' }}>{screen}</main>
      <nav
        aria-label="ניווט ראשי"
        style={{ position: 'fixed', bottom: 0, insetInline: 0, zIndex: 20, background: c.surface, borderTop: `1px solid ${c.line}`, display: 'flex', paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {tabs.map((t) => {
          const on = tab === t.id
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              aria-current={on ? 'page' : undefined}
              style={{ flex: 1, height: 64, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, border: 'none', background: 'transparent', color: on ? c.primary : c.ink3, fontSize: 12, fontWeight: on ? 600 : 400, cursor: 'pointer' }}
            >
              <t.icon size={22} strokeWidth={on ? 2.25 : 1.75} />
              {t.label}
            </button>
          )
        })}
      </nav>
      {coinRain}
      <Toast t={toastText} onDone={() => setToastText(null)} lift />
    </div>
  )
}
