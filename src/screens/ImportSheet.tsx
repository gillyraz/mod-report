import { useEffect, useRef, useState } from 'react'
import { track } from '../usage'
import { AlertCircle, CheckCircle2, CircleAlert, Download, FileSpreadsheet, RefreshCw, UserPlus } from 'lucide-react'
import type { Ctx } from '../App'
import { Button, c, Sheet } from '../ui'
import { DEPT_SHORT, fmtDate, ils, uid, type Dept, type Patient } from '../model'
import { RadioList } from './deptParts'
import { readPatientsFile, templateFile, type ImportRow } from '../importPatients'
import { downloadFiles } from '../files'
import { PROTO } from '../proto'

const HEADS = ['שם המטופל', 'מספר תיק', 'מספר הפנייה', 'סכום למפגש, לפני מע״מ', 'בתוקף עד', 'אגף']
const td = { padding: '8px 12px', fontSize: 14, textAlign: 'start' as const, whiteSpace: 'nowrap' as const }

export default function ImportSheet({ ctx, onClose, onDone }: { ctx: Ctx; onClose: () => void; onDone?: (ids: string[]) => void }) {
  const { data, setData, toast } = ctx
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<string>()
  const [rows, setRows] = useState<ImportRow[]>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const [hasDept, setHasDept] = useState(false)
  // האגף של המטופלים: לפי העמודה בקובץ, אגף אחד לכולם, או בחירה לכל מטופל אחר כך. אין ברירת מחדל כשאין עמודה
  const [deptMode, setDeptMode] = useState<DeptMode>()
  const [tried, setTried] = useState(false)
  useEffect(() => track('import_open'), [])

  const read = async (f: File | undefined) => {
    if (!f) return
    setBusy(true)
    const r = await readPatientsFile(f, data.patients)
    setBusy(false)
    setFile(f.name)
    if (r.ok) track('import_file', { rows: r.rows.length, good: r.rows.filter((x) => !x.problem).length, bad: r.rows.filter((x) => x.problem).length, dup: r.rows.filter((x) => x.dup).length, no_name: r.rows.filter((x) => !x.name).length })
    else track('import_file', { rows: 0, good: 0, bad: 0 })
    if (r.ok) (setRows(r.rows), setError(undefined), setHasDept(r.hasDept), setDeptMode(r.hasDept ? 'file' : undefined), setTried(false))
    else (setRows(undefined), setError(r.error))
  }
  const deptFor = (r: ImportRow): Dept | undefined => (deptMode === 'shikum' || deptMode === 'family' ? deptMode : deptMode === 'file' ? r.dept : undefined)
  const withDept = (r: ImportRow): ImportRow => {
    const d = deptFor(r)
    return { ...r, dept: d, missing: d || !deptMode ? r.missing : ['אגף', ...r.missing] }
  }
  const good = (rows?.filter((r) => !r.problem) ?? []).map(withDept)
  const bad = rows?.filter((r) => r.problem) ?? []
  const partial = good.filter((r) => r.missing.length).length

  const save = () => {
    setTried(true)
    if (!deptMode) return
    const now = Date.now()
    const add: Patient[] = good.map((r, i) => ({ id: uid(), name: r.name, fileNo: r.fileNo, referralNo: r.referralNo, rate: r.rate, addedAt: now + i, dept: r.dept, validUntil: r.validUntil }))
    setData((d) => ({ ...d, patients: [...d.patients, ...add] }))
    track('import_saved', { n: add.length })
    toast(add.length === 1 ? 'מטופל אחד נוסף. עכשיו מזינים מפגשים ומצרפים סריקה.' : `${add.length} מטופלים נוספו. עכשיו מזינים מפגשים ומצרפים סריקות.`)
    onDone?.(add.map((p) => p.id))
    onClose()
  }
  const template = async () => {
    if (PROTO) return toast('בפרוטוטייפ אין הורדת קבצים. התבנית מצורפת בשיחה.')
    downloadFiles([await templateFile()])
  }
  const pick = () => input.current?.click()
  // אחרי שנבחר קובץ, השורה הזו תמיד מופיעה: גם בתצוגה המקדימה וגם כשיש שגיאה
  const fileRow = file && (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: c.ink2, minWidth: 0 }}>
        <FileSpreadsheet size={18} style={{ flex: '0 0 18px' }} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file}</span>
      </span>
      <Button kind="ghost" icon={<RefreshCw size={16} />} onClick={pick} disabled={busy}>
        {busy ? 'קורא את הקובץ…' : 'בחירת קובץ אחר'}
      </Button>
    </div>
  )

  return (
    <Sheet
      title="ייבוא מטופלים מאקסל"
      icon={<FileSpreadsheet size={20} />}
      wide
      onClose={onClose}
      footer={
        <>
          {rows ? (
            <Button kind="primary" icon={<UserPlus size={18} />} onClick={save} disabled={!good.length}>
              {good.length === 1 ? 'הוספת מטופל אחד' : `הוספת ${good.length} מטופלים`}
            </Button>
          ) : file ? null : (
            <Button kind="primary" icon={<FileSpreadsheet size={18} />} onClick={pick} disabled={busy}>
              {busy ? 'קורא את הקובץ…' : 'בחירת קובץ'}
            </Button>
          )}
          <Button kind="secondary" onClick={onClose}>
            ביטול
          </Button>
        </>
      }
    >
      <input ref={input} type="file" accept=".xlsx,.csv,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden onChange={(e) => (read(e.target.files?.[0]), (e.target.value = ''))} />

      {!rows ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p style={{ margin: 0, fontSize: 15, color: c.ink2, lineHeight: 1.6 }}>
            קובץ אקסל (‎.xlsx) או CSV, עם שורת כותרות ומתחתיה מטופל אחד בכל שורה.
            <br />
            הכלי מזהה את העמודות לפי הכותרות, בכל סדר.
          </p>

          {!file && (
            <Button kind="ghost" icon={<Download size={18} />} onClick={template} style={{ alignSelf: 'flex-start', marginTop: -8, height: 32, padding: '0 8px', marginInlineStart: -8 }}>
              הורדת תבנית אקסל
            </Button>
          )}

          {fileRow}
          {/* אזור ההעלאה: לחיצה או גרירת קובץ */}
          {!file && <button
            onClick={pick}
            onDragOver={(e) => (e.preventDefault(), setOver(true))}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => (e.preventDefault(), setOver(false), read(e.dataTransfer.files[0]))}
            style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: 16, background: over ? c.primarySoft : c.sub, border: `1px dashed ${over ? c.primary : c.line}`, borderRadius: 12, cursor: 'pointer', font: 'inherit', color: c.ink, textAlign: 'start', transition: 'background 160ms cubic-bezier(0.16, 1, 0.3, 1)' }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', background: c.surface, borderRadius: 8, overflow: 'hidden', border: `1px solid ${c.line}` }}>
              {HEADS.map((h, i) => (
                <span key={h} style={{ padding: '8px 12px', fontSize: 13, fontWeight: 600, borderInlineStart: i ? `1px solid ${c.line}` : 'none', background: '#F7F8FA' }}>
                  {h}
                </span>
              ))}
              {['דנה לוי', '118204', '30481', '310', '28.6.2027', 'שיקום נכים'].map((v, i) => (
                <span key={i} style={{ padding: '8px 12px', fontSize: 13, color: c.ink2, borderInlineStart: i ? `1px solid ${c.line}` : 'none', borderTop: `1px solid ${c.line}` }}>
                  {v}
                </span>
              ))}
            </div>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: c.ink2 }}>
              <FileSpreadsheet size={18} />
              גוררים לכאן את הקובץ, או לוחצים לבחירה
            </span>
          </button>}

          {error && (
            <div role="alert" style={{ display: 'flex', gap: 8, padding: '12px 16px', background: c.dangerBg, color: c.danger, borderRadius: 12, fontSize: 14, lineHeight: 1.5 }}>
              <AlertCircle size={18} style={{ flex: '0 0 18px', marginTop: 1 }} />
              <span>{error}</span>
            </div>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {fileRow}

          {good.length > 0 && (
            <section aria-label="האגף של המטופלים" style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 16, borderRadius: 12, background: c.sub }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: c.ink2 }}>האגף של המטופלים</span>
              <RadioList
                label="האגף של המטופלים"
                value={deptMode}
                onChange={setDeptMode}
                error={tried && !deptMode}
                disabled={hasDept ? ['shikum', 'family', 'later'] : ['file']}
                options={[['file', 'לפי הקובץ'], ['shikum', 'כולם לשיקום נכים'], ['family', 'כולם למשפחות שכולות'], ['later', 'אחר כך, לכל מטופל']]}
              />
              {tried && !deptMode ? (
                <span role="alert" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 500, color: c.danger }}>
                  <CircleAlert size={14} /> צריך לבחור אגף לפני ההוספה
                </span>
              ) : (
                <span style={{ fontSize: 12, color: c.ink3 }}>
                  {!hasDept && !deptMode ? 'אין בקובץ עמודת ״אגף״' : deptMode === 'later' ? 'בוחרים אגף לכל מטופל בעמוד המטופלים' : deptMode === 'file' ? 'מטופל בלי אגף בקובץ ייכנס בלי אגף' : 'אגף אחד לכל המטופלים בקובץ'}
                </span>
              )}
            </section>
          )}

          {bad.length > 0 && (
            <Group tone="warn" title={bad.length === 1 ? 'שורה אחת לא תיכנס' : `${bad.length} שורות לא ייכנסו`} rows={bad} />
          )}
          {good.length > 0 ? (
            <Group tone="ok" deptPending={!deptMode} title={good.length === 1 ? 'מטופל אחד יתווסף לרשימת המטופלים' : `${good.length} מטופלים יתווספו לרשימת המטופלים`} rows={good} />
          ) : null}
          {good.length > 0 ? (
            <p style={{ margin: 0, fontSize: 13, color: c.ink2, lineHeight: 1.6 }}>
              הם עוד לא מוכנים לדיווח.
              <br />
              אחרי ההוספה מזינים לכל מטופל את מספר המפגשים של החודש ומצרפים את הטופס הסרוק, ואז הוא עובר ל״מוכנים לדיווח״.
              {partial > 0 && (
                <>
                  <br />
                  {partial === 1 ? 'למטופל אחד חסרים פרטים' : `ל-${partial} מטופלים חסרים פרטים`}. משלימים אותם אחר כך, ועד אז הם לא ייכנסו לדיווח.
                </>
              )}
            </p>
          ) : (
            <p style={{ margin: 0, fontSize: 14, color: c.ink2 }}>אין בקובץ מטופלים חדשים להוספה. אפשר לתקן את הקובץ ולבחור אותו שוב.</p>
          )}
        </div>
      )}
    </Sheet>
  )
}

