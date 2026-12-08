import { useEffect, useRef, useState } from 'react'
import { track } from '../usage'
import { Archive, ArchiveRestore, CalendarPlus, CircleAlert, UserPen, UserPlus } from 'lucide-react'
import { Button, c, Field, Sheet } from '../ui'
import { daysLeft, fmtDate, monthLabel, uid, type Dept, type Patient } from '../model'
import { Choice, DEPT_OPTIONS } from './deptParts'

export default function PatientForm({
  patient,
  onSave,
  onClose,
  onArchive,
  others,
  month,
}: {
  others: Patient[]
  month: string
  patient?: Patient
  onSave: (p: Patient) => void
  onClose: () => void
  onArchive?: (p: Patient) => void
}) {
  const [name, setName] = useState(patient?.name ?? '')
  const [fileNo, setFileNo] = useState(patient?.fileNo ?? '')
  const [referralNo, setReferralNo] = useState(patient?.referralNo ?? '')
  const [rate, setRate] = useState(patient && patient.rate > 0 ? String(patient.rate) : '')
  const [tried, setTried] = useState(false)
  const [dept, setDept] = useState<Dept | undefined>(patient?.dept)
  const [validUntil, setValidUntil] = useState(patient?.validUntil ?? '')

  const rateNum = parseFloat(rate.replace(/[^\d.]/g, ''))
  const digits = (v: string) => v.replace(/\D/g, '')
  const dup = fileNo.trim() ? others.find((o) => o.id !== patient?.id && o.fileNo.trim() === fileNo.trim()) : undefined
  const changed = !!patient && ((rateNum > 0 && rateNum !== patient.rate) || referralNo.trim() !== patient.referralNo)
  const missing = [!name.trim() && 'שם', !dept && 'אגף', !fileNo.trim() && 'מספר תיק', !referralNo.trim() && 'מספר הפנייה', !(rateNum > 0) && 'סכום למפגש'].filter(Boolean) as string[]

  // An existing patient (e.g. imported with gaps) shows what's missing right away; a new one only after a save attempt.
  const show = tried || !!patient
  // הפנייה שפגה: מספר ההפנייה והתוקף במסגרת אדומה עד שמעדכנים אותם
  const wasExpired = !!patient?.validUntil && daysLeft(patient.validUntil) < 0
  const dateBad = wasExpired && (!validUntil || daysLeft(validUntil) < 0)
  const refBad = wasExpired && referralNo.trim() === patient!.referralNo
  const err = (bad: boolean, msg: string) => (show && bad ? msg : undefined)

  // נתוני שימוש: פתיחת טופס מטופל חדש, ומתי כל השדות מולאו (פעם אחת)
  const filled = useRef(false)
  useEffect(() => void (!patient && track('patient_form_open')), [patient])
  useEffect(() => {
    if (!patient && !filled.current && !missing.length) (filled.current = true), track('patient_form_filled')
  })

  const submit = () => {
    setTried(true)
    if (missing.length || dup) return
    onSave({ id: patient?.id ?? uid(), name: name.trim(), fileNo: fileNo.trim(), referralNo: referralNo.trim(), rate: rateNum, archived: patient?.archived, addedAt: patient?.addedAt ?? Date.now(), dept, validUntil: validUntil || undefined })
  }

  return (
    <Sheet
      title={patient ? 'עריכת מטופל' : 'מטופל חדש'}
      icon={patient ? <UserPen size={20} /> : <UserPlus size={20} />}
      sub="הפרטים מוזנים פעם אחת."
      onClose={onClose}
      footer={
        <>
          <Button kind="primary" onClick={submit}>
            {patient ? 'שמירת השינויים' : 'הוספת המטופל'}
          </Button>
          <Button kind="secondary" onClick={onClose}>
            ביטול
          </Button>
          {patient && onArchive && (
            <Button kind="ghost" style={{ marginInlineStart: 'auto' }} icon={patient.archived ? <ArchiveRestore size={18} /> : <Archive size={18} />} onClick={() => onArchive(patient)}>
              {patient.archived ? 'החזרה לרשימה' : 'העברה לארכיון'}
            </Button>
          )}
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        {(dateBad || refBad) && (
          <div role="note" style={{ display: 'flex', gap: 8, padding: '12px 16px', background: c.dangerBg, color: c.danger, borderRadius: 8, fontSize: 14, lineHeight: 1.5 }}>
            <CircleAlert size={16} style={{ flex: '0 0 16px', marginTop: 2 }} />
            <span>
              <b style={{ fontWeight: 600 }}>ההפנייה פגה ב-{fmtDate(patient!.validUntil!)}.</b> מעדכנים מספר ותוקף חדשים.
            </span>
          </div>
        )}
        {patient?.addedAt && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: c.ink2 }}>
            <CalendarPlus size={16} />
            נוסף לרשימה ב-{new Date(patient.addedAt).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: 'numeric' })}
          </div>
        )}
        <Field label="שם המטופל" value={name} onChange={setName} autoFocus={!patient} error={err(!name.trim(), 'חסר שם המטופל')} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: c.ink2 }}>האגף שהפנה את המטופל</span>
          <Choice label="האגף שהפנה את המטופל" value={dept} onChange={setDept} options={DEPT_OPTIONS} error={show && !dept} />
          {show && !dept ? (
            <span role="alert" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 500, color: c.danger }}>
              <CircleAlert size={14} style={{ flex: '0 0 14px' }} />
              צריך לבחור אגף
            </span>
          ) : (
            <span style={{ fontSize: 12, color: c.ink3 }}>הטבלה תופנה לאגף הזה</span>
          )}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16 }}>
          <Field label="מספר תיק" value={fileNo} onChange={(v) => setFileNo(digits(v))} inputMode="numeric" dirLtr error={dup ? `המספר כבר שייך ל${dup.name}${dup.archived ? ' (בארכיון)' : ''}` : err(!fileNo.trim(), 'חסר מספר תיק')} />
          <Field label="סכום למפגש, לפני מע״מ" value={rate} onChange={(v) => setRate(v.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1'))} inputMode="decimal" suffix="₪" dirLtr hint="כפי שמודפס בעמודת ״סכום לתשלום״ בטופס" error={err(!(rateNum > 0), 'חסר סכום למפגש')} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16 }}>
          <Field label="מספר הפנייה" value={referralNo} onChange={(v) => setReferralNo(digits(v))} inputMode="numeric" dirLtr hint="מתעדכן כשמגיעה התחייבות חדשה" error={err(!referralNo.trim(), 'חסר מספר הפנייה')} invalid={refBad} />
          <Field label="ההפנייה בתוקף עד" type="date" value={validUntil} onChange={setValidUntil} dirLtr invalid={dateBad} hint="התראה 10 ימים לפני שפגה" />
        </div>
        {changed && (
          <div style={{ display: 'flex', gap: 8, padding: '12px 16px', background: c.sub, borderRadius: 8, fontSize: 14, color: c.ink2, lineHeight: 1.5 }}>
            <CalendarPlus size={16} style={{ flex: '0 0 16px', marginTop: 2 }} />
            <span>השינוי בסכום או במספר ההפנייה חל מ{monthLabel(month)} והלאה. החודשים הקודמים נשארים כמו שדווחו.</span>
          </div>
        )}
        <button type="submit" hidden />
      </form>
    </Sheet>
  )
}
