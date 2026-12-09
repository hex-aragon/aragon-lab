// 스터디 덱을 만듭니다: study/decks/*.mjs → site/study/<id>/index.html (CSS·JS 내장, 파일 하나로 저장 가능)
//   node study/build.mjs
// 덱 내용은 직접 쓴 것이므로 문자열 안의 간단한 HTML(<mark>, <br>)을 그대로 씁니다.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const OUT = join(ROOT, 'site/study');
const attr = s => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// 아이콘: lucide-static(ISC)의 SVG를 빌드할 때 그대로 넣습니다. 없는 이름이면 빌드를 멈춥니다.
const ICON_DIR = join(ROOT, 'node_modules/lucide-static/icons');
const iconCache = new Map();
export function ic(name, cls = 'ic') {
  if (!name) return '';
  if (!iconCache.has(name)) {
    const raw = readFileSync(join(ICON_DIR, `${name}.svg`), 'utf8');
    iconCache.set(name, raw.replace(/<!--[\s\S]*?-->/, '').replace(/\s*\n\s*/g, ' ').replace(/class="[^"]*"/, '').replace(/ width="24" height="24"/, '').trim());
  }
  return iconCache.get(name).replace('<svg', `<svg class="${cls}" aria-hidden="true"`);
}
const U = n => `calc(var(--u)*${Math.round(n)})`;
const W = 1376; // 슬라이드 본문 폭(단위)

const items = (list, cls = 'cards') => list.map(([h, t, icon], k) =>
  `<div class="${cls === 'cards' ? 'card' : 'st'}${icon ? ' has-ic' : ''}">${ic(icon)}<b>${h}</b>${t ? `<span>${t}</span>` : ''}</div>`).join('');

// 원·타원 위 위치 계산 (도식용)
function ring(n, rx, ry, cx, cy, start = -90) {
  return Array.from({ length: n }, (_, k) => { const a = (start + (360 / n) * k) * Math.PI / 180; return { a, x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) }; });
}
const node = (p, [h, t, icon], H, extra = '') => `<div class="dn${extra}" style="left:${(p.x / W * 100).toFixed(2)}%;top:${(p.y / H * 100).toFixed(2)}%">${ic(icon)}<b>${h}</b>${t ? `<span>${t}</span>` : ''}</div>`;
let mid = 0; // 화살촉 id: 숨겨진 슬라이드의 defs는 그려지지 않으므로 도식마다 따로 둡니다
const arrowDefs = id => `<defs><marker id="ah${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="currentColor" stroke="none"/></marker></defs>`;

