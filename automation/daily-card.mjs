// 오늘의 쇼츠 소재를 만듭니다: 9:16 카드 이미지(PNG) + 12초 영상(MP4) + 업로드용 메타데이터(JSON)
//   node automation/daily-card.mjs --type hanja|fortune [--date 2027-01-01] [--hub https://허브주소] [--no-video]
// 출력: out/daily/<날짜>/<type>.png, <type>.mp4, <type>.json
// BGM: automation/content/bgm.mp3 가 있으면 영상에 넣습니다(저작권 무료 음원만 사용).
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { readJson, writeOut, path, todayKST, seeded, args, esc } from './lib/util.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const a = args();
const type = a.type || 'hanja';
const date = a.date || todayKST();
const hub = (a.hub || process.env.HUB_URL || '').replace(/\/$/, '');
const W = 1080, H = 1920;

const dayIndex = d => Math.floor(Date.UTC(...d.split('-').map((v, i) => i === 1 ? v - 1 : +v)) / 86400000);
const [y, m, d] = date.split('-').map(Number);
const dateLabel = `${m}월 ${d}일 ${'일월화수목금토'[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}요일`;

export function buildHanja(data, date) {
  const list = data.chars;
  const start = (dayIndex(date) * 3) % list.length;
  return [0, 1, 2].map(i => list[(start + i) % list.length]);
}

