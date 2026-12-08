// 브라우저 게임을 자동 실행·녹화해 쇼츠용 9:16 클립(MP4)을 만듭니다.
//   node automation/capture-game.mjs --id posil [--seconds 25] [--skip 4] [--keys ArrowUp,Space] [--click]
//   node automation/capture-game.mjs --url https://... --name test
// --id 는 site/projects.json 의 id (capture:true 인 게임 전체: --all)
// 출력: out/clips/<날짜>/<id>.mp4  (사람이 좋은 장면을 고르고, 짧게 다듬어 올립니다)
import { createRequire } from 'node:module';
import { mkdirSync, renameSync, rmSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { readJson, path, todayKST, args, seeded } from './lib/util.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const a = args();
const seconds = Number(a.seconds || 25);
const skip = Number(a.skip || 4);
const keys = String(a.keys || 'ArrowUp,ArrowLeft,ArrowRight,Space').split(',').filter(Boolean);
const VW = 540, VH = 960; // 녹화 해상도(9:16). 출력은 1080x1920 으로 확대.

async function capture(id, url) {
  const day = todayKST();
  const tmp = path(`out/clips/.tmp-${id}`);
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, recordVideo: { dir: tmp, size: { width: VW, height: VH } }, hasTouch: true });
  const page = await ctx.newPage();
  try {
    await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  } catch (e) { console.warn(`${id}: 로딩 경고 ${e.message.split('\n')[0]}`); }
  if (a.click !== false) await page.mouse.click(VW / 2, VH / 2).catch(() => {});
  const rnd = seeded(id + day);
  const end = Date.now() + (seconds + skip) * 1000;
  while (Date.now() < end) {           // 사람처럼 보이게 키를 랜덤하게 누르고 뗍니다
    const k = keys[Math.floor(rnd() * keys.length)];
    await page.keyboard.down(k).catch(() => {});
    await page.waitForTimeout(150 + rnd() * 700);
    await page.keyboard.up(k).catch(() => {});
    await page.waitForTimeout(100 + rnd() * 300);
  }
  await ctx.close();
  await browser.close();

  const webm = readdirSync(tmp).find(f => f.endsWith('.webm'));
  if (!webm) throw new Error(`${id}: 녹화 파일이 없습니다`);
  const outDir = path(`out/clips/${day}`);
  mkdirSync(outDir, { recursive: true });
  const out = join(outDir, `${id}.mp4`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(skip), '-i', join(tmp, webm), '-t', String(seconds),
    '-vf', 'scale=1080:1920:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21',
    '-an', '-movflags', '+faststart', out]);
  rmSync(tmp, { recursive: true, force: true });
  console.log(`녹화 완료: ${out}`);
  return out;
}

const data = readJson('site/projects.json');
let targets = [];
if (a.url) targets = [{ id: a.name || 'clip', url: a.url }];
else if (a.all) targets = data.projects.filter(p => p.capture && p.visible !== false);
else if (a.id) targets = data.projects.filter(p => p.id === a.id);
if (!targets.length) { console.error('사용법: --id <게임 id> | --all | --url <주소> --name <이름>'); process.exit(1); }

let failed = 0;
for (const t of targets) {
  try { await capture(t.id, t.url); } catch (e) { failed++; console.error(e.message); }
}
process.exit(failed && failed === targets.length ? 1 : 0);
