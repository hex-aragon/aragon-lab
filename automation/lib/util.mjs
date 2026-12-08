import { readFileSync, mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const path = p => fileURLToPath(new URL('../../' + p, import.meta.url));
export const readJson = p => JSON.parse(readFileSync(path(p), 'utf8'));
export function writeOut(p, content) {
  const f = path(p);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, content);
  return f;
}

// 한국 시간 기준 오늘 날짜 (YYYY-MM-DD). toISOString(UTC) 은 쓰지 않습니다.
export function todayKST(d = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
  const g = t => parts.find(x => x.type === t).value;
  return `${g('year')}-${g('month')}-${g('day')}`;
}

// 날짜 문자열로 고정된 난수 (같은 날 다시 돌려도 같은 결과)
export function seeded(str) {
  let h = 2166136261;
  for (const c of str) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  let s = (h >>> 0) || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export function args(argv = process.argv.slice(2)) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=');
      o[k] = v ?? (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true);
    } else o._.push(a);
  }
  return o;
}

// GitHub Actions 출력 변수
export function setOutput(name, value) {
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
}

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
