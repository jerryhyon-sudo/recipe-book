// 레시피북의 좋아요와 별로예요 수를 모으는 서버. 저장소는 Cloudflare D1.
// GET  /  모든 메뉴의 수 {id:[좋아요, 별로예요]}
// POST /  {id, who, v}  v는 1 좋아요, -1 별로예요, 0 취소. who는 기기마다 만든 임의 번호라 누구인지 알 수 없다.
const ORIGIN = 'https://jerryhyon-sudo.github.io';
const ID = /^(ryu|lee|cha|kim|paik|our)-\d{3}$/;
const WHO = /^[0-9a-f-]{36}$/;
const PER_MINUTE = 30;

const TABLES = [
  'CREATE TABLE IF NOT EXISTS vote (id TEXT, who TEXT, v INTEGER NOT NULL, PRIMARY KEY (id, who)) WITHOUT ROWID',
  'CREATE TABLE IF NOT EXISTS total (id TEXT PRIMARY KEY, up INTEGER NOT NULL, down INTEGER NOT NULL) WITHOUT ROWID',
];
let ready;
const tables = (db) => (ready ??= db.batch(TABLES.map((t) => db.prepare(t))).catch((e) => { ready = undefined; throw e; }));

const recent = new Map();
function tooMany(ip) {
  const now = Date.now();
  const hits = (recent.get(ip) || []).filter((t) => now - t < 60000);
  hits.push(now);
  if (recent.size > 1000) recent.clear();
  recent.set(ip, hits);
  return hits.length > PER_MINUTE;
}

export default {
  async fetch(request, env) {
    const headers = {
      'access-control-allow-origin': ORIGIN,
      'access-control-allow-headers': 'content-type',
      'access-control-allow-methods': 'GET, POST',
      'cache-control': 'no-store',
      vary: 'origin',
    };
    const answer = (body, status = 200) => Response.json(body, { status, headers });
    const origin = request.headers.get('origin');

    try {
      // 배포한 뒤 주소를 직접 열었을 때 보이는 확인 화면
      if (request.method === 'GET' && !origin) {
        await tables(env.DB);
        return new Response('레시피북 좋아요 저장소가 켜져 있습니다. 이 화면의 주소를 복사해 주세요.', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
      }
      if (origin !== ORIGIN) return answer({ error: 'origin' }, 403);
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
      if (request.method === 'GET') {
        await tables(env.DB);
        const { results } = await env.DB.prepare('SELECT id, up, down FROM total').all();
        return answer(Object.fromEntries(results.map((r) => [r.id, [r.up, r.down]])));
      }
      if (request.method !== 'POST') return answer({ error: 'method' }, 405);
      if (tooMany(request.headers.get('cf-connecting-ip') || '')) return answer({ error: 'limit' }, 429);

      let body;
      try { body = await request.json(); } catch { return answer({ error: 'json' }, 400); }
      const { id, who, v } = body || {};
      if (!ID.test(id) || !WHO.test(who) || ![1, 0, -1].includes(v)) return answer({ error: 'input' }, 400);

      await tables(env.DB);
      // 한 묶음으로 처리되어 동시에 눌러도 수가 어긋나지 않는다
      const out = await env.DB.batch([
        v
          ? env.DB.prepare('INSERT INTO vote (id, who, v) VALUES (?1, ?2, ?3) ON CONFLICT (id, who) DO UPDATE SET v = ?3').bind(id, who, v)
          : env.DB.prepare('DELETE FROM vote WHERE id = ?1 AND who = ?2').bind(id, who),
        env.DB.prepare('INSERT OR REPLACE INTO total (id, up, down) SELECT ?1, COUNT(CASE WHEN v = 1 THEN 1 END), COUNT(CASE WHEN v = -1 THEN 1 END) FROM vote WHERE id = ?1').bind(id),
        env.DB.prepare('SELECT up, down FROM total WHERE id = ?1').bind(id),
      ]);
      const t = out[2].results[0];
      return answer({ id, n: [t.up, t.down] });
    } catch (e) {
      console.error(e);
      return answer({ error: 'db' }, 503);
    }
  },
};
