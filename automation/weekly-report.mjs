// 주간 성장 리포트: 유튜브 채널 수치 + 통합 구독자 수 + 서비스 상태를 한 장으로 모으고 data/metrics.csv 에 누적합니다.
// 환경 변수(있는 것만 사용): YT_API_KEY, YT_CHANNEL_ID, SUBSCRIBE_STATS_URL(Apps Script 웹앱 URL), SUBSCRIBE_SHARED_SECRET
import { existsSync, readFileSync, appendFileSync, mkdirSync } from 'node:fs';
import { readJson, writeOut, path, todayKST } from './lib/util.mjs';

const day = todayKST();
const row = { date: day, yt_subscribers: '', yt_views: '', yt_videos: '', email_subscribers: '', email_new_7d: '', services_up: '', services_total: '' };
const notes = [];

const { YT_API_KEY, YT_CHANNEL_ID, SUBSCRIBE_STATS_URL, SUBSCRIBE_SHARED_SECRET } = process.env;
if (YT_API_KEY && YT_CHANNEL_ID) {
  try {
    const u = new URL('https://www.googleapis.com/youtube/v3/channels');
    u.search = new URLSearchParams({ part: 'statistics', id: YT_CHANNEL_ID, key: YT_API_KEY });
    const s = (await (await fetch(u)).json()).items?.[0]?.statistics;
    if (!s) throw new Error('채널을 찾지 못함');
    Object.assign(row, { yt_subscribers: s.hiddenSubscriberCount ? '' : s.subscriberCount, yt_views: s.viewCount, yt_videos: s.videoCount });
  } catch (e) { notes.push('유튜브 수치 실패: ' + e.message); }
} else notes.push('유튜브: YT_API_KEY, YT_CHANNEL_ID 미설정');

let byTopic = {};
if (SUBSCRIBE_STATS_URL && SUBSCRIBE_SHARED_SECRET) {
  try {
    const u = new URL(SUBSCRIBE_STATS_URL); u.searchParams.set('secret', SUBSCRIBE_SHARED_SECRET);
    const s = await (await fetch(u, { redirect: 'follow' })).json();
    if (!s.ok) throw new Error(s.error);
    Object.assign(row, { email_subscribers: s.total, email_new_7d: s.last7d }); byTopic = s.byTopic || {};
  } catch (e) { notes.push('구독자 수치 실패: ' + e.message); }
} else notes.push('이메일 구독: SUBSCRIBE_STATS_URL 미설정');

if (existsSync(path('out/links.json'))) {
  const l = JSON.parse(readFileSync(path('out/links.json'), 'utf8')).results;
  Object.assign(row, { services_up: l.filter(r => r.ok).length, services_total: l.length });
}

const csv = path('data/metrics.csv');
mkdirSync(path('data'), { recursive: true });
const cols = Object.keys(row);
if (!existsSync(csv)) appendFileSync(csv, cols.join(',') + '\n');
const prev = readFileSync(csv, 'utf8').trim().split('\n').slice(1).map(l => Object.fromEntries(l.split(',').map((v, i) => [cols[i], v]))).pop();
appendFileSync(csv, cols.map(c => row[c]).join(',') + '\n');

const delta = k => (prev && prev[k] !== '' && row[k] !== '') ? ` (${(row[k] - prev[k]) >= 0 ? '+' : ''}${row[k] - prev[k]})` : '';
const total = (Number(row.yt_subscribers) || 0) + (Number(row.email_subscribers) || 0);
const md = `# 주간 성장 리포트 ${day}

| 지표 | 값 |
|---|---|
| 통합 구독자(유튜브+이메일) | ${total || '-'} |
| 유튜브 구독자 | ${row.yt_subscribers || '-'}${delta('yt_subscribers')} |
| 유튜브 누적 조회수 | ${row.yt_views || '-'}${delta('yt_views')} |
| 유튜브 영상 수 | ${row.yt_videos || '-'}${delta('yt_videos')} |
| 이메일 구독자 | ${row.email_subscribers || '-'}${delta('email_subscribers')} |
| 최근 7일 신규 이메일 구독 | ${row.email_new_7d || '-'} |
| 서비스 정상 응답 | ${row.services_up || '-'} / ${row.services_total || '-'} |

${Object.keys(byTopic).length ? '## 관심 주제별 구독자\n' + Object.entries(byTopic).sort((x, y) => y[1] - x[1]).map(([k, v]) => `- ${k}: ${v}`).join('\n') : ''}

## 이번 주 결정할 것
- 구독·재방문이 가장 많이 늘어난 제품 하나를 골라 다음 주 작업의 60%를 배정합니다.
- 조회수 대비 구독 전환이 높은 쇼츠 형식을 2편 더 만듭니다.

${notes.length ? '## 수집하지 못한 항목\n' + notes.map(n => '- ' + n).join('\n') : ''}
`;
writeOut('out/weekly.md', md);
console.log(md);
