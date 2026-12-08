import { report, track } from '../usage'
import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, ChevronLeft, Download, FileOutput, FileText, Folder, Share2, Table2 } from 'lucide-react'
import type { Ctx } from '../App'
import { Button, c, Sheet } from '../ui'
import { calc, DEPT_LABEL, fmtDate, ils, KIND_LABEL, monthLabel, refOf, safeName, todayIso, vatOf, type Dept, type Invoice, type InvoiceKind, type Patient } from '../model'
import { Field } from '../ui'
import { RadioList } from './deptParts'
import { asPdfBytes, elementToPdf } from '../pdf'
import { canShareFiles, downloadFiles, pdfFile, shareFiles } from '../files'
import * as vault from '../vault'
import { PROTO } from '../proto'

const MAX = 20

/** הפקת הדיווח: רק המטופלים שסומנו. בכל תיקייה הטבלה ו-PDF של הסריקה של כל מטופל */
export default function ReportSheet({ ctx, list, onClose, onDone }: { ctx: Ctx; list: Patient[]; onClose: () => void; onDone: () => void }) {
  const { month, data, setData } = ctx
  const prev = data.invoices?.[month] ?? []
  const [date, setDate] = useState(prev[0]?.date ?? todayIso())
  const [saved, setSaved] = useState<Set<number>>(new Set())
  // סוג ומספר לכל טבלה. בהפקה חוזרת נשאר מה שנשמר בפעם הקודמת
  const [kinds, setKinds] = useState<Record<string, InvoiceKind>>(() => Object.fromEntries(prev.map((x) => [x.key, x.kind])))
  // טבלה חדשה: הסוג של הטבלה האחרונה שנשמרה (בכל חודש). בפעם הראשונה: חשבונית מס
  const [lastKind] = useState(() => Object.values(data.invoices ?? {}).flat().sort((a, b) => (b.at ?? 0) - (a.at ?? 0))[0]?.kind)
  const [nos, setNos] = useState<Record<string, string>>(() => Object.fromEntries(prev.map((x) => [x.key, x.no])))
  // הטבלאות של החודש כפי שנשמרו בחלון הזה
  const session = useRef<Invoice[] | null>(null)

  // טבלה נפרדת לכל אגף, ועד 20 מטופלים בכל טבלה
  const batches: { dept: Dept; list: Patient[]; part: number; parts: number; key: string }[] = []
  for (const d of ['shikum', 'family'] as const) {
    const of = list.filter((p) => p.dept === d)
    const parts = Math.ceil(of.length / MAX)
    for (let i = 0; i < parts; i++) batches.push({ dept: d, list: of.slice(i * MAX, (i + 1) * MAX), part: i + 1, parts, key: `${d}-${i + 1}` })
  }
  const depts = [...new Set(batches.map((b) => b.dept))]

  /**
   * אותו סוג ומספר כבר שימשו לטבלה אחרת. חוסמים רק אם היא כבר סומנה כשולמה;
   * אחרת זו כנראה אותה חשבונית שעודכנה ועוד לא נשלחה, ורק מציינים את זה.
   */
  const conflict = (key: string): { paid: boolean; where: string } | undefined => {
    const n = nos[key]?.trim()
    const k = kinds[key]
    if (!n || !k) return
    const other = batches.find((b) => b.key !== key && kinds[b.key] === k && nos[b.key]?.trim() === n)
    if (other) return { paid: false, where: other.dept === batches.find((b) => b.key === key)?.dept ? `בטבלה ${other.part}` : `ב${DEPT_LABEL[other.dept]}` }
    for (const [m, list] of Object.entries(data.invoices ?? {})) {
      const hit = list.find((x) => x.kind === k && x.no === n && !(m === month && x.key === key))
      if (hit) return { paid: !!hit.paidAt, where: `ב${monthLabel(m)}` }
    }
  }
  const record = (inv: Invoice) => {
    const old = prev.find((x) => x.key === inv.key && x.no === inv.no && x.kind === inv.kind)
    // טבלאות של אגף אחר נשארות. של האגף הזה: מה שלא שייך לדיווח הזה יורד, והשאר נשאר עד שנשמר מחדש
    const base = session.current ?? prev.filter((x) => !depts.includes(x.dept) || batches.some((bt) => bt.key === x.key))
    const next = [...base.filter((x) => x.key !== inv.key), { ...inv, paidAt: old?.paidAt }].sort((x, y) => (x.dept === y.dept ? x.key.localeCompare(y.key) : x.dept === 'shikum' ? -1 : 1))
    session.current = next
    setData((d) => ({ ...d, invoices: { ...(d.invoices ?? {}), [month]: next } }))
  }

  return (
    <Sheet
      title={`הפקת דיווח · ${depts.length === 1 ? DEPT_LABEL[depts[0]] + ' · ' : ''}${monthLabel(month)}`}
      icon={<FileOutput size={20} />}
      sub={
        batches.length > 1
          ? `עד ${MAX} מטופלים בטבלה. כל טבלה היא חשבונית נפרדת.`
          : 'הטבלה והסריקות נשמרות בתיקייה אחת, מוכנות להעלאה.'
      }
      onClose={onClose}
      wide
    >
      <section aria-label="תאריך הטבלה" style={{ background: c.sub, borderRadius: 12, padding: 16, display: 'grid', gridTemplateColumns: ctx.wide ? 'minmax(0, 240px)' : '1fr', gap: 24 }}>
        <Field label="תאריך הטבלה" type="date" value={date} onChange={setDate} dirLtr hint={batches.length > 1 ? 'מופיע בראש כל הטבלאות' : 'מופיע בראש הטבלה'} error={!date ? 'חסר תאריך' : undefined} />
      </section>
      {batches.map((b, i) => {
        const cf = conflict(b.key)
        return (
          <Batch
            key={b.key}
            ctx={ctx}
            list={b.list}
            dept={b.dept}
            part={b.part}
            parts={b.parts}
            kind={kinds[b.key] ?? lastKind ?? 'tax'}
            fromLast={!kinds[b.key] && !!lastKind}
            setKind={(k) => setKinds((x) => ({ ...x, [b.key]: k }))}
            date={date}
            no={nos[b.key] ?? ''}
            setNo={(v) => {
              // נתוני שימוש: מספר החשבונית הראשון שהוזן מסיים את שלב החשבונית
              if (v && !Object.values(nos).some(Boolean)) (track('report_invoice'), report.step('save'))
              setNos((x) => ({ ...x, [b.key]: v }))
            }}
            noError={cf?.paid ? 'מספר של חשבונית ששולמה' : undefined}
            noWarn={cf && !cf.paid ? `המספר כבר שימש ${cf.where}` : undefined}
            onRecord={(inv) => record({ ...inv, key: b.key })}
            saved={saved.has(i)}
            onSaved={() => {
              const n = new Set(saved).add(i)
              setSaved(n)
              // כשכל הטבלאות נשמרו, יוצאים ממצב הבחירה
              if (n.size === batches.length) {
                // נתוני שימוש: כמה מטופלים וטבלאות, וכמה פעמים מספר המפגשים שזוהה בסריקה תאם למה שהוזן
                const found = list.map((p) => ctx.scans.find((x) => x.id === data.months[month]?.[p.id]?.scanId)?.sig?.count).map((f, k) => [f, data.months[month]?.[list[k].id]?.signed] as const).filter(([f]) => typeof f === 'number')
                report.saved({ patients: list.length, tables: batches.length, detect_match: found.filter(([f, sgn]) => f === sgn).length, detect_fixed: found.filter(([f, sgn]) => f !== sgn).length })
                onDone()
              }
            }}
          />
        )
      })}
    </Sheet>
  )
}

