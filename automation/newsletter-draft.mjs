// 주간 뉴스레터 초안: RSS 수집 → Claude 로 한국어 요약 초안 → drafts/newsletter-<날짜>.md
//   node automation/newsletter-draft.mjs [--no-ai]
// 환경 변수: ANTHROPIC_API_KEY (없으면 원문 목록만 정리)
// 초안은 사람이 사실을 확인하고 고친 뒤 발송합니다. 자동 발송하지 않습니다.
import { parseFeed } from './lib/feed.mjs';
import { readJson, writeOut, todayKST, args } from './lib/util.mjs';

const a = args();
const cfg = readJson('automation/content/feeds.json');
const since = Date.now() - (cfg.days || 7) * 864e5;
const items = [], errors = [];
for (const f of cfg.feeds) {
  try {
    const r = await fetch(f.url, { headers: { 'User-Agent': 'aragon-lab-newsletter/1.0' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const got = parseFeed(await r.text(), f.name).filter(x => x.date && x.date.getTime() >= since).slice(0, cfg.maxItemsPerFeed || 8);
    items.push(...got);
  } catch (e) { errors.push(`${f.name}: ${e.message}`); }
}
items.sort((x, y) => y.date - x.date);

const list = items.map((x, i) => `${i + 1}. [${x.source}] ${x.title}\n   ${x.link}\n   ${x.summary}`).join('\n');
let body = '';
if (items.length && !a['no-ai'] && (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN)) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic();
  const stream = client.beta.messages.stream({
    model: 'claude-opus-5-5',
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium' },
    system: '너는 한국어 Web3·개발자 주간 뉴스레터 편집자다. 주어진 기사 목록에만 근거해서 쓴다. 목록에 없는 사실, 수치, 전망은 만들지 않는다. 확실하지 않으면 "원문 확인 필요"라고 표시한다.',
    messages: [{
      role: 'user',
      content: `아래 기사 목록으로 이번 주 뉴스레터 초안을 마크다운으로 써 줘.\n형식: 제목 한 줄, 3줄 요약, 주요 소식 5~8개(각각 소제목, 2~3문장 설명, 원문 링크), 마지막에 "이번 주 개발자가 볼 것" 3개.\n\n${list}`
    }]
  });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === 'refusal') body = '_(모델이 요약을 거절했습니다. 원문 목록을 보고 직접 작성하세요.)_';
  else body = msg.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
}

const day = todayKST();
const md = [
  `<!-- 자동 생성 초안 ${day}. 사실 확인 후 발송하세요. -->`,
  body || `# 주간 브리핑 초안 ${day}\n\n(AI 요약 없이 원문 목록만 정리했습니다.)`,
  '\n---\n## 수집한 원문',
  items.map(x => `- ${x.date.toISOString().slice(0, 10)} [${x.source}] [${x.title}](${x.link})`).join('\n') || '- 이번 기간 새 글이 없습니다.',
  errors.length ? '\n## 가져오지 못한 피드\n' + errors.map(e => `- ${e}`).join('\n') : ''
].join('\n');
const f = writeOut(`drafts/newsletter-${day}.md`, md + '\n');
console.log(`초안 작성: ${f} (원문 ${items.length}건, 실패 피드 ${errors.length}개)`);
