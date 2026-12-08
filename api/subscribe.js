// Vercel Serverless Function: POST /api/subscribe
// 구독 정보를 저장소 없이 Google Sheets(Apps Script 웹앱)로 전달합니다.
// 필요한 환경 변수 (Vercel 프로젝트 설정):
//   SUBSCRIBE_WEBHOOK_URL   tools/subscribe-sheet.gs 를 배포한 웹앱 URL
//   SUBSCRIBE_SHARED_SECRET Apps Script 쪽과 같은 임의의 긴 문자열
//   ALLOWED_ORIGINS         (선택) 쉼표 구분. 기본: *.vercel.app, hex-aragon.github.io, sef.kr
const TOPICS = new Set(['fortune', 'hanja', 'english', 'game', 'dev']);
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;

export function isAllowedOrigin(origin, list) {
  if (!origin) return false;
  let host;
  try { host = new URL(origin).hostname; } catch { return false; }
  const rules = (list || '').split(',').map(s => s.trim()).filter(Boolean);
  const defaults = ['*.vercel.app', 'hex-aragon.github.io', 'sef.kr', 'localhost'];
  return (rules.length ? rules : defaults).some(r =>
    r.startsWith('*.') ? host.endsWith(r.slice(1)) : host === r);
}

export function validate(body) {
  if (!body || typeof body !== 'object') return { error: 'bad_body' };
  if (body.company) return { spam: true };               // 봇이 채우는 숨은 필드
  const email = String(body.email || '').trim().toLowerCase();
  if (!EMAIL.test(email)) return { error: 'bad_email' };
  if (body.consent !== true) return { error: 'no_consent' };
  const topics = Array.isArray(body.topics) ? body.topics.filter(t => TOPICS.has(t)).slice(0, 5) : [];
  const source = String(body.source || 'unknown').replace(/[^\w-]/g, '').slice(0, 40);
  return { value: { email, topics, source, consentAt: new Date().toISOString() } };
}

export default async function handler(req, res) {
  const origin = req.headers.origin;
  if (isAllowedOrigin(origin, process.env.ALLOWED_ORIGINS)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false });

  const body = typeof req.body === 'string' ? safeJson(req.body) : req.body;
  const r = validate(body);
  if (r.spam) return res.status(200).json({ ok: true });
  if (r.error) return res.status(400).json({ ok: false, error: r.error });

  const url = process.env.SUBSCRIBE_WEBHOOK_URL;
  if (!url) return res.status(503).json({ ok: false, error: 'not_configured' });
  try {
    const up = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...r.value, secret: process.env.SUBSCRIBE_SHARED_SECRET || '' }),
      redirect: 'follow'
    });
    if (!up.ok) throw new Error('upstream ' + up.status);
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('subscribe failed', e.message);
    return res.status(502).json({ ok: false, error: 'upstream' });
  }
}

function safeJson(s) { try { return JSON.parse(s); } catch { return null; } }