type BatchProps = {
  ctx: Ctx
  list: Patient[]
  dept: Dept
  part: number
  parts: number
  kind: InvoiceKind
  fromLast: boolean
  setKind: (k: InvoiceKind) => void
  date: string
  no: string
  setNo: (v: string) => void
  noError?: string
  noWarn?: string
  onRecord: (inv: Omit<Invoice, 'key'>) => void
  saved: boolean
  onSaved: () => void
}

function Batch({ ctx, list, dept, part, parts, kind, fromLast, setKind, date, no, setNo, noError, noWarn, onRecord, saved, onSaved }: BatchProps) {
  const { data, month, wide, toast } = ctx
  const ref = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const [tried, setTried] = useState(false)
  const s = data.settings
  const entries = data.months[month] ?? {}
  const amount = (p: Patient) => {
    const r = calc(p, entries[p.id], vatOf(data, month))
    return s.tableAmount === 'total' ? r.total : r.base
  }
  const sum = list.reduce((a, p) => a + amount(p), 0)
  const partName = parts > 1 ? `_חלק${part}` : ''
  const kindLabel = KIND_LABEL[kind]
  const n = no.trim()
  const tableName = `${kindLabel.replace(/ /g, '_')}_${n || 'מספר'}.pdf`
  const folderName = `דיווח_${month}_${dept === 'shikum' ? 'שיקום_נכים' : 'משפחות_שכולות'}${partName}`
  const noErr = tried && !n ? 'חסר מספר חשבונית' : noError
  const scanOf = (p: Patient) => ctx.scans.find((x) => x.id === entries[p.id]?.scanId)
  const scanName = (p: Patient) => `${safeName(refOf(p, entries[p.id]) || p.fileNo)}_${safeName(p.name)}_${month}.pdf`
  const withScan = list.filter((p) => scanOf(p))
  const nScans = withScan.length
  const share = !wide && canShareFiles([new File([], 'x.pdf', { type: 'application/pdf' })])

  const save = async () => {
    setTried(true)
    if (!date || !n || noError) return
    const inv = { dept, kind, no: n, date, ids: list.map((p) => p.id), total: Math.round(sum * 100) / 100, at: Date.now() }
    if (PROTO) {
      onRecord(inv)
      toast(`בגרסה האמיתית נשמרים ${nScans + 1} קבצים בתיקייה ״${vault.folderLabel()}״ › ${vault.TABLE_DIR} › ${folderName}. בפרוטוטייפ אין שמירה.`)
      return onSaved()
    }
    setBusy(true)
    try {
      const f = pdfFile(await elementToPdf(ref.current!), tableName)
      // כל סריקה כ-PDF רגיל (לא מוצפן), כדי שאפשר יהיה להעלות אותה לאתר המשרד
      const files = [f, ...(await Promise.all(withScan.map(async (p) => pdfFile(await asPdfBytes(scanOf(p)!.blob), scanName(p)))))]
      const root = await vault.tablesDir()
      if (root) {
        const dir = await root.getDirectoryHandle(folderName, { create: true })
        for (const x of files) {
          const w = await (await dir.getFileHandle(x.name, { create: true })).createWritable()
          await w.write(x)
          await w.close()
        }
        toast(`נשמרו ${files.length} קבצים בתיקייה ״${vault.folderLabel()}״ › ${vault.TABLE_DIR} › ${folderName}`)
      } else if (share) await shareFiles(files, `דיווח ${monthLabel(month)}`)
      else {
        await downloadFiles(files)
        toast(`${files.length} קבצים נשמרו בתיקיית ההורדות`)
      }
      onRecord(inv)
      onSaved()
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') toast('השמירה לא הצליחה. נסו שוב.')
    }
    setBusy(false)
  }

  const what = nScans === 0 ? 'הטבלה' : nScans === 1 ? 'הטבלה וסריקה אחת' : `הטבלה ו-${nScans} סריקות`
  const label = saved ? `שמירה חוזרת של ${what}` : `שמירת ${what}`

  return (
    <div style={{ background: c.surface, borderRadius: 12, overflow: 'hidden', border: `1px solid ${c.line}` }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: 16, flexWrap: 'wrap', borderBottom: `1px solid ${c.line}` }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
            {DEPT_LABEL[dept]}
            {parts > 1 && <span style={{ fontWeight: 400, color: c.ink2 }}>· טבלה {part} מתוך {parts}</span>}
            {saved && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, height: 24, padding: '0 8px', borderRadius: 999, background: c.okBg, color: c.ok, fontSize: 13, fontWeight: 500 }}>
                <CheckCircle2 size={14} /> נשמרה
              </span>
            )}
          </span>
          <span style={{ fontSize: 14, color: c.ink2 }}>
            {list.length === 1 ? 'מטופל אחד' : `${list.length} מטופלים`} · {nScans + 1} קובצי PDF
          </span>
        </div>
        <Button kind={saved ? undefined : 'primary'} icon={share ? <Share2 size={18} /> : <Download size={18} />} onClick={save} disabled={busy}>
          {busy ? 'מכין את הקובץ…' : label}
        </Button>
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16, padding: 16, flexWrap: 'wrap', borderBottom: `1px solid ${c.line}` }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: c.ink2 }}>סוג החשבונית</span>
          <div style={{ minHeight: 48, display: 'flex', alignItems: 'center' }}>
            <RadioList label={`סוג החשבונית של ${DEPT_LABEL[dept]}`} value={kind} onChange={setKind} options={[['tax', KIND_LABEL.tax], ['deal', KIND_LABEL.deal]]} />
          </div>
          <span style={{ fontSize: 12, color: c.ink3 }}>
            {fromLast ? 'כמו בטבלה הקודמת · ' : ''}
            {kind === 'deal' ? 'חשבונית מס תצא אחרי התשלום' : 'המע״מ משולם עכשיו'}
          </span>
        </div>
        <div style={{ flex: '1 1 200px', maxWidth: 240, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Field label={`מספר ה${kindLabel}`} value={no} onChange={(v) => setNo(v.replace(/[^\d]/g, ''))} inputMode="numeric" dirLtr error={noErr} hint={undefined} />
          {!noErr && noWarn && (
            <span role="status" style={{ display: 'flex', gap: 6, fontSize: 12, fontWeight: 500, color: c.warn, lineHeight: 1.5 }}>
              <AlertTriangle size={14} style={{ flex: '0 0 14px', marginTop: 2 }} /> {noWarn}
            </span>
          )}
        </div>
      </div>

      {/* מה יישמר: התיקייה והקבצים שבה */}
      <Files folder={[vault.folderLabel(), vault.TABLE_DIR, folderName]} table={tableName} scans={withScan.map(scanName)} />

      {/* התצוגה הזו היא גם מה שנשמר כ-PDF */}
      <FitBox>
        <div ref={ref} dir="rtl" style={{ width: 720, margin: '0 auto', background: '#fff', padding: 32, fontFamily: "'IBM Plex Sans Hebrew', Arial, sans-serif", color: '#111' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, marginBottom: 16 }}>
            <div>
              <div style={{ fontSize: 13 }}>לכבוד: משרד הביטחון, {DEPT_LABEL[dept]}</div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 8 }}>
                {kindLabel} מס׳ {n || '____'}
              </div>
              <div style={{ fontSize: 14, marginTop: 4 }}>דיווח טיפולים · {monthLabel(month)}</div>
              {s.therapistName && <div style={{ fontSize: 14, marginTop: 4 }}>{s.therapistName}</div>}
            </div>
            <div style={{ fontSize: 13, textAlign: 'left', lineHeight: 1.7 }}>
              <div>תאריך: {date ? fmtDate(date) : '____'}</div>
              {parts > 1 && <div>חלק {part} מתוך {parts}</div>}
            </div>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr>
                {['#', 'שם', 'מספר תיק', 'מספר הפנייה', s.tableAmount === 'total' ? 'סכום (כולל מע״מ)' : 'סכום (לפני מע״מ)'].map((h) => (
                  <th key={h} style={{ textAlign: 'right', padding: '8px', borderBottom: '2px solid #111', fontWeight: 600 }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((p, i) => (
                <tr key={p.id}>
                  <td style={td}>{i + 1}</td>
                  <td style={td}>{p.name}</td>
                  <td style={td}>{p.fileNo}</td>
                  <td style={td}>{refOf(p, entries[p.id])}</td>
                  <td style={td}>{ils(amount(p))}</td>
                </tr>
              ))}
              <tr>
                <td style={{ ...td, fontWeight: 700, borderBottom: 'none' }} colSpan={4}>
                  סה״כ
                </td>
                <td style={{ ...td, fontWeight: 700, borderBottom: 'none' }}>{ils(sum)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </FitBox>
    </div>
  )
}

/** מקטין את התצוגה המקדימה כך שכל הטבלה נראית גם בנייד; הקובץ עצמו נשמר בגודל מלא */
function FitBox({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  useEffect(() => {
    const el = box.current!
    const ro = new ResizeObserver(() => setZoom(Math.min(1, (el.clientWidth - 32) / 720)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={box} style={{ background: c.sub, padding: 16 }}>
      <div style={{ zoom }}>{children}</div>
    </div>
  )
}

const td = { padding: '8px', borderBottom: '1px solid #ccc', fontVariantNumeric: 'tabular-nums' as const }

function Files({ folder, table, scans }: { folder: string[]; table: string; scans: string[] }) {
  const [all, setAll] = useState(false)
  const shown = all ? scans : scans.slice(0, 3)
  const row = (icon: React.ReactNode, name: string, note?: string) => (
    <li key={name} style={{ display: 'flex', alignItems: 'center', gap: 8, height: 32, fontSize: 14 }}>
      <span style={{ color: c.ink3, display: 'flex' }}>{icon}</span>
      <span title={name} style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name.replace(/\.pdf$/, '').replace(/_/g, ' · ')}</span>
      {note && <span style={{ fontSize: 12, color: c.ink3 }}>{note}</span>}
    </li>
  )
  return (
    <div style={{ padding: 16, borderBottom: `1px solid ${c.line}`, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, color: c.ink2, flexWrap: 'wrap' }}>
        <Folder size={16} style={{ color: c.primary }} />
        {folder.map((f, i) => (
          <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: i === folder.length - 1 ? 600 : 400, color: i === folder.length - 1 ? c.ink : c.ink2 }}>
            {i > 0 && <ChevronLeft size={14} style={{ color: c.ink4 }} />}
            {f}
          </span>
        ))}
      </span>
      <ul style={{ listStyle: 'none', margin: 0, padding: '4px 12px', background: c.sub, borderRadius: 10 }}>
        {row(<Table2 size={16} />, table, 'הטבלה')}
        {shown.map((n) => row(<FileText size={16} />, n, 'סריקה'))}
        {scans.length > 3 && (
          <li style={{ height: 32, display: 'flex', alignItems: 'center' }}>
            <button className="link-btn" onClick={() => setAll(!all)} style={{ border: 'none', background: 'transparent', padding: 0, font: 'inherit', fontSize: 13, fontWeight: 600, color: c.primary, cursor: 'pointer' }}>
              {all ? 'הצגת פחות' : `הצגת כל ${scans.length} הסריקות`}
            </button>
          </li>
        )}
      </ul>
    </div>
  )
}
