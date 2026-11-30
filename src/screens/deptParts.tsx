import { AlertCircle, Clock } from 'lucide-react'
import { Badge, c, EASE } from '../ui'
import { daysLeft, DEPT_LABEL, DEPT_SHORT, EXPIRY_WARN_DAYS, fmtDate, type Dept } from '../model'

/** תגית אגף: צבע שונה לכל אגף, כדי לזהות במבט */
export function DeptTag({ dept }: { dept?: Dept }) {
  if (!dept) return null
  const t = dept === 'shikum' ? ['#EEF2FF', '#2F48B8'] : ['#F3EEFF', '#5B3BB0']
  return (
    <span title={DEPT_LABEL[dept]} style={{ display: 'inline-flex', alignItems: 'center', height: 24, padding: '0 10px', borderRadius: 999, background: t[0], color: t[1], fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap' }}>
      {DEPT_SHORT[dept]}
    </span>
  )
}

/** מצב התוקף של הפנייה: פגה, עומדת לפוג (10 ימים), או תקינה */
export function expiryOf(iso?: string): { tone: 'danger' | 'warn'; text: string; short: string } | null {
  if (!iso) return null
  const d = daysLeft(iso)
  if (d < 0) return { tone: 'danger', text: 'ההפנייה לא בתוקף', short: 'לא בתוקף' }
  if (d <= EXPIRY_WARN_DAYS) return { tone: 'warn', text: d === 0 ? 'ההפנייה פגה היום' : d === 1 ? 'ההפנייה פגה מחר' : `ההפנייה פגה בעוד ${d} ימים`, short: d === 0 ? 'פגה היום' : d === 1 ? 'פגה מחר' : `עוד ${d} ימים` }
  return null
}

/** תגית ליד שם המטופל בעמוד החודש, רק כשצריך לשים לב לתוקף */
export function ExpiryBadge({ iso }: { iso?: string }) {
  const x = expiryOf(iso)
  if (!x) return null
  return (
    <Badge tone={x.tone} title={`בתוקף עד ${fmtDate(iso!)}`}>
      {x.tone === 'danger' ? <AlertCircle size={14} /> : <Clock size={14} />} {x.text}
    </Badge>
  )
}

/** תא התוקף ברשימת המטופלים: תאריך, ומתחתיו התראה כשצריך */
export function ValidCell({ iso }: { iso?: string }) {
  if (!iso) return <span style={{ color: c.ink4 }}>לא הוזן</span>
  const x = expiryOf(iso)
  if (!x) return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtDate(iso)}</span>
  const color = x.tone === 'danger' ? c.danger : c.warn
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span style={{ fontVariantNumeric: 'tabular-nums', color, fontWeight: 600 }}>{fmtDate(iso)}</span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, color, fontWeight: 500 }}>
        {x.tone === 'danger' ? <AlertCircle size={12} /> : <Clock size={12} />} {x.short}
      </span>
    </span>
  )
}

/** בחירה אחת מכמה אפשרויות גלויות (כמו בהגדרות), אפשר גם בלי בחירה */
export function Choice<T extends string>({ label, value, onChange, options, error, onSurface, disabled = [] }: { label: string; value: T | undefined; onChange: (v: T) => void; options: readonly (readonly [T, string])[]; error?: boolean; onSurface?: boolean; disabled?: readonly T[] }) {
  return (
    <div role="radiogroup" aria-label={label} aria-invalid={error || undefined} style={{ display: 'inline-flex', alignSelf: 'flex-start', background: onSurface ? c.surface : c.sub, borderRadius: 12, padding: 4, gap: 4, boxShadow: error ? `inset 0 0 0 1.5px ${c.danger}` : onSurface ? `inset 0 0 0 1px ${c.fieldLine}` : 'none' }}>
      {options.map(([v, l]) => {
        const on = value === v
        const off = disabled.includes(v)
        return (
          <button type="button" key={v} role="radio" aria-checked={on} disabled={off} onClick={() => onChange(v)} style={{ opacity: off ? 0.45 : 1, font: 'inherit', height: 36, padding: '0 16px', borderRadius: 9, border: 'none', background: on ? c.primary : 'transparent', boxShadow: on ? '0 1px 2px rgba(69,102,232,0.3)' : 'none', color: on ? '#fff' : c.ink2, fontWeight: on ? 600 : 500, fontSize: 14, cursor: off ? 'not-allowed' : 'pointer', whiteSpace: 'nowrap', transition: `background 200ms ${EASE}` }}>
            {l}
          </button>
        )
      })}
    </div>
  )
}

export const DEPT_OPTIONS = [
  ['shikum', DEPT_LABEL.shikum],
  ['family', DEPT_LABEL.family],
] as const

/** בחירה אחת מתוך רשימה, כרדיו בשורה. כל תווית אומרת מה יקרה */
export function RadioList<T extends string>({ label, value, onChange, options, error, disabled = [] }: { label: string; value: T | undefined; onChange: (v: T) => void; options: readonly (readonly [T, string])[]; error?: boolean; disabled?: readonly T[] }) {
  return (
    <div role="radiogroup" aria-label={label} aria-invalid={error || undefined} style={{ display: 'flex', flexWrap: 'wrap', columnGap: 24, alignItems: 'center' }}>
      {options.map(([v, l]) => {
        const on = value === v
        const off = disabled.includes(v)
        return (
          <button type="button" key={v} role="radio" aria-checked={on} disabled={off} onClick={() => onChange(v)} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 40, padding: '8px 0', border: 'none', background: 'transparent', font: 'inherit', fontSize: 14, fontWeight: on ? 600 : 400, color: off ? c.ink3 : c.ink, opacity: off ? 0.55 : 1, cursor: off ? 'not-allowed' : 'pointer', textAlign: 'start', whiteSpace: 'nowrap' }}>
            <span aria-hidden style={{ flex: '0 0 20px', height: 20, borderRadius: 10, boxShadow: `inset 0 0 0 ${on ? 6 : 1.5}px ${on ? c.primary : error ? c.danger : c.fieldLine}`, background: c.field, transition: `box-shadow 200ms ${EASE}` }} />
            {l}
          </button>
        )
      })}
    </div>
  )
}