const R = {
  cover: s => `<p class="kicker">${s.kicker || ''}</p><h2>${s.title}</h2>${s.lead ? `<p class="lead">${s.lead}</p>` : ''}${s.meta ? `<p class="meta">${s.meta}</p>` : ''}`,
  // 장 구분: 큰 번호 + 제목 + 이 장에서 볼 것
  part: s => `<div class="part"><span class="pn">${s.no || ''}</span><div><p class="kicker">${s.kicker || ''}</p><h2>${s.title}</h2>${s.lead ? `<p class="lead">${s.lead}</p>` : ''}${s.items ? `<ol>${s.items.map(x => `<li>${x}</li>`).join('')}</ol>` : ''}</div></div>`,
  cards: s => `${head(s)}<div class="body"><div class="cards${s.dense ? ' dense' : ''}" style="--cols:${s.cols || Math.min(3, s.items.length)}">${items(s.items)}</div>${foot(s)}</div>`,
  flow: s => { const cols = s.cols || s.steps.length; return `${head(s)}<div class="body"><div class="flow${s.loop ? ' loop' : ''}" style="--cols:${cols}">${s.steps.map(([h, t, icon], k) => `<div class="st${(k + 1) % cols === 0 || k === s.steps.length - 1 ? ' end' : ''}">${ic(icon)}<b>${h}</b>${t ? `<span>${t}</span>` : ''}</div>`).join('')}</div>${foot(s)}</div>`; },
  table: s => `${head(s)}<div class="body"><table${s.dense ? ' class="dense"' : ''}><thead><tr>${s.head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${s.rows.map(r => `<tr>${r.map((c, k) => k === 0 ? `<th>${c}</th>` : `<td>${mark(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>${foot(s)}</div>`,
  stats: s => `${head(s)}<div class="body"><div class="stats" style="--cols:${s.cols || s.stats.length}">${s.stats.map(([n, l, icon]) => `<div>${ic(icon)}<b>${n}</b><span>${l}</span></div>`).join('')}</div>${foot(s)}</div>`,
  bars: s => { const max = s.max || Math.max(...s.bars.map(b => b[1])); return `${head(s)}<div class="body"><div class="bars">${s.bars.map(([l, v, hot]) => `<div${hot ? ' class="hot"' : ''}><span>${l}</span><i style="--w:${(v / max) * 100}"></i><em>${v}${s.unit || ''}</em></div>`).join('')}</div>${foot(s)}</div>`; },
  // 묶음 막대: series = ['8월','9월','10월'], rows = [['분야', 21, 20, 19], ...]
  gbars: s => { const max = Math.max(...s.rows.flatMap(r => r.slice(1))); return `${head(s)}<div class="body"><div class="legend">${s.series.map((x, k) => `<span style="--k:${k}">${x}</span>`).join('')}</div><div class="gbars">${s.rows.map(([l, ...v]) => `<div><span>${l}</span><p>${v.map((x, k) => `<i style="--w:${(x / max) * 100};--k:${k}"><em>${x}${s.unit || ''}</em></i>`).join('')}</p></div>`).join('')}</div>${foot(s)}</div>`; },
  vs: s => `${head(s)}<div class="body"><div class="vs">${[s.left, s.right].map(c => `<div>${c.icon ? ic(c.icon) : ''}<h3>${c.h}</h3><ul>${c.items.map(x => `<li>${x}</li>`).join('')}</ul></div>`).join('<span class="vsx">VS</span>')}</div>${foot(s)}</div>`,
  big: s => `${s.kicker ? `<p class="kicker">${s.kicker}</p>` : ''}<div class="big">${s.icon ? ic(s.icon, 'ic bigic') : ''}<p>${s.title}</p>${s.text ? `<small>${s.text}</small>` : ''}</div>`,
  quote: s => `${s.kicker ? `<p class="kicker">${s.kicker}</p>` : ''}<div class="big quote"><p>${s.title}</p>${s.who ? `<small>— ${s.who}</small>` : ''}${s.text ? `<small class="qt">${s.text}</small>` : ''}</div>`,
  quiz: s => `${head(s)}<div class="body"><div class="qs" style="--cols:${s.qs.length > 4 ? 2 : 1}">${s.qs.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div></div>`,
  // 순환(플라이휠): 노드가 타원을 따라 돌고 화살표가 다음 노드를 가리킴
  cycle: s => { const id = ++mid, n = s.nodes.length, H = s.h || (n <= 4 ? 500 : n <= 6 ? 590 : 630), rx = s.rx || 560, ry = s.ry || H / 2 - 70, cx = W / 2, cy = H / 2; const ps = ring(n, rx, ry, cx, cy);
    const gap = s.gap || (n <= 4 ? 26 : n <= 6 ? 21 : 18);
    const arcs = ps.map((p, k) => { const a1 = p.a + gap * Math.PI / 180, a2 = ps[(k + 1) % n].a - gap * Math.PI / 180 + (k === n - 1 ? 2 * Math.PI : 0); const x1 = cx + rx * Math.cos(a1), y1 = cy + ry * Math.sin(a1), x2 = cx + rx * Math.cos(a2), y2 = cy + ry * Math.sin(a2); return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} A${rx} ${ry} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}" marker-end="url(#ah${id})"/>`; }).join('');
    return `${head(s)}<div class="body"><div class="dia cyc" style="height:${U(H)}"><svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${arrowDefs(id)}${arcs}</svg>${s.center ? `<div class="dc" style="left:50%;top:50%">${s.center}</div>` : ''}${ps.map((p, k) => node(p, s.nodes[k], H)).join('')}</div>${foot(s)}</div>`; },
  // 허브: 가운데 하나와 둘레 여럿을 선으로 연결
  hub: s => { const id = ++mid, H = s.h || (s.nodes.length > 4 ? 560 : 500), n = s.nodes.length, cx = W / 2, cy = H / 2; const ps = ring(n, s.rx || 520, s.ry || H / 2 - 70, cx, cy, s.start ?? (-90 + 180 / n));
    const lines = ps.map(p => `<line x1="${cx}" y1="${cy}" x2="${p.x.toFixed(1)}" y2="${p.y.toFixed(1)}"${s.out ? ` marker-end="url(#ah${id})"` : ''}/>`).join('');
    return `${head(s)}<div class="body"><div class="dia hub" style="height:${U(H)}"><svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${arrowDefs(id)}${lines}</svg><div class="dc hubc" style="left:50%;top:50%">${s.icon ? ic(s.icon) : ''}${s.center}</div>${ps.map((p, k) => node(p, s.nodes[k], H)).join('')}</div>${foot(s)}</div>`; },
  // 연표: 가로 선 위의 점과 시기
  timeline: s => `${head(s)}<div class="body"><div class="tl" style="--cols:${s.events.length}">${s.events.map(([when, h, t, hot]) => `<div${hot ? ' class="hot"' : ''}><em>${when}</em><i></i><b>${h}</b>${t ? `<span>${t}</span>` : ''}</div>`).join('')}</div>${foot(s)}</div>`,
  // 계층: 위에서 아래로 쌓인 층 (맨 위가 사용자 쪽)
  layers: s => `${head(s)}<div class="body"><div class="layers">${s.layers.map(([h, t, icon], k) => `<div style="--k:${k};--n:${s.layers.length}"><p>${ic(icon)}<b>${h}</b></p><span>${t || ''}</span></div>`).join('')}</div>${foot(s)}</div>`,
  // 노선도: 세로 선 위의 역 (프로그램·발표 순서)
  metro: s => `${head(s)}<div class="body"><ol class="metro" style="--cols:${s.cols || 1};--rows:${Math.ceil(s.stops.length / (s.cols || 1))}">${s.stops.map(([no, h, t]) => `<li><em>${no}</em><b>${h}</b>${t ? `<span>${t}</span>` : ''}</li>`).join('')}</ol>${foot(s)}</div>`,
  // 사슬: 블록이 앞 블록을 가리키며 이어짐
  chain: s => `${head(s)}<div class="body"><div class="chain" style="--cols:${s.blocks.length}">${s.blocks.map(([h, lines]) => `<div><b>${h}</b>${lines.map(l => `<code>${l}</code>`).join('')}</div>`).join(`<span class="lk">${ic('link')}</span>`)}</div>${foot(s)}</div>`,
  // 도넛: 비율 숫자
  rings: s => `${head(s)}<div class="body"><div class="rings" style="--cols:${s.rings.length}">${s.rings.map(([p, l, show]) => `<div><i style="--p:${p}"><b>${show ?? p + '%'}</b></i><span>${l}</span></div>`).join('')}</div>${foot(s)}</div>`,
  // 열지도: 값이 클수록 진하게
  heat: s => { const all = s.rows.flatMap(r => r.slice(1)); const max = Math.max(...all); return `${head(s)}<div class="body"><table class="heat"><thead><tr><th></th>${s.cols.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${s.rows.map(([l, ...v]) => `<tr><th>${l}</th>${v.map(x => `<td style="--h:${Math.round(x / max * 100)}"${x / max > .55 ? ' class="dk"' : ''}>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>${foot(s)}</div>`; },
  // 대화: 사람(me)과 AI(ai)의 말풍선
  chat: s => `${head(s)}<div class="body"><div class="chat">${s.msgs.map(([who, t]) => `<p class="${who}">${t}</p>`).join('')}</div>${foot(s)}</div>`,
  // 좌우 그림 + 설명: 왼쪽에 아이콘 무리, 오른쪽에 핵심 문장
  split: s => `${head(s)}<div class="body"><div class="split"><div class="fig">${(s.fig || []).map(([icon, label]) => `<div>${ic(icon)}<span>${label}</span></div>`).join(s.join ? `<em>${s.join}</em>` : '')}</div><ul>${s.points.map(x => `<li>${x}</li>`).join('')}</ul></div>${foot(s)}</div>`
};
// 표 칸에 O / X / △ 만 있으면 기호로 바꿉니다
function mark(c) { return c === 'O' ? `<span class="yes">${ic('check')}</span>` : c === 'X' ? `<span class="no">${ic('x')}</span>` : c === '△' ? '<span class="mid">△</span>' : c; }
function head(s) { return `${s.kicker ? `<p class="kicker">${s.kicker}</p>` : ''}<h2>${s.title}</h2>${s.lead ? `<p class="lead">${s.lead}</p>` : ''}`; }
function foot(s) { return s.foot ? `<div class="foot">${s.foot}</div>` : ''; }
export const TYPES = Object.keys(R);

export function renderDeck(deck) {
  mid = 0;
  const css = readFileSync(join(HERE, 'engine.css'), 'utf8');
  const js = readFileSync(join(HERE, 'engine.js'), 'utf8');
  const body = deck.slides.map((s, k) => {
    const html = R[s.t](s);
    return `<section class="slide${s.t === 'cover' ? ' cover' : s.t === 'part' ? ' partslide' : ''}" data-note="${attr(s.note)}" aria-label="${k + 1}번 슬라이드"><span class="stn" aria-hidden="true"></span>${html}${s.src ? `<p class="src">${s.src}</p>` : ''}<div class="rnote"><b>해설</b>${s.note || ''}</div>${s.t === 'cover' ? '' : `<span class="pg">${k + 1}</span>`}</section>`;
  }).join('\n');
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${attr(deck.title)} · Aragon Lab 스터디</title>
<meta name="claude:search" content="${attr(deck.title)} 스터디 슬라이드입니다. 화살표 키나 스와이프로 넘기며 장마다 해설을 열어 볼 수 있고, 휴대폰에서는 세로로 읽는 모드로 바뀝니다. 마지막 장에 확인 퀴즈가 있는 발표 자료, 강의 노트 형식입니다.">
<meta name="description" content="${attr(deck.summary)}">
<meta property="og:title" content="${attr(deck.title)} · Aragon Lab 스터디">
<meta property="og:description" content="${attr(deck.summary)}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Figtree:wght@500;800&family=Noto+Sans+KR:wght@400;700;800&display=swap" rel="stylesheet">
<style>${css}:root{--line:${deck.color};--line-ink:${deck.colorInk || '#fff'}}</style>
</head>
<body>
<header class="bar"><a class="home" href="../index.html">스터디</a><span class="ttl">${deck.title}</span><span class="count" id="count"></span>
<button id="notes" type="button" title="해설 보기 (N)">해설</button><button id="mode" type="button">읽기 모드</button><button id="print" type="button" title="PDF로 저장">PDF</button></header>
<div class="prog"></div>
<main class="deck"><div class="stage">
${body}
</div></main>
<aside class="note" id="note" hidden><b>해설 · 내레이션</b><p></p></aside>
<div class="nav"><button id="prev" type="button" aria-label="이전 슬라이드">‹</button><button id="next" type="button" aria-label="다음 슬라이드">›</button></div>
<script>${js}</script>
</body>
</html>
`;
}

function renderIndex(decks) {
  const card = d => `<article class="card" style="--c:${d.color}">
    <small>${d.source}</small><h3>${d.title}</h3><p>${d.summary}</p>
    <p class="meta">슬라이드 ${d.slides.length}장 · 영상 약 ${d.minutes}분</p>
    <div class="cta"><a class="btn primary" href="${d.id}/index.html">슬라이드 보기</a><a class="btn" href="${d.id}/index.html?mode=read">읽기 모드</a>${d.youtube ? `<a class="btn" href="${attr(d.youtube)}" target="_blank" rel="noopener">영상 보기</a>` : ''}</div>
  </article>`;
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>스터디 · Aragon Lab</title>
<meta name="claude:search" content="블록체인과 Web3를 다룬 스터디 노트 목록입니다. 노트마다 슬라이드 보기와 읽기 모드로 들어갈 수 있는 카드가 있습니다. 강의 자료 모음, 학습 허브 페이지입니다.">
<meta name="description" content="블록체인·Web3를 짧은 슬라이드와 해설로 정리한 Aragon Lab 스터디 노트.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Figtree:wght@500;800&family=Noto+Sans+KR:wght@400;600;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../assets/site.css">
<style>.study .card{gap:8px}.study .card .meta{font-size:14px}.study .cta{margin-top:auto;padding-top:10px}.study .btn{min-height:42px;font-size:15px}
.howto{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:12px;margin-top:18px}.howto div{background:var(--soft);border-radius:10px;padding:14px 16px;font-size:15px}.howto b{display:block}</style>
</head>
<body>
<header class="top"><a class="brand" href="../">Aragon Lab</a><nav class="links" aria-label="주요 메뉴"><a href="../#works">작품</a><a href="./" aria-current="page">스터디</a><a href="../#subscribe">구독</a></nav></header>
<section class="band"><div class="wrap">
  <h1>스터디 노트</h1>
  <p class="lead">세미나·교육 자료를 10~20장 슬라이드로 줄이고, 장마다 말로 풀어 쓴 해설을 붙였습니다. 마지막 장의 퀴즈로 이해했는지 확인해 보세요.</p>
  <div class="howto"><div><b>발표 모드</b>← → 키, 스와이프로 넘기기. N 키로 해설 열기</div><div><b>읽기 모드</b>휴대폰에서는 자동으로 세로 스크롤 + 해설 펼침</div><div><b>저장</b>PDF 버튼으로 한 장씩 인쇄·저장</div></div>
</div></section>
<section class="band" style="padding-top:0"><div class="wrap"><div class="grid study">${decks.map(card).join('')}</div>
<p style="margin-top:24px;font-size:14px;color:var(--mute)">각 노트는 원 자료를 요약·재구성한 학습용 정리이며, 인사이트 장은 정리한 사람의 해석입니다. 수치와 사례는 출처 발표 기준입니다.</p></div></section>
<footer class="band foot"><div class="wrap"><p>© Aragon Lab · <a href="../">허브로</a></p></div></footer>
</body>
</html>
`;
}

export async function loadDecks() {
  const dir = join(HERE, 'decks');
  const files = readdirSync(dir).filter(f => f.endsWith('.mjs')).sort();
  const decks = [];
  for (const f of files) decks.push((await import(pathToFileURL(join(dir, f)))).default);
  return decks.sort((a, b) => a.order - b.order);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const decks = await loadDecks();
  for (const d of decks) {
    const chars = d.slides.reduce((n, s) => n + (s.note || '').length, 0);
    d.minutes = Math.max(1, Math.round(chars / 6.5 / 60 + d.slides.length * 1.5 / 60));
    mkdirSync(join(OUT, d.id), { recursive: true });
    writeFileSync(join(OUT, d.id, 'index.html'), renderDeck(d));
    console.log(`site/study/${d.id}/index.html  (${d.slides.length}장, 해설 ${chars}자)`);
  }
  writeFileSync(join(OUT, 'index.html'), renderIndex(decks));
  console.log('site/study/index.html');
}
