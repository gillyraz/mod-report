import page from './dashboard.html'

/*
 * הדשבורד של גילי. מוגן ב-Cloudflare Access: רק המייל שלה מקבל קוד כניסה.
 * בנוסף לשער של Access, כל בקשה נבדקת כאן: חייב להיות אסימון Access תקף לאפליקציה הזו.
 */
type Env = { DB: D1Database; TEAM_DOMAIN: string; POLICY_AUD: string; DEV?: string }

const ID = /^[0-9A-F]{4}-[0-9A-F]{4}$/
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })

// ---------- בדיקת האסימון של Cloudflare Access ----------
let keys: { at: number; list: (JsonWebKey & { kid: string })[] } | null = null
const b64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (ch) => ch.charCodeAt(0))

async function allowed(req: Request, env: Env): Promise<boolean> {
  if (env.DEV === '1') return true
  if (!env.TEAM_DOMAIN || !env.POLICY_AUD) return false
  const jwt = req.headers.get('cf-access-jwt-assertion')
  if (!jwt) return false
  const [h, p, s] = jwt.split('.')
  if (!h || !p || !s) return false
  try {
    const head = JSON.parse(new TextDecoder().decode(b64(h)))
    const claims = JSON.parse(new TextDecoder().decode(b64(p)))
    const team = `https://${env.TEAM_DOMAIN}`
    if (claims.iss !== team) return false
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud]
    if (!aud.includes(env.POLICY_AUD)) return false
    if (!(claims.exp * 1000 > Date.now())) return false
    if (!keys || Date.now() - keys.at > 3600_000) {
      const r = await fetch(`${team}/cdn-cgi/access/certs`)
      keys = { at: Date.now(), list: (await r.json<{ keys: (JsonWebKey & { kid: string })[] }>()).keys }
    }
    const jwk = keys.list.find((k) => k.kid === head.kid)
    if (!jwk || head.alg !== 'RS256') return false
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64(s), new TextEncoder().encode(`${h}.${p}`))
  } catch {
    return false
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (!(await allowed(req, env))) return new Response('אין גישה', { status: 403, headers: { 'content-type': 'text/plain; charset=utf-8' } })
    const url = new URL(req.url)
    if (url.pathname === '/' && req.method === 'GET')
      return new Response(page, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer' } })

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
