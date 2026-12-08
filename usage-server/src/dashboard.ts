import page from './dashboard.html'

import login from './login.html'

/*
 * הדשבורד של גילי. מוגן בסיסמה שרק היא יודעת (סוד DASH_PASSWORD ב-Cloudflare, מגיע מסוד DASHBOARD_PASSWORD ב-GitHub).
 * אחרי כניסה נשמרת עוגייה חתומה ל-30 יום. בלי סיסמה מוגדרת, אף אחד לא נכנס.
 */
type Env = { DB: D1Database; DASH_PASSWORD?: string; DEV?: string }

const ID = /^[0-9A-F]{4}-[0-9A-F]{4}$/
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })
const DAYS = 30
const enc = new TextEncoder()
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')

async function sign(env: Env, msg: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode('mod-report-dashboard:' + env.DASH_PASSWORD), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(msg)))
}
// השוואה בזמן קבוע
function same(a: string, b: string) {
  const x = enc.encode(a), y = enc.encode(b)
  let d = x.length ^ y.length
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0)
  return d === 0
}
async function allowed(req: Request, env: Env): Promise<boolean> {
  if (env.DEV === '1') return true
  if (!env.DASH_PASSWORD) return false
  const m = /(?:^|;\s*)s=(\d+)\.([0-9a-f]{64})/.exec(req.headers.get('cookie') ?? '')
  if (!m || Number(m[1]) < Date.now()) return false
  return same(m[2], await sign(env, m[1]))
}
const html = (body: string, status = 200, extra: Record<string, string> = {}) =>
  new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', ...extra } })
const loginPage = (error: string, status = 200) => html(login.replace('<!--error-->', error), status)

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    if (url.pathname === '/login' && req.method === 'POST') {
      const pw = String((await req.formData().catch(() => null))?.get('password') ?? '')
      if (!env.DASH_PASSWORD) return loginPage('<p class="err" role="alert">עדיין לא הוגדרה סיסמה לדשבורד</p>', 503)
      if (!same(pw, env.DASH_PASSWORD)) {
        await new Promise((r) => setTimeout(r, 1000)) // מאט ניחושים
        return loginPage('<p class="err" role="alert">הסיסמה לא נכונה</p>', 401)
      }
      const exp = String(Date.now() + DAYS * 86400_000)
      return new Response(null, { status: 303, headers: { location: '/', 'set-cookie': `s=${exp}.${await sign(env, exp)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Strict` } })
    }
    if (url.pathname === '/logout')
      return new Response(null, { status: 303, headers: { location: '/', 'set-cookie': 's=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict' } })
    if (!(await allowed(req, env))) {
      if (url.pathname === '/' && req.method === 'GET') return loginPage('')
      return json({ error: 'login' }, 401)
    }
    if (url.pathname === '/' && req.method === 'GET') return html(page)

    // כל האירועים מתקופה, לסביבה אחת. הכמויות קטנות, אז החישובים נעשים בדפדפן
    if (url.pathname === '/api/data' && req.method === 'GET') {
      const where = url.searchParams.get('env') === 'staging' ? 'staging' : 'prod'
      const from = Number(url.searchParams.get('from')) || 0
      const [ev, inst, all] = await env.DB.batch([
        env.DB.prepare('SELECT install, v, e, t, sid, p FROM events WHERE env = ? AND t >= ? ORDER BY t LIMIT 100000').bind(where, from),
        env.DB.prepare('SELECT install, label, excluded FROM installs'),
        env.DB.prepare('SELECT install, MIN(t) AS first, MAX(t) AS last, MAX(v) AS v FROM events WHERE env = ? GROUP BY install').bind(where),
      ])
      return json({ events: ev.results, labels: inst.results, installs: all.results })
    }
    // שם למחשב, והאם לכלול אותו בנתונים
    if (url.pathname === '/api/install' && req.method === 'POST') {
      const b = await req.json<{ install?: string; label?: string; excluded?: boolean }>().catch(() => ({}) as Record<string, never>)
      if (!b.install || !ID.test(b.install)) return json({ error: 'bad id' }, 400)
      await env.DB.prepare('INSERT INTO installs (install, label, excluded) VALUES (?1, ?2, ?3) ON CONFLICT(install) DO UPDATE SET label = ?2, excluded = ?3')
        .bind(b.install, String(b.label ?? '').slice(0, 60), b.excluded ? 1 : 0)
        .run()
      return json({ ok: true })
    }
    return new Response('', { status: 404 })
  },
}
