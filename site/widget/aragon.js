/*!
 * Aragon Lab 공통 위젯: 구독 폼 + 다른 작품 보기
 * 사용법 (각 서비스의 </body> 직전):
 *   <script src="https://aragon-lab.vercel.app/widget/aragon.js" charset="utf-8" data-service="seoye" data-topic="hanja" defer></script>
 * 옵션:
 *   data-service  projects.json의 id (자기 자신은 추천에서 제외)
 *   data-topic    구독 기본 주제: fortune | hanja | english | game | dev
 *   data-target   위젯을 넣을 요소의 CSS 선택자 (없으면 body 끝)
 *   data-mode     "full"(기본) | "subscribe"(구독만) | "works"(작품만)
 *   data-theme    "auto"(기본) | "light" | "dark"
 */
(function () {
  var me = document.currentScript;
  if (!me) return;
  var HUB = new URL('..', me.src).href.replace(/\/$/, '');
  var ds = me.dataset;
  var service = ds.service || '';
  var topic = ds.topic || '';
  var mode = ds.mode || 'full';
  var TOPIC_LABEL = { fortune: '운세·생활', hanja: '한자·서예', english: '영어 말하기', game: '새 게임', dev: '개발·AI 제작기' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ref(u) { try { var x = new URL(u); if (x.protocol !== 'https:') return '#'; x.searchParams.set('ref', 'w-' + service); return x.toString(); } catch (e) { return '#'; } }

  var host = document.createElement('div');
  host.className = 'aragon-widget';
  var target = ds.target && document.querySelector(ds.target);
  (target || document.body).appendChild(host);
  var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;

  var theme = ds.theme || 'auto';
  var css = ':host{all:initial;display:block}' +
    '.w{--bg:#fff;--ink:#111418;--mute:#5a616b;--line:#e3e6ea;--b:#0a5cff;font:15px/1.55 "Noto Sans KR",system-ui,sans-serif;color:var(--ink);background:var(--bg);border-top:1px solid var(--line);padding:24px 16px}' +
    (theme === 'dark' ? '.w{--bg:#0e1116;--ink:#eef0f3;--mute:#9aa3ae;--line:#262b33}' : '') +
    (theme === 'auto' ? '@media(prefers-color-scheme:dark){.w{--bg:#0e1116;--ink:#eef0f3;--mute:#9aa3ae;--line:#262b33}}' : '') +
    '.in{max-width:960px;margin:0 auto;display:grid;gap:20px;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))}' +
    'h4{margin:0 0 8px;font-size:16px}p{margin:0 0 10px;color:var(--mute);font-size:14px}' +
    'form{display:flex;flex-wrap:wrap;gap:8px}input[type=email]{flex:1 1 180px;min-height:44px;font-size:16px;padding:0 12px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--ink)}' +
    'button{min-height:44px;padding:0 16px;border:0;border-radius:10px;background:var(--ink);color:var(--bg);font:600 15px inherit;cursor:pointer}' +
    'label{display:flex;gap:6px;align-items:flex-start;font-size:12px;color:var(--mute);flex-basis:100%}label input{margin-top:3px}' +
    '.hp{position:absolute;left:-9999px}.msg{flex-basis:100%;margin:0;font-size:13px;font-weight:600}' +
    'ul{list-style:none;margin:0;padding:0;display:grid;gap:8px}a{color:var(--ink)}li a{display:block;padding:10px 12px;border:1px solid var(--line);border-radius:10px;text-decoration:none}li a span{display:block;font-size:13px;color:var(--mute)}' +
    '.hub{display:inline-block;margin-top:10px;font-size:13px;font-weight:600}' +
    'button:focus-visible,input:focus-visible,a:focus-visible{outline:3px solid var(--b);outline-offset:2px}';

  var sub = '<div><h4>새 소식 받아 보기</h4><p>' + esc(TOPIC_LABEL[topic] ? TOPIC_LABEL[topic] + ' 소식과 ' : '') + 'Aragon Lab의 새 작품을 메일로 보내 드려요.</p>' +
    '<form novalidate><input type="email" name="email" placeholder="이메일 주소" autocomplete="email" required aria-label="이메일 주소">' +
    '<input class="hp" name="company" tabindex="-1" autocomplete="off" aria-hidden="true">' +
    '<button type="submit">구독</button>' +
    '<label><input type="checkbox" name="consent"> 이메일과 관심 주제를 소식 발송 목적으로 수집·이용하는 데 동의합니다.</label>' +
    '<p class="msg" role="status"></p></form></div>';
  var works = '<div><h4>Aragon Lab의 다른 작품</h4><ul class="list"><li><span>불러오는 중…</span></li></ul><a class="hub" href="' + esc(ref(HUB + '/')) + '" target="_blank" rel="noopener">전체 작품 보기 →</a></div>';

  root.innerHTML = '<style>' + css + '</style><div class="w"><div class="in">' +
    (mode !== 'works' ? sub : '') + (mode !== 'subscribe' ? works : '') + '</div></div>';

  var form = root.querySelector('form');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    var msg = form.querySelector('.msg');
    var email = form.email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = '이메일 주소를 확인해 주세요.'; return; }
    if (!form.consent.checked) { msg.textContent = '수집·이용 동의가 필요합니다.'; return; }
    msg.textContent = '보내는 중…';
    fetch(HUB + '/api/subscribe', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email, topics: topic ? [topic] : [], source: 'w-' + service, consent: true, company: form.company.value })
    }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      msg.textContent = '구독되었습니다. 고마워요!'; form.reset();
    }).catch(function () { msg.textContent = '잠시 후 다시 시도해 주세요.'; });
  });

  var list = root.querySelector('.list');
  if (list) fetch(HUB + '/projects.json').then(function (r) { return r.json(); }).then(function (d) {
    var ps = (d.projects || []).filter(function (p) { return p.visible !== false && p.section !== 'client' && p.id !== service; });
    ps.sort(function (a, b) {
      var sa = (topic && (a.topics || []).indexOf(topic) >= 0 ? 2 : 0) + (a.featured ? 1 : 0) + Math.random();
      var sb = (topic && (b.topics || []).indexOf(topic) >= 0 ? 2 : 0) + (b.featured ? 1 : 0) + Math.random();
      return sb - sa;
    });
    list.innerHTML = ps.slice(0, 3).map(function (p) {
      return '<li><a href="' + esc(ref(p.url)) + '" target="_blank" rel="noopener">' + esc(p.name) + '<span>' + esc(p.tagline) + '</span></a></li>';
    }).join('');
  }).catch(function () { list.innerHTML = ''; });
})();
