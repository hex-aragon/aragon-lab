(() => {
  const $ = s => document.querySelector(s);
  const slides = [...document.querySelectorAll('.slide')];
  const stage = $('.stage'), count = $('#count'), prog = $('.prog'), note = $('#note');
  const params = new URLSearchParams(location.search);
  const narrow = () => matchMedia('(max-width: 760px)').matches;
  let i = 0;

  // 역(진행 위치) 표시: 노선 위 현재 위치를 슬라이드 순서에 비례해 내린다
  slides.forEach((s, k) => {
    const st = s.querySelector('.stn');
    if (st && !s.classList.contains('cover')) st.style.top = `calc(var(--u) * ${76 + Math.round((k / Math.max(1, slides.length - 1)) * 700)})`;
  });

  function fit() {
    if (document.body.classList.contains('read')) return;
    const w = innerWidth, h = innerHeight - 52;
    stage.style.transform = `scale(${Math.min(w / 1600, h / 900)})`;
  }
  function show(n, push = true) {
    i = Math.max(0, Math.min(slides.length - 1, n));
    slides.forEach((s, k) => s.classList.toggle('on', k === i));
    count.textContent = `${i + 1} / ${slides.length}`;
    prog.style.width = `${((i + 1) / slides.length) * 100}%`;
    note.querySelector('p').textContent = slides[i].dataset.note || '';
    if (push) history.replaceState(null, '', `#${i + 1}`);
  }
  function setRead(on) {
    document.body.classList.toggle('read', on);
    $('#mode').textContent = on ? '발표 모드' : '읽기 모드';
    if (on) { stage.style.transform = ''; slides[i].scrollIntoView({ block: 'start' }); }
    else { fit(); show(i, false); }
  }

  addEventListener('resize', fit);
  addEventListener('keydown', e => {
    if (document.body.classList.contains('read') || e.target.closest('summary')) return;
    if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); show(i + 1); }
    else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); show(i - 1); }
    else if (e.key === 'Home') show(0);
    else if (e.key === 'End') show(slides.length - 1);
    else if (e.key === 'n' || e.key === 'N') note.hidden = !note.hidden;
    else if (e.key === 'f' || e.key === 'F') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
  });
  let x0 = null;
  $('.deck').addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  $('.deck').addEventListener('touchend', e => {
    if (x0 == null || document.body.classList.contains('read')) return;
    const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1));
  });
  $('#prev').onclick = () => show(i - 1);
  $('#next').onclick = () => show(i + 1);
  $('#notes').onclick = () => { note.hidden = !note.hidden; };
  $('#mode').onclick = () => setRead(!document.body.classList.contains('read'));
  $('#print').onclick = () => print();
  addEventListener('beforeprint', () => document.querySelectorAll('.qs details').forEach(d => d.open = true));

  // 영상 렌더러가 쓰는 함수 (study/video.mjs)
  window.__deck = {
    count: slides.length,
    notes: slides.map(s => s.dataset.note || ''),
    go(n, caption) {
      document.body.classList.remove('read'); show(n, false);
      slides[n].querySelectorAll('details').forEach(d => d.open = true);
      let c = slides[n].querySelector('.cap');
      if (!c) { c = document.createElement('div'); c.className = 'cap'; slides[n].append(c); }
      c.textContent = caption || ''; c.classList.toggle('on', !!caption);
    }
  };

  const start = parseInt(location.hash.slice(1), 10);
  show(Number.isFinite(start) ? start - 1 : 0, false);
  if (params.get('mode') === 'read' || (narrow() && params.get('mode') !== 'present')) setRead(true); else fit();
})();
