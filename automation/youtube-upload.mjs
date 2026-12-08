// 메타데이터(JSON)에 적힌 영상을 YouTube 에 "비공개"로 올립니다. 공개·예약은 YouTube 스튜디오에서 직접 합니다.
//   node automation/youtube-upload.mjs out/daily/2027-01-01/hanja.json [더 많은 json...]
//   node automation/youtube-upload.mjs --dir out/daily/2027-01-01
// 환경 변수: YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN
// 참고: 감사를 받지 않은 API 프로젝트로 올린 영상은 비공개로 잠길 수 있고, 업로드 1회에 일일 할당량 약 1,600 단위를 씁니다(기본 10,000/일).
import { createReadStream, existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { google } from 'googleapis';
import { args, path } from './lib/util.mjs';

const a = args();
const files = a.dir ? readdirSync(path(a.dir)).filter(f => f.endsWith('.json')).map(f => join(a.dir, f)) : a._;
if (!files.length) { console.error('업로드할 메타데이터 JSON 을 지정하세요.'); process.exit(1); }
const { YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN } = process.env;
if (!YT_CLIENT_ID || !YT_CLIENT_SECRET || !YT_REFRESH_TOKEN) {
  console.log('YouTube 비밀값이 없어 업로드를 건너뜁니다(영상은 Actions 아티팩트로 내려받을 수 있습니다).');
  process.exit(0);
}
const auth = new google.auth.OAuth2(YT_CLIENT_ID, YT_CLIENT_SECRET);
auth.setCredentials({ refresh_token: YT_REFRESH_TOKEN });
const yt = google.youtube({ version: 'v3', auth });

let failed = 0;
for (const f of files) {
  const m = JSON.parse(readFileSync(path(f), 'utf8'));
  const video = path(m.file);
  if (!existsSync(video)) { console.warn(`영상 없음, 건너뜀: ${m.file}`); continue; }
  try {
    const r = await yt.videos.insert({
      part: ['snippet', 'status'],
      requestBody: {
        snippet: { title: m.title.slice(0, 100), description: m.description.slice(0, 4900), tags: m.tags, categoryId: m.categoryId, defaultLanguage: 'ko', defaultAudioLanguage: 'ko' },
        status: { privacyStatus: 'private', selfDeclaredMadeForKids: Boolean(m.madeForKids) }
      },
      media: { body: createReadStream(video) }
    });
    console.log(`비공개 업로드: https://youtu.be/${r.data.id}  (${m.title})`);
  } catch (e) {
    failed++;
    console.error(`업로드 실패 ${f}: ${e.errors?.[0]?.reason || e.message}`);
  }
}
process.exit(failed ? 1 : 0);
