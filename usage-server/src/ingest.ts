import { EVENTS, n, type Kind } from '../../src/usageEvents'

/*
 * קליטת נתוני שימוש. פתוח לכולם, אבל מקבל רק:
 *  - מזהה בפורמט XXXX-XXXX, env מתוך prod/staging, גרסה קצרה
 *  - אירועים מהרשימה הסגורה, ובתוכם רק מספרים או מילה מרשימה קבועה. כל שדה אחר נזרק.
 * כתובת ה-IP לא נשמרת.
 */
type Env = { DB: D1Database; ORIGINS: string }

const ID = /^[0-9A-F]{4}-[0-9A-F]{4}$/
const MAX_BODY = 64_000

function cors(req: Request, env: Env) {
  const o = req.headers.get('origin') ?? ''
  const ok = env.ORIGINS.split(',').map((x) => x.trim()).includes(o)
  return ok ? { 'access-control-allow-origin': o, 'access-control-allow-methods': 'POST', vary: 'origin' } : {}
}

export function clean(e: string, p: unknown): Record<string, number | string> | null {
  const spec = (EVENTS as Record<string, Record<string, Kind>>)[e]
  if (!spec) return null
  const out: Record<string, number | string> = {}
  if (p && typeof p === 'object') {
    for (const [k, v] of Object.entries(p as Record<string, unknown>)) {
      const kind = spec[k]
      if (kind === n && typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e9) out[k] = Math.round(v)
      else if (Array.isArray(kind) && typeof v === 'string' && kind.includes(v)) out[k] = v
    }
  }
  return out
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const h = cors(req, env)
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h })
    if (req.method !== 'POST') return new Response('', { status: 405, headers: h })
    const text = await req.text()
    if (text.length > MAX_BODY) return new Response('too big', { status: 400, headers: h })
    let body: { id?: unknown; env?: unknown; v?: unknown; ev?: unknown }
    try {
      body = JSON.parse(text)
    } catch {
      return new Response('bad json', { status: 400, headers: h })
    }
    const id = String(body.id ?? '')
    const where = body.env === 'staging' ? 'staging' : body.env === 'prod' ? 'prod' : ''
    const v = String(body.v ?? '').slice(0, 20).replace(/[^\d :-]/g, '')
    if (!ID.test(id) || !where || !Array.isArray(body.ev)) return new Response('bad', { status: 400, headers: h })
    const now = Date.now()
    const rows = (body.ev as unknown[]).slice(0, 100).flatMap((x) => {
      const r = x as { e?: unknown; t?: unknown; sid?: unknown; p?: unknown }
      const e = String(r.e ?? '')
      const p = clean(e, r.p)
      const t = Number(r.t)
      const sid = String(r.sid ?? '')
      // אירוע לא מוכר, זמן לא הגיוני או מזהה פתיחה לא תקין: נזרק
      if (!p || !Number.isFinite(t) || t < now - 90 * 864e5 || t > now + 864e5 || !/^[0-9a-f]{8}$/.test(sid)) return []
      return [env.DB.prepare('INSERT INTO events (install, env, v, e, t, sid, p) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, where, v, e, Math.round(t), sid, Object.keys(p).length ? JSON.stringify(p) : null)]
    })
    if (rows.length) await env.DB.batch(rows)
    return new Response('ok', { headers: h })
  },
}
