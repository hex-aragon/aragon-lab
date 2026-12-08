import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { validate, isAllowedOrigin } from '../api/subscribe.js';
import { run } from '../scripts/project.mjs';
import { parseFeed } from '../automation/lib/feed.mjs';
import { check } from '../automation/lib/http.mjs';
import { buildHanja, buildFortune } from '../automation/daily-card.mjs';
import { todayKST, seeded } from '../automation/lib/util.mjs';

const projects = () => JSON.parse(readFileSync(new URL('../site/projects.json', import.meta.url), 'utf8'));

test('구독 입력 검증', () => {
  assert.equal(validate({ email: 'bad', consent: true }).error, 'bad_email');
  assert.equal(validate({ email: 'a@b.co', consent: false }).error, 'no_consent');
  assert.equal(validate({ email: 'a@b.co', consent: true, company: 'x' }).spam, true);
  const ok = validate({ email: ' A@B.co ', consent: true, topics: ['game', 'evil', 'hanja'], source: 'w-seoye<script>' }).value;
  assert.equal(ok.email, 'a@b.co');
  assert.deepEqual(ok.topics, ['game', 'hanja']);
  assert.equal(ok.source, 'w-seoyescript');
});

test('허용 출처(CORS)', () => {
  assert.ok(isAllowedOrigin('https://seoye.vercel.app'));
  assert.ok(isAllowedOrigin('https://hex-aragon.github.io'));
  assert.ok(isAllowedOrigin('https://sef.kr'));
  assert.ok(!isAllowedOrigin('https://evil.example'));
  assert.ok(!isAllowedOrigin('https://vercel.app.evil.example'));
  assert.ok(isAllowedOrigin('https://my.site', 'my.site,other.site'));
  assert.ok(!isAllowedOrigin('https://seoye.vercel.app', 'my.site'));
});

test('기관 사례 숨기기·보이기·추가·삭제', () => {
  const d = projects();
  run(d, ['hide', 'psea']);
  assert.equal(d.projects.find(p => p.id === 'psea').visible, false);
  run(d, ['show', 'psea']);
  assert.equal(d.projects.find(p => p.id === 'psea').visible, true);
  run(d, ['add-client', 'acme', '에이크미', '사내 포털 구축', 'https://acme.example']);
  assert.equal(d.projects.find(p => p.id === 'acme').section, 'client');
  assert.throws(() => run(d, ['add-client', 'acme', 'x', 'y', 'https://z.example']));
  assert.throws(() => run(d, ['add-client', 'bad', 'x', 'y', 'http://insecure']));
  run(d, ['remove', 'acme']);
  assert.ok(!d.projects.some(p => p.id === 'acme'));
  assert.throws(() => run(d, ['hide', 'nope']));
});

test('projects.json 무결성', () => {
  const d = projects();
  const ids = d.projects.map(p => p.id);
  assert.equal(new Set(ids).size, ids.length, 'id 중복');
  for (const p of d.projects) assert.match(p.url, /^https:\/\//, p.id);
  assert.equal(d.monetization.enabled, false, '면책 전에는 수익화 off');
  for (const id of ['psea', 'sef', 'fda']) assert.equal(d.projects.find(p => p.id === id).section, 'client');
});

test('RSS·Atom 파싱', () => {
  const rss = `<rss><channel><item><title>Hello &amp; world</title><link>https://a.example/1</link><pubDate>Mon, 07 Dec 2026 10:00:00 GMT</pubDate><description><![CDATA[<p>Body</p>]]></description></item></channel></rss>`;
  const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Atom post</title><link rel="alternate" href="https://b.example/2"/><updated>2026-12-06T00:00:00Z</updated><summary>Sum</summary></entry></feed>`;
  const r = parseFeed(rss, 'R')[0];
  assert.equal(r.title, 'Hello & world'); assert.equal(r.link, 'https://a.example/1'); assert.equal(r.summary, 'Body');
  const a = parseFeed(atom, 'A')[0];
  assert.equal(a.link, 'https://b.example/2'); assert.equal(a.date.toISOString(), '2026-12-06T00:00:00.000Z');
});

test('일일 카드 데이터는 날짜마다 고정', () => {
  const h = JSON.parse(readFileSync(new URL('../automation/content/hanja.json', import.meta.url)));
  const f = JSON.parse(readFileSync(new URL('../automation/content/fortune.json', import.meta.url)));
  assert.deepEqual(buildHanja(h, '2027-01-01'), buildHanja(h, '2027-01-01'));
  assert.notDeepEqual(buildHanja(h, '2027-01-01'), buildHanja(h, '2027-01-02'));
  const day = buildFortune(f, '2027-01-01');
  assert.equal(day.length, 12);
  assert.equal(new Set(day.map(x => x.line)).size, 12, '같은 날 문구 중복 없음');
  assert.deepEqual(day, buildFortune(f, '2027-01-01'));
});

test('한국 시간 날짜', () => {
  assert.equal(todayKST(new Date('2026-12-07T15:30:00Z')), '2026-12-08');
  assert.equal(todayKST(new Date('2026-12-07T14:59:00Z')), '2026-12-07');
  const r = seeded('x'); const v = r(); assert.ok(v > 0 && v < 1);
});

test('주소 점검: 정상·404·타임아웃', async () => {
  const srv = createServer((req, res) => {
    if (req.url === '/slow') return setTimeout(() => res.end('late'), 2000);
    res.writeHead(req.url === '/ok' ? 200 : 404); res.end();
  }).listen(0);
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    assert.equal((await check(base + '/ok')).ok, true);
    const nf = await check(base + '/missing'); assert.equal(nf.ok, false); assert.equal(nf.status, 404);
    const to = await check(base + '/slow', 300); assert.equal(to.error, 'timeout');
  } finally { srv.close(); srv.closeAllConnections?.(); }
});
