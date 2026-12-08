// 허브에 표시되는 모든 서비스 주소를 점검합니다.
//   node automation/check-links.mjs [--timeout 15000] [--file site/projects.json]
// 결과: out/links.json, out/links.md  /  실패가 있으면 GITHUB_OUTPUT 에 failed=<개수>
import { readJson, writeOut, setOutput, args, todayKST } from './lib/util.mjs';
import { check as rawCheck } from './lib/http.mjs';
const check = url => rawCheck(url, timeout);

const a = args();
const timeout = Number(a.timeout || 15000);
const data = readJson(a.file || 'site/projects.json');
const targets = data.projects.filter(p => p.visible !== false && p.url);

const results = [];
for (let i = 0; i < targets.length; i += 6) {
  const batch = targets.slice(i, i + 6);
  results.push(...await Promise.all(batch.map(async p => {
    let r = await check(p.url);
    if (!r.ok) { await new Promise(s => setTimeout(s, 3000)); r = await check(p.url); } // 일시 오류 재시도 1회
    return { id: p.id, name: p.name, url: p.url, ...r };
  })));
}

const failed = results.filter(r => !r.ok);
const slow = results.filter(r => r.ok && r.ms > 5000);
writeOut('out/links.json', JSON.stringify({ date: todayKST(), results }, null, 2));
const md = [
  `# 서비스 상태 점검 ${todayKST()}`,
  '',
  `정상 ${results.length - failed.length} / 전체 ${results.length}` + (slow.length ? ` · 느림(5초 이상) ${slow.length}` : ''),
  '',
  failed.length ? '## 응답 실패\n\n| 서비스 | 주소 | 상태 |\n|---|---|---|\n' +
    failed.map(r => `| ${r.name} | ${r.url} | ${r.status || r.error} |`).join('\n') : '모든 서비스가 정상 응답했습니다.',
  slow.length ? '\n## 느린 서비스\n\n' + slow.map(r => `- ${r.name}: ${(r.ms / 1000).toFixed(1)}초`).join('\n') : ''
].join('\n');
writeOut('out/links.md', md + '\n');
setOutput('failed', failed.length);
console.log(md);
