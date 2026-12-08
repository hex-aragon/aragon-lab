{
  const TOPICS = [
    ['fortune', '운세·생활'], ['hanja', '한자·서예'], ['english', '영어 말하기'],
    ['game', '새 게임'], ['dev', '개발·AI 제작기']
  ];
  const COLORS = { '게임': '--b', '학습': '--a', '생활': '--r', '개발자': '--g', '산업': '--g', '하드웨어': '--g', '기관 구축': '--ink' };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = u => /^https:\/\//.test(u || '') ? u : '#';
  const withRef = u => { try { const x = new URL(u); x.searchParams.set('ref', 'aragon-hub'); return x.toString(); } catch { return '#'; } };
  const col = p => `var(${COLORS[p.category] || '--b'})`;
  const $ = id => document.getElementById(id);

  const card = p => `<a class="card" style="--c:${col(p)}" href="${esc(withRef(safeUrl(p.url)))}" target="_blank" rel="noopener">
    <small>${esc(p.category)}${p.appsInToss ? `<span class="badge">앱인토스 ${esc(p.appsInToss)}</span>` : ''}</small>
    <h3>${esc(p.name)}</h3><p>${esc(p.tagline)}</p><span class="go">열어 보기 →</span></a>`;

  function render(data) {
    const s = data.studio || {};
    const all = (data.projects || []).filter(p => p.visible !== false);
    const works = all.filter(p => p.section !== 'client');
    const clients = all.filter(p => p.section === 'client');
    if (s.tagline) $('tagline').textContent = s.tagline;
    const games = works.filter(p => p.category === '게임').length;
    $('stats').innerHTML = `<div><b>${works.length}</b>운영 중인 작품</div><div><b>${games}</b>브라우저 게임</div><div><b>${works.length - games}</b>서비스·도구</div>`;

    const feat = works.filter(p => p.featured).slice(0, 5); // 큰 타일 1 + 4 = 3열·2열 모두 빈칸 없음
    $('board').innerHTML = feat.map((p, i) => {
      const c = COLORS[p.category] || '--b';
      return `<a class="st${i === 0 ? ' big' : ''}${c === '--a' ? ' am' : ''}" style="--c:var(${c})" href="${esc(withRef(safeUrl(p.url)))}" target="_blank" rel="noopener"><b>${esc(p.name)}</b><span>${esc(p.category)}</span></a>`;
    }).join('');

    const cats = ['전체', ...new Set(works.map(p => p.category))];
    let cur = '전체';
    const draw = () => {
      $('list').innerHTML = works.filter(p => cur === '전체' || p.category === cur).map(card).join('');
      $('filters').innerHTML = cats.map(c => `<button role="tab" aria-selected="${c === cur}" data-c="${esc(c)}">${esc(c)}</button>`).join('');
    };
    $('filters').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { cur = b.dataset.c; draw(); } });
    draw();

    if (clients.length) $('client-list').innerHTML = clients.map(card).join('');
    else { $('clients').hidden = true; $('nav-clients').hidden = true; }

    if (s.youtube) { const y = $('yt-link'); y.href = safeUrl(s.youtube); y.hidden = false; }
    const alt = [];
    if (s.youtube) alt.push(`<a href="${esc(safeUrl(s.youtube))}" target="_blank" rel="noopener">유튜브 구독</a>`);
    if (s.kakaoChannel) alt.push(`<a href="${esc(safeUrl(s.kakaoChannel))}" target="_blank" rel="noopener">카카오톡 채널 추가</a>`);
    $('alt-ch').innerHTML = alt.length ? '다른 방법으로도 받아 볼 수 있어요: ' + alt.join(' · ') : '';

    if (data.monetization && data.monetization.enabled) {
      $('biz').hidden = false;
      if (s.contactEmail) $('contact').textContent = '문의: ' + s.contactEmail;
    }
    if (s.github) $('gh').href = safeUrl(s.github);
  }

  $('topics').innerHTML = TOPICS.map(([k, v]) => `<label class="chip"><input type="checkbox" name="topics" value="${k}"> ${v}</label>`).join('');
  $('yr').textContent = new Date().getFullYear();

  const params = new URLSearchParams(location.search);
  const pre = params.get('topic');
  if (pre) document.querySelectorAll('#topics input').forEach(i => { if (i.value === pre) i.checked = true; });

  $('subform').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, msg = $('msg');
    const email = f.email.value.trim();
    const topics = [...f.querySelectorAll('input[name=topics]:checked')].map(i => i.value);
    msg.className = 'msg';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = '이메일 주소를 확인해 주세요.'; msg.classList.add('err'); return; }
    if (!$('consent').checked) { msg.textContent = '수집·이용 동의가 필요합니다.'; msg.classList.add('err'); return; }
    msg.textContent = '보내는 중…';
    try {
      const r = await fetch(window.ARAGON_SUBSCRIBE_URL || '/api/subscribe', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, topics, source: params.get('ref') || 'hub', consent: true, company: f.company.value })
      });
      if (!r.ok) throw new Error(r.status);
      msg.textContent = '구독되었습니다. 첫 소식을 곧 보내 드릴게요.'; msg.classList.add('ok'); f.reset();
    } catch {
      msg.textContent = '지금은 구독을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.'; msg.classList.add('err');
    }
  });

  fetch('projects.json').then(r => r.json()).then(render).catch(() => {
    $('list').innerHTML = '<p>작품 목록을 불러오지 못했습니다.</p>';
  });
}