/** קבוצת שורות על משטח משותף: אלה שייכנסו, ואלה שלא */
function Group({ tone, title, rows, deptPending }: { tone: 'ok' | 'warn'; title: string; rows: ImportRow[]; deptPending?: boolean }) {
  const warn = tone === 'warn'
  return (
    <section style={{ background: warn ? c.warnBg : c.sub, borderRadius: 12, padding: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <h3 style={{ margin: 0, padding: '4px 8px', fontSize: 15, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8, color: warn ? c.warn : c.ink }}>
        {warn ? <AlertCircle size={18} /> : <CheckCircle2 size={18} color={c.ok} />}
        {title}
      </h3>
      <div style={{ background: c.surface, borderRadius: 8, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ color: c.ink2 }}>
              {(warn ? ['שורה', 'שם המטופל', 'הסיבה', 'מספר תיק', 'אגף'] : ['שורה', 'שם המטופל', 'מספר תיק', 'מספר הפנייה', 'סכום למפגש', 'בתוקף עד', 'אגף']).map((h) => (
                <th key={h} style={{ ...td, fontSize: 13, fontWeight: 500, borderBottom: `1px solid ${c.line}` }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.line} style={{ borderTop: `1px solid ${c.line}` }}>
                <td style={{ ...td, color: c.ink2, fontVariantNumeric: 'tabular-nums' }}>{r.line}</td>
                <td style={{ ...td, fontWeight: 500 }}>{r.name || <Empty />}</td>
                {warn ? (
                  <>
                    {/* שורה שלא תיכנס: הסיבה ליד השם, ורק הפרטים שעוזרים למצוא אותה בקובץ */}
                    <td style={{ ...td, color: c.warn, fontWeight: 500 }}>{r.problem}</td>
                    <td style={{ ...td, fontVariantNumeric: 'tabular-nums' }}>{r.fileNo || <Empty />}</td>
                    <td style={td}>{r.dept ? DEPT_SHORT[r.dept] : <span style={{ color: c.ink3 }}>{r.deptText || 'לא הוזן'}</span>}</td>
                  </>
                ) : (
                  <>
                    <td style={{ ...td, fontVariantNumeric: 'tabular-nums' }}>{r.fileNo || <Empty flag />}</td>
                    <td style={{ ...td, fontVariantNumeric: 'tabular-nums' }}>{r.referralNo || <Empty flag />}</td>
                    <td style={{ ...td, fontVariantNumeric: 'tabular-nums' }}>{r.rate > 0 ? ils(r.rate) : <Empty flag />}</td>
                    <td style={{ ...td, fontVariantNumeric: 'tabular-nums' }}>{r.validUntil ? fmtDate(r.validUntil) : <span style={{ color: c.ink3 }}>{r.validText ? 'לא זוהה' : 'לא הוזן'}</span>}</td>
                    <td style={td}>{r.dept ? DEPT_SHORT[r.dept] : deptPending ? <span style={{ color: c.ink4 }}>לא נבחר</span> : <Empty flag />}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

// flag: פרט חסר במטופל שייכנס, כדי שיבלוט שצריך להשלים אותו
const Empty = ({ flag }: { flag?: boolean }) => <span style={{ color: flag ? c.warn : c.ink3, fontWeight: flag ? 500 : 400 }}>חסר</span>

type DeptMode = 'file' | Dept | 'later'
