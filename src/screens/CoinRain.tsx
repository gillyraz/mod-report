import { useEffect, useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { c, EASE } from '../ui'

/*
 * גשם מטבעות אחרי שמירת טבלה.
 * לא חוסם לחיצות (pointer-events: none), יושב מעל החלון ומתחת להודעת השמירה.
 * אפשר לעצור בכפתור או ב-Esc. מי שביקש במחשב להפחית תנועה לא רואה אותו בכלל.
 */

// הווריאציה שגילי בחרה (א · שקלים שטוחים): 42 מטבעות, כ-2.6 שניות
const CFG = { count: 42, size: [28, 40], dur: [1300, 1900], spread: 700, total: 2600 } as const

const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** סשן = 30 דקות מהגשם האחרון, או עד שהכלי ננעל, מה שקורה קודם */
const SESSION_MS = 30 * 60_000
let lastRain = 0
export const resetCoinSession = () => void (lastRain = 0)
/** האם לשחק גשם עכשיו. מסמן שהסשן כבר קיבל גשם */
export function claimCoinRain(): boolean {
  if (reduceMotion()) return false
  const now = Date.now()
  if (lastRain && now - lastRain < SESSION_MS) return false
  lastRain = now
  return true
}

function Coin({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" style={{ display: 'block' }}>
      <defs>
        <linearGradient id="cg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFE58A" />
          <stop offset="0.5" stopColor="#F5B935" />
          <stop offset="1" stopColor="#D48B12" />
        </linearGradient>
        <linearGradient id="cf" x1="1" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#FFD766" />
          <stop offset="1" stopColor="#F0A92A" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="19" fill="url(#cg)" />
      <circle cx="20" cy="20" r="14.5" fill="url(#cf)" stroke="#C98110" strokeOpacity="0.45" strokeWidth="1" />
      <text x="20" y="21" textAnchor="middle" dominantBaseline="central" fontSize="16" fontWeight="700" fill="#A8670A" fillOpacity="0.85" fontFamily="'IBM Plex Sans Hebrew', Arial, sans-serif">
        ₪
      </text>
      <ellipse cx="13" cy="11" rx="6" ry="3" fill="#fff" fillOpacity="0.55" transform="rotate(-35 13 11)" />
    </svg>
  )
}

/** lift: במסך צר יש תפריט בתחתית, ולכן הכפתור עולה מעליו (כמו הודעת השמירה) */
export function CoinRain({ onEnd, lift }: { onEnd: () => void; lift?: boolean }) {
  const cfg = CFG
  const [stopping, setStopping] = useState(false)
  const coins = useMemo(
    () =>
      Array.from({ length: cfg.count }, (_, i) => {
        const r = (a: number, b: number) => a + Math.random() * (b - a)
        return {
          i,
          x: r(2, 98),
          size: r(cfg.size[0], cfg.size[1]),
          delay: r(0, cfg.spread),
          dur: r(cfg.dur[0], cfg.dur[1]),
          rot: r(-200, 200),
          sway: r(-40, 40),
        }
      }),
    [cfg],
  )

  useEffect(() => {
    const t = window.setTimeout(onEnd, cfg.total)
    const key = (e: KeyboardEvent) => e.key === 'Escape' && stop()
    window.addEventListener('keydown', key)
    return () => (window.clearTimeout(t), window.removeEventListener('keydown', key))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const stop = () => {
    setStopping(true)
    window.setTimeout(onEnd, 240)
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 55, pointerEvents: 'none', overflow: 'hidden', opacity: stopping ? 0 : 1, transition: `opacity 240ms ${EASE}` }}>
      <style>{`
        @keyframes coin-fall {
          0% { transform: translate3d(0, -15vh, 0) rotate(0deg); opacity: 0 }
          8% { opacity: 1 }
          85% { opacity: 1 }
          100% { transform: translate3d(var(--sway), 110vh, 0) rotate(var(--rot)); opacity: 0 }
        }
        @keyframes coin-stop-in { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
      `}</style>
      {coins.map((k) => (
        <div
          key={k.i}
          style={
            {
              position: 'absolute',
              top: 0,
              left: `${k.x}%`,
              marginLeft: -k.size / 2,
              '--rot': `${k.rot}deg`,
              '--sway': `${k.sway}px`,
              animation: `coin-fall ${k.dur}ms cubic-bezier(0.45, 0, 0.9, 0.6) ${k.delay}ms both`,
              filter: 'drop-shadow(0 4px 6px rgba(168,103,10,0.25))',
            } as React.CSSProperties
          }
        >
          <Coin size={k.size} />
        </div>
      ))}
      {/* הכפתור יושב ממש מעל הודעת השמירה, כדי ששניהם ייקראו יחד */}
      <div style={{ position: 'absolute', bottom: lift ? 'calc(136px + env(safe-area-inset-bottom))' : 80, insetInline: 0, display: 'flex', justifyContent: 'center' }}>
        <button
          onClick={stop}
          style={{ pointerEvents: 'auto', display: 'inline-flex', alignItems: 'center', gap: 8, height: 36, padding: '0 14px', borderRadius: 999, border: `1px solid ${c.line}`, background: 'rgba(255,255,255,0.92)', backdropFilter: 'blur(8px)', color: c.ink, fontSize: 14, fontWeight: 500, cursor: 'pointer', boxShadow: '0 8px 24px rgba(16,24,40,0.12)', animation: `coin-stop-in 320ms ${EASE}`, fontFamily: 'inherit' }}
        >
          <X size={16} />
          עצירת המטבעות
        </button>
      </div>
    </div>
  )
}
