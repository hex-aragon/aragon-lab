#!/usr/bin/env node
// 허브에 보이는 작품·기관 사례를 켜고 끄거나 추가·삭제합니다.
//   node scripts/project.mjs list
//   node scripts/project.mjs hide psea          # 숨기기 (데이터는 남김)
//   node scripts/project.mjs show psea          # 다시 보이기
//   node scripts/project.mjs add-client <id> "<이름>" "<한 줄 설명>" <https://주소>
//   node scripts/project.mjs remove <id>        # 완전히 삭제
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../site/projects.json', import.meta.url));
const load = () => JSON.parse(readFileSync(FILE, 'utf8'));
const save = d => writeFileSync(FILE, JSON.stringify(d, null, 2) + '\n');

export function run(data, [cmd, id, ...rest]) {
  const find = () => {
    const p = data.projects.find(x => x.id === id);
    if (!p) throw new Error(`"${id}" 항목이 없습니다. list 로 id 를 확인하세요.`);
    return p;
  };
  switch (cmd) {
    case 'list':
      return data.projects.map(p => `${p.visible === false ? '숨김' : '표시'}  ${p.section === 'client' ? '[기관]' : '[작품]'} ${p.id.padEnd(12)} ${p.name}`).join('\n');
    case 'hide': find().visible = false; return `${id} 숨김`;
    case 'show': find().visible = true; return `${id} 표시`;
    case 'remove': {
      find();
      data.projects = data.projects.filter(x => x.id !== id);
      return `${id} 삭제`;
    }
    case 'add-client': {
      const [name, tagline, url] = rest;
      if (!id || !/^[a-z0-9-]+$/.test(id)) throw new Error('id 는 영문 소문자·숫자·하이픈만 씁니다.');
      if (data.projects.some(x => x.id === id)) throw new Error(`"${id}" 는 이미 있습니다.`);
      if (!name || !tagline || !/^https:\/\//.test(url || '')) throw new Error('사용법: add-client <id> "<이름>" "<설명>" <https://주소>');
      data.projects.push({ id, name, tagline, category: '기관 구축', url, visible: true, section: 'client' });
      return `${id} 기관 사례 추가`;
    }
    default:
      throw new Error('명령: list | hide <id> | show <id> | add-client <id> <이름> <설명> <주소> | remove <id>');
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const data = load();
    const msg = run(data, process.argv.slice(2));
    if (process.argv[2] !== 'list') save(data);
    console.log(msg);
  } catch (e) { console.error(e.message); process.exit(1); }
}