export function buildFortune(data, date) {
  // 같은 날 띠끼리 문구가 겹치지 않도록 날짜 기준으로 섞은 뒤 차례로 나눠 줍니다.
  const order = data.lines.map((l, i) => [seeded(date + '#' + i)(), l]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
  return data.animals.map((name, i) => {
    const rnd = seeded(date + name);
    return {
      name,
      line: order[i % order.length],
      color: data.colors[Math.floor(rnd() * data.colors.length)],
      num: 1 + Math.floor(rnd() * 45)
    };
  });
}

const base = `*{box-sizing:border-box;margin:0}body{width:${W}px;height:${H}px;overflow:hidden;font-family:"Noto Sans CJK KR","Noto Sans KR","WenQuanYi Zen Hei",sans-serif}`;

function hanjaHtml(chars) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${base}
  body{background:#f6f1e7;color:#1c1a17;display:flex;flex-direction:column;padding:120px 90px 110px}
  .top{font-size:44px;color:#7a6f60}.t{font-size:84px;font-weight:800;margin-top:14px;letter-spacing:-2px}
  .row{display:flex;flex-direction:column;justify-content:center;gap:48px;flex:1}
  .k{display:flex;align-items:center;gap:56px;background:#fff;border-radius:36px;padding:40px 56px;box-shadow:0 10px 0 #e6dccb}
  .c{font-family:"Noto Serif CJK KR","Noto Serif CJK SC","Noto Serif KR",serif;font-size:250px;line-height:1;color:#111;width:260px;text-align:center}
  .h{font-size:72px;font-weight:800}.e{font-size:44px;color:#7a6f60;margin-top:10px}
  .ft{font-size:40px;color:#7a6f60;display:flex;justify-content:space-between}
  .seal{background:#b8322a;color:#fff;font-weight:800;padding:10px 26px;border-radius:12px}
  </style></head><body>
  <div class="top">${esc(dateLabel)}</div><div class="t">오늘의 한자 세 글자</div>
  <div class="row">${chars.map(x => `<div class="k"><div class="c">${esc(x.c)}</div><div><div class="h">${esc(x.hun)} ${esc(x.eum)}</div><div class="e">${esc(x.ex)}</div></div></div>`).join('')}</div>
  <div class="ft"><span>먹빛 · 하루 세 글자</span><span class="seal">墨</span></div></body></html>`;
}

function fortuneHtml(rows) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${base}
  body{background:#141235;color:#fff;padding:90px 60px 80px;display:flex;flex-direction:column}
  .top{font-size:40px;color:#b9b4ff}.t{font-size:76px;font-weight:800;margin-top:8px;letter-spacing:-2px}
  .g{display:flex;flex-direction:column;justify-content:center;gap:10px;margin-top:36px;flex:1}
  .r{display:grid;grid-template-columns:190px 1fr;align-items:center;gap:20px;background:#221f52;border-radius:22px;padding:12px 26px;min-height:104px}
  .n{font-size:40px;font-weight:800;color:#ffd166;white-space:nowrap}.l{font-size:29px;line-height:1.3}.s{font-size:23px;color:#b9b4ff;margin-top:2px}
  .ft{font-size:30px;color:#b9b4ff;margin-top:24px}
  </style></head><body>
  <div class="top">${esc(dateLabel)}</div><div class="t">오늘의 띠별 운세</div>
  <div class="g">${rows.map(r => `<div class="r"><div class="n">${esc(r.name)}띠</div><div><div class="l">${esc(r.line)}</div><div class="s">행운의 색 ${esc(r.color)} · 숫자 ${r.num}</div></div></div>`).join('')}</div>
  <div class="ft">재미로 보는 운세 · 삼경 운세마을</div></body></html>`;
}

function meta(type, payload) {
  const link = s => hub ? `${hub}/?ref=yt-${type}-${date}${s ? '&topic=' + s : ''}` : '';
  if (type === 'hanja') {
    const word = payload.map(x => `${x.c}(${x.hun} ${x.eum})`).join(' · ');
    return {
      title: `오늘의 한자 세 글자 ${payload.map(x => x.c).join('')} | ${dateLabel} #Shorts`,
      description: `${word}\n\n매일 세 글자씩 한자를 익혀 보세요.\n먹빛에서 획순 따라 쓰기: https://seoye.vercel.app/?ref=yt-hanja-${date}\n${link('hanja') ? '새 소식 구독: ' + link('hanja') + '\n' : ''}\n#한자 #한자공부 #서예 #Shorts`,
      tags: ['한자', '한자공부', '서예', '오늘의한자', '먹빛'],
      categoryId: '27'
    };
  }
  return {
    title: `오늘의 띠별 운세 | ${dateLabel} #Shorts`,
    description: `재미로 보는 오늘의 띠별 운세입니다.\n\n나만의 수호신과 2027 신년운세: https://saju-spectrum.vercel.app/?ref=yt-fortune-${date}\n${link('fortune') ? '매일 운세 받아 보기: ' + link('fortune') + '\n' : ''}\n#운세 #오늘의운세 #띠별운세 #Shorts`,
    tags: ['운세', '오늘의운세', '띠별운세', '삼경운세마을'],
    categoryId: '24'
  };
}

async function main() {
  const payload = type === 'hanja' ? buildHanja(readJson('automation/content/hanja.json'), date)
    : buildFortune(readJson('automation/content/fortune.json'), date);
  const html = type === 'hanja' ? hanjaHtml(payload) : fortuneHtml(payload);
  const dir = `out/daily/${date}`;
  const png = path(`${dir}/${type}.png`);
  writeOut(`${dir}/${type}.html`, html);

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.screenshot({ path: png });
  await browser.close();

  const info = { type, date, file: `${dir}/${type}.mp4`, ...meta(type, payload), privacyStatus: 'private', madeForKids: false };
  writeOut(`${dir}/${type}.json`, JSON.stringify(info, null, 2));

  if (!a['no-video']) {
    const mp4 = path(`${dir}/${type}.mp4`);
    const bgm = path('automation/content/bgm.mp3');
    const audio = existsSync(bgm) ? ['-stream_loop', '-1', '-i', bgm] : ['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo'];
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-loop', '1', '-i', png, ...audio,
      '-t', '12', '-vf', `zoompan=z='min(zoom+0.0004,1.05)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=300:s=${W}x${H}:fps=25,format=yuv420p`,
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', mp4]);
  }
  console.log(`만들었습니다: ${dir}/${type}.{png,json${a['no-video'] ? '' : ',mp4'}}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch(e => { console.error(e); process.exit(1); });
}
