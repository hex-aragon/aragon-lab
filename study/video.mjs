// 스터디 덱을 유튜브용 1920×1080 해설 영상으로 만듭니다.
//   node study/video.mjs [--id web3] [--clean] [--bgm 파일.mp3]
// 출력: out/study/<id>/<id>.mp4 (자막을 화면에 넣은 영상), <id>.srt (자막 파일), <id>-script.md (녹음용 대본·챕터)
//   --clean  화면 자막 없이 만듭니다(직접 녹음한 목소리를 입히고 .srt를 따로 올릴 때)
// 원리: 슬라이드의 해설(data-note)을 문장 단위로 나눠, 장면마다 스크린샷을 찍고 읽는 시간만큼 보여 줍니다.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDecks } from './build.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = join(ROOT, 'site');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const argv = process.argv.slice(2);
const opt = k => { const i = argv.indexOf('--' + k); return i < 0 ? undefined : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true); };
const CHARS_PER_SEC = 6.2; // 한국어 자막을 편하게 읽는 속도(글자/초)

// 해설을 자막 덩어리로 나눕니다: 문장 단위, 한 덩어리 최대 70자 안팎
export function chunk(note, max = 70) {
  const sentences = String(note || '').replace(/\s+/g, ' ').trim().split(/(?<=[.?!])\s+/).filter(Boolean);
  const out = [];
  for (const s of sentences) {
    if (s.length <= max) { out.push(s); continue; }
    // 긴 문장은 쉼표에서 나눕니다
    let cur = '';
    for (const part of s.split(/(?<=,)\s+/)) {
      if (cur && (cur + ' ' + part).length > max) { out.push(cur); cur = part; } else cur = cur ? cur + ' ' + part : part;
    }
    if (cur) out.push(cur);
  }
  return out;
}
export const secondsFor = text => Math.max(2.4, text.length / CHARS_PER_SEC + 0.6);
const ts = (t, sep = ',') => { const ms = Math.round(t * 1000); const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${sep}${String(ms % 1000).padStart(3, '0')}`; };
const chap = t => { const s = Math.floor(t); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function serve() {
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
  const fontDir = join(ROOT, 'node_modules/@fontsource');
  return new Promise(res => {
    const srv = createServer((req, rsp) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      let file = p.startsWith('/__fonts/') ? join(fontDir, p.slice(9)) : join(SITE, p);
      if (!file.startsWith(SITE) && !file.startsWith(fontDir)) { rsp.writeHead(403).end(); return; }
      if (p.endsWith('/')) file = join(file, 'index.html');
      if (!existsSync(file)) { rsp.writeHead(404).end(); return; }
      rsp.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' }).end(readFileSync(file));
    }).listen(0, '127.0.0.1', () => res(srv));
  });
}

// 구글 폰트에 닿지 않아도 같은 글꼴이 나오도록 로컬 글꼴(@fontsource)을 씁니다
const FONT_CSS = ['400', '700', '800'].map(w => `@font-face{font-family:"Noto Sans KR";font-weight:${w};src:url(/__fonts/noto-sans-kr/files/noto-sans-kr-korean-${w}-normal.woff2) format("woff2"),url(/__fonts/noto-sans-kr/files/noto-sans-kr-latin-${w}-normal.woff2) format("woff2")}`).join('') +
  ['500', '800'].map(w => `@font-face{font-family:"Figtree";font-weight:${w};src:url(/__fonts/figtree/files/figtree-latin-${w}-normal.woff2) format("woff2")}`).join('') +
  '.bar,.nav,.prog,.note{display:none!important}.deck{inset:0!important}';

async function renderDeck(browser, base, deck, clean) {
  const dir = join(ROOT, 'out/study', deck.id);
  const frames = join(dir, 'frames');
  rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await page.goto(`${base}/study/${deck.id}/?mode=present`, { waitUntil: 'networkidle' }).catch(() => {});
  await page.addStyleTag({ content: FONT_CSS });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => { document.querySelector('.stage').style.transform = 'scale(1.2)'; });

  const scenes = []; // {file, dur, text, slide}
  for (let i = 0; i < deck.slides.length; i++) {
    const parts = chunk(deck.slides[i].note);
    if (!parts.length) parts.push('');
    for (let k = 0; k < parts.length; k++) {
      const file = join(frames, `${String(scenes.length).padStart(4, '0')}.png`);
      await page.evaluate(([n, c]) => window.__deck.go(n, c), [i, clean ? '' : parts[k]]);
      await page.evaluate(() => { document.querySelector('.stage').style.transform = 'scale(1.2)'; });
      await page.screenshot({ path: file });
      scenes.push({ file, dur: parts[k] ? secondsFor(parts[k]) : 3, text: parts[k], slide: i });
    }
  }
  await page.close();

  // ffmpeg concat 목록 (마지막 장면은 한 번 더 적어야 길이가 반영됩니다)
  const list = scenes.map(s => `file '${s.file}'\nduration ${s.dur.toFixed(2)}`).join('\n') + `\nfile '${scenes.at(-1).file}'\n`;
  writeFileSync(join(frames, 'list.txt'), list);
  const total = scenes.reduce((n, s) => n + s.dur, 0);
  const mp4 = join(dir, `${deck.id}${clean ? '-clean' : ''}.mp4`);
  const bgm = typeof opt('bgm') === 'string' ? opt('bgm') : '';
  const audio = bgm ? ['-stream_loop', '-1', '-i', bgm, '-af', 'volume=0.12'] : ['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo'];
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(frames, 'list.txt'), ...audio,
    '-t', total.toFixed(2), '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-tune', 'stillimage',
    '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', mp4]);

  // 자막(.srt)과 녹음용 대본·유튜브 챕터
  let t = 0; const srt = []; const chapters = []; const script = [];
  scenes.forEach((s, n) => {
    if (s.text) srt.push(`${srt.length + 1}\n${ts(t)} --> ${ts(t + s.dur)}\n${s.text}\n`);
    if (n === 0 || scenes[n - 1].slide !== s.slide) {
      const sl = deck.slides[s.slide];
      const name = String(sl.title).replace(/<[^>]+>/g, '');
      chapters.push(`${chap(t)} ${name}`);
      script.push(`\n## ${s.slide + 1}. ${name}  (${chap(t)})\n\n${sl.note || ''}\n`);
    }
    t += s.dur;
  });
  writeFileSync(join(dir, `${deck.id}.srt`), srt.join('\n'));
  writeFileSync(join(dir, `${deck.id}-script.md`), `# ${deck.title} — 녹음용 대본\n\n- 영상 길이: 약 ${chap(total)}\n- 원 자료: ${deck.source}\n- 슬라이드: /study/${deck.id}/\n\n### 유튜브 설명란용 챕터\n\n\`\`\`\n${chapters.join('\n')}\n\`\`\`\n${script.join('')}`);
  rmSync(frames, { recursive: true, force: true });
  return { mp4, total, scenes: scenes.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const decks = (await loadDecks()).filter(d => !opt('id') || d.id === opt('id'));
  const srv = await serve();
  const base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch();
  try {
    for (const d of decks) {
      const r = await renderDeck(browser, base, d, !!opt('clean'));
      console.log(`${d.id}: ${r.scenes}장면 · ${chap(r.total)} → ${r.mp4.replace(ROOT + '/', '')}`);
    }
  } finally { await browser.close(); srv.close(); }
}
