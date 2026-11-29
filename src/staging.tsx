import { Check, FlaskConical, UserPlus } from 'lucide-react'
import { Button, c } from './ui'
import type { Data, Patient } from './model'

/** מטופלים בדויים לסביבת הבדיקה. אחד מהם בלי מספר הפנייה, כדי לבדוק גם מטופל עם פרטים חסרים */
const DEMO: (Omit<Patient, 'id' | 'addedAt'> & { signed: number; cancelled: number })[] = [
  { name: 'אורי בן חיים', fileNo: '40211', referralNo: '7730115', rate: 420, signed: 4, cancelled: 0 },
  { name: 'מיכל אדלר', fileNo: '40387', referralNo: '7731902', rate: 420, signed: 3, cancelled: 1 },
  { name: 'יואב שטרן', fileNo: '41056', referralNo: '7729448', rate: 380, signed: 4, cancelled: 0 },
  { name: 'נועה ברק', fileNo: '41290', referralNo: '7732560', rate: 450, signed: 2, cancelled: 0 },
  { name: 'עמית גולן', fileNo: '41744', referralNo: '7733018', rate: 420, signed: 5, cancelled: 0 },
  { name: 'שירה לוי-טל', fileNo: '42013', referralNo: '7733471', rate: 380, signed: 0, cancelled: 0 },
  { name: 'דניאל פרץ', fileNo: '42388', referralNo: '7734205', rate: 450, signed: 0, cancelled: 0 },
  { name: 'רוני אבידן', fileNo: '42561', referralNo: '', rate: 420, signed: 3, cancelled: 0 },
]
const PREFIX = 'demo-'
export const hasDemo = (d: Data) => d.patients.some((p) => p.id.startsWith(PREFIX))

/** מוסיף את המטופלים הבדויים לרשימה, ואת המפגשים שלהם לחודש שמוצג */
export function addDemo(d: Data, month: string): Data {
  const now = Date.now()
  const patients = DEMO.map(({ signed: _s, cancelled: _c, ...p }, i) => ({ ...p, id: `${PREFIX}${i + 1}`, addedAt: now + i }))
  const entries = Object.fromEntries(DEMO.flatMap((p, i) => (p.signed + p.cancelled ? [[`${PREFIX}${i + 1}`, { signed: p.signed, cancelled: p.cancelled }]] : [])))
  return { ...d, patients: [...d.patients, ...patients], months: { ...d.months, [month]: { ...(d.months[month] ?? {}), ...entries } } }
}
export const demoSummary = () => {
  const withSessions = DEMO.filter((p) => p.signed + p.cancelled).length
  return `נוספו ${DEMO.length} מטופלים בדויים, ${withSessions} מהם עם מפגשים בחודש הזה`
}

/** הפס שמופיע בראש כל מסך בסביבת הבדיקה */
export function StagingBar({ wide, onDemo, demoAdded }: { wide: boolean; onDemo?: () => void; demoAdded?: boolean }) {
  return (
    <div role="note" style={{ background: '#FFE7B8', color: '#5C3A00', borderBottom: '1px solid #F2CF8A' }}>
      <div style={{ maxWidth: 1184, margin: '0 auto', minHeight: 48, padding: wide ? '8px 32px' : '8px 16px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: 14, lineHeight: '20px' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, height: 28, padding: '0 10px', borderRadius: 8, background: '#5C3A00', color: '#FFE7B8', fontWeight: 600, whiteSpace: 'nowrap' }}>
          <FlaskConical size={16} />
          סביבת בדיקה
        </span>
        <span style={{ flex: 1, minWidth: 220 }}>המידע כאן נפרד מהמידע האמיתי. בודקים רק עם מטופלים בדויים.</span>
        {onDemo &&
          (demoAdded ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, height: 32, fontWeight: 500 }}>
              <Check size={16} />
              המטופלים הבדויים נמצאים ברשימה
            </span>
          ) : (
            <Button onClick={onDemo} icon={<UserPlus size={16} />} style={{ height: 32, fontSize: 14, background: c.surface, borderColor: '#E9C27A' }}>
              הוספת 8 מטופלים בדויים עם מפגשים
            </Button>
          ))}
      </div>
    </div>
  )
}

/** תגית קטנה ליד שם הכלי בפס העליון, שנשארת גלויה גם אחרי גלילה */
export function StagingChip() {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', height: 24, padding: '0 8px', borderRadius: 6, background: '#FFE7B8', color: '#5C3A00', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}>בדיקה</span>
  )
}
