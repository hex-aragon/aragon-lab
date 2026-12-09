import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadDecks, renderDeck } from '../study/build.mjs';
import { chunk, secondsFor } from '../study/video.mjs';

import { TYPES } from '../study/build.mjs';

test('스터디 덱: 모든 장에 형식과 해설이 있다', async () => {
  const decks = await loadDecks();
  assert.ok(decks.length >= 1);
  for (const d of decks) {
    assert.match(d.id, /^[a-z0-9-]+$/);
    assert.ok(d.title && d.summary && d.source && d.color, d.id);
    d.slides.forEach((s, i) => {
      assert.ok(TYPES.includes(s.t), `${d.id} ${i + 1}: 형식 ${s.t}`);
      assert.ok((s.note || '').length >= 30, `${d.id} ${i + 1}: 해설이 너무 짧음`);
    });
    assert.equal(d.slides[0].t, 'cover', `${d.id}: 첫 장은 표지`);
  }
});

test('스터디 덱: site/study 빌드 결과가 최신이다 (npm run study:build)', async () => {
  for (const d of await loadDecks()) {
    const built = readFileSync(new URL(`../site/study/${d.id}/index.html`, import.meta.url), 'utf8');
    assert.equal(built, renderDeck(d), `${d.id}: 내용이 바뀌었는데 다시 빌드하지 않았습니다`);
  }
});

test('영상 자막 나누기', () => {
  const parts = chunk('첫 문장입니다. 두 번째 문장은 조금 더 깁니다, 그래서 쉼표에서 나눌 수도 있습니다. 끝!', 30);
  assert.ok(parts.length >= 3);
  assert.ok(parts.every(p => p.length <= 40));
  assert.equal(parts.join(' ').replace(/\s+/g, ''), '첫문장입니다.두번째문장은조금더깁니다,그래서쉼표에서나눌수도있습니다.끝!');
  assert.ok(secondsFor('짧다') >= 2.4);
  assert.ok(secondsFor('가'.repeat(62)) > 10);
});
