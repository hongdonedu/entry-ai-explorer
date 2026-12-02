/* 엔트리 AI 탐험대 — 화면과 동작
   진행 기록은 이 브라우저(localStorage)에만 저장하고, 어디로도 보내지 않아요. */
(function () {
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = s => esc(s)
  .replace(/\[\[(.+?)\]\]/g, '<span class="ui">$1</span>')
  .replace(/&lt;&lt;(\w+)\|(.+?)&gt;&gt;/g, '<span class="cat c-$1">$2</span>')
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

/* ───── 저장 ───── */
const KEY = 'entry-ai-explorer-v1';
let S = {};
try { S = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { S = {}; }
S = Object.assign({ name: '', steps: {}, quiz: {}, done: {}, plan: {}, big: false }, S);
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 저장을 못 해도 수업은 계속돼요 */ } };

const MAP = Object.fromEntries(MISSIONS.map(m => [m.id, m]));
const partOf = m => PARTS.find(p => p.id === m.part);
const view = $('#view');
const cleanups = [];

/* ───── 엔트리 블록 그리기 ───── */
function inl(s) {
  let o = '', i = 0, buf = '';
  const flush = () => { if (buf.trim()) o += `<span>${esc(buf.trim())}</span>`; buf = ''; };
  while (i < s.length) {
    const ch = s[i];
    if (ch === '"') { flush(); const j = s.indexOf('"', i + 1); o += `<span class="v">${esc(s.slice(i + 1, j))}</span>`; i = j + 1; }
    else if (ch === '[') { flush(); const j = s.indexOf(']', i); o += `<span class="dd">${esc(s.slice(i + 1, j))}</span>`; i = j + 1; }
    else if (ch === '{') {
      flush();
      let d = 1, j = i + 1;
      while (j < s.length && d) { if (s[j] === '{') d++; else if (s[j] === '}') d--; j++; }
      let inner = s.slice(i + 1, j - 1);
      const bool = inner[0] === '?';
      if (bool) inner = inner.slice(1);
      const k = inner.indexOf('|');
      o += k < 0 ? `<span class="slot">${esc(inner)}</span>`
                 : `<span class="vb${bool ? ' hex' : ''} c-${inner.slice(0, k)}">${inl(inner.slice(k + 1))}</span>`;
      i = j;
    }
    else { buf += ch; i++; }
  }
  flush();
  return o;
}
const parseLine = t => { const m = t.match(/^(\w+)([:>=?^])\s?(.*)$/); return m ? { cat: m[1], kind: m[2], text: m[3] } : { cat: 'flow', kind: ':', text: t }; };
function blockHTML(l) {
  const c = `c-${l.cat}`;
  if (l.kind === '^') return `<div class="blk hat ${c}"><span class="hi">${/^시작하기/.test(l.text) ? '▶' : '●'}</span>${inl(l.text)}</div>`;
  if (l.kind === '=') return `<div class="blk val ${c}">${inl(l.text)}</div>`;
  if (l.kind === '?') return `<div class="blk bool ${c}">${inl(l.text)}</div>`;
  return `<div class="blk ${c}">${inl(l.text)}</div>`;
}
function renderStack(lines) {
  let i = 0;
  const ind = s => s.match(/^ */)[0].length;
  function seq(indent) {
    let h = '';
    while (i < lines.length) {
      const raw = lines[i];
      if (ind(raw) < indent || raw.trim()[0] === '~') break;
      const l = parseLine(raw.trim());
      i++;
      if (l.kind === '>') {
        h += `<div class="cb c-${l.cat}"><div class="bar">${inl(l.text)}</div><div class="body">${seq(indent + 2)}</div>`;
        while (i < lines.length && lines[i].trim()[0] === '~' && ind(lines[i]) === indent) {
          const mid = lines[i].trim().slice(1).trim();
          i++;
          h += `<div class="bar mid">${esc(mid)}</div><div class="body">${seq(indent + 2)}</div>`;
        }
        h += '<div class="foot"></div></div>';
      } else h += blockHTML(l);
    }
    return h;
  }
  return `<div class="stack">${seq(0)}</div>`;
}
function code(src, cls = '') {
  const stacks = src.split(/\n---\n/).map(s => renderStack(s.split('\n').filter(x => x.trim())));
  return `<div class="code${stacks.length > 1 ? ' multi' : ''} ${cls}">${stacks.join('')}</div>`;
}

/* ───── 작은 도구 ───── */
let toastT;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2600);
}
function confetti() {
  const box = document.createElement('div');
  box.className = 'confetti';
  const colors = ['#ffc845', '#6a3dff', '#12b886', '#ff5d8f', '#1c9ee8', '#ff8a1f'];
  for (let i = 0; i < 46; i++) {
    const p = document.createElement('i');
    p.style.left = Math.random() * 100 + '%';
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = Math.random() * 0.5 + 's';
    p.style.transform = `rotate(${Math.random() * 360}deg)`;
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 2800);
}
function modal(html, wide) {
  const host = $('#modalHost');
  host.innerHTML = `<div class="modal"><div class="modal-card${wide ? ' wide' : ''}">${html}</div></div>`;
  const m = $('.modal', host);
  const close = () => { host.innerHTML = ''; document.body.classList.remove('print-cert'); };
  m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) close(); });
  return { el: m, close };
}
const doneCount = () => MISSIONS.filter(m => S.done[m.id]).length;
const nextMission = () => MISSIONS.find(m => !S.done[m.id]);

/* ───── 옆 메뉴, 윗줄 ───── */
function buildNav(cur) {
  let h = '';
  PARTS.forEach(p => {
    h += `<div class="nav-label" style="--pc:${p.color}"><i></i>${p.no}부 · ${esc(p.name)}</div>`;
    MISSIONS.filter(m => m.part === p.id).forEach(m => {
      const n = MISSIONS.indexOf(m) + 1;
      h += `<a href="#/m/${m.id}" class="${cur === m.id ? 'on' : ''} ${S.done[m.id] ? 'done' : ''}"><span class="num">${S.done[m.id] ? '✓' : n}</span><span>${esc(m.title)}</span></a>`;
    });
  });
  $('#nav').innerHTML = h;
  $$('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === cur));
  const d = doneCount();
  $('#progBar').style.width = d / MISSIONS.length * 100 + '%';
  $('#progText').textContent = `${d}/${MISSIONS.length}`;
  $('#nameLabel').textContent = S.name || '이름 쓰기';
  const on = $('#nav a.on');
  if (on) on.scrollIntoView({ block: 'nearest' });
}
function crumb(main, sub) { $('#crumbMain').textContent = main; $('#crumbSub').textContent = sub || ''; }
function closeSide() { $('#sidebar').classList.remove('open'); $('#scrim').hidden = true; }

/* ───── 탐험 지도(홈) ───── */
function viewHome() {
  crumb('탐험 지도', '미션을 차례대로 따라 해요');
  const d = doneCount(), next = nextMission(), all = d === MISSIONS.length;
  let h = `
  <section class="hero">
    <div>
      <span class="eyebrow">5~6학년 실과 · 프로그래밍과 인공지능</span>
      <h1>엔트리 AI 탐험대</h1>
      <p>블록 코딩 기초부터 인공지능 모델 학습까지! 미션 ${MISSIONS.length}개를 차례대로 따라 하면 나만의 AI 작품을 만들 수 있어요.</p>
      <div class="row">
        ${all ? '<button class="btn sun big" id="certBtn">🏅 수료증 보기</button>'
              : `<a class="btn sun big" href="#/m/${next.id}">${d ? '이어서 하기' : '탐험 시작하기'} · 미션 ${MISSIONS.indexOf(next) + 1}</a>`}
        <a class="btn" href="#/dict">🧩 AI 블록 사전</a>
      </div>
    </div>
    <img class="hero-bot" src="img_hero.webp" alt="코딩 블록을 쌓는 아이봇">
  </section>
  <section class="howto">
    <div><em>📖</em><b>읽어요</b><span>아이봇의 설명과 오늘의 목표를 읽어요.</span></div>
    <div><em>🧩</em><b>따라 해요</b><span>엔트리를 열고 블록 그림과 똑같이 조립해요.</span></div>
    <div><em>⭐</em><b>도전해요</b><span>별 하나부터 셋까지, 스스로 바꿔 봐요.</span></div>
    <div><em>✅</em><b>확인해요</b><span>퀴즈를 풀고 완료 도장을 받아요.</span></div>
  </section>`;
  PARTS.forEach(p => {
    const ms = MISSIONS.filter(m => m.part === p.id);
    const pd = ms.filter(m => S.done[m.id]).length;
    h += `<section class="part" style="--pc:${p.color}">
      <div class="part-head"><div class="part-badge">${p.no}</div>${p.img ? `<img class="part-img" src="${p.img}" alt="">` : ''}<div><h2>${esc(p.name)}</h2><p>${esc(p.desc)}</p></div><div class="part-count">${pd} / ${ms.length}</div></div>
      <div class="tiles">${ms.map(m => {
        const n = MISSIONS.indexOf(m) + 1, isNext = next && next.id === m.id;
        return `<a class="tile ${S.done[m.id] ? 'done' : ''} ${isNext ? 'next' : ''}" href="#/m/${m.id}">
          ${S.done[m.id] ? '<span class="stamp">완료!</span>' : isNext ? '<span class="here">여기부터</span>' : ''}
          <span class="ico">${m.icon}</span><span class="no">미션 ${n}</span><b>${esc(m.title)}</b><small>${esc(m.sub)}</small><span class="time">⏱ ${m.time}</span></a>`;
      }).join('')}</div></section>`;
  });
  h += '<p class="credit">엔트리 화면과 블록 이름의 출처: 엔트리(playentry.org), 네이버 커넥트재단</p>';
  view.innerHTML = h;
  const cb = $('#certBtn');
  if (cb) cb.onclick = showCert;
}

/* ───── 미션 화면 ───── */
const SEC_TITLE = { tour: '엔트리 화면 구경하기', steps: '따라 하기', demo: '미리 보기', order: '순서 맞추기', challenge: '도전 미션', quiz: '확인 퀴즈', sort: 'AI가 숨어 있을까?', kinds: '인공지능 블록', pipe: '인공지능이 배우는 순서', terms: '꼭 알아 둘 낱말', textlab: '학습 실험실', biaslab: '편향 실험실', ideas: '아이디어 씨앗', planner: '설계서', tts: '미리 들어 보기', ipo: '입력 → 처리 → 출력' };

function leftOf(m) {
  let steps = 0, quiz = 0;
  m.body.forEach((b, si) => {
    if (b.t === 'steps') b.items.forEach((_, i) => { if (!S.steps[`${m.id}.${si}.${i}`]) steps++; });
    if (b.t === 'quiz') b.items.forEach((_, i) => { if (!S.quiz[`${m.id}.${si}.${i}`]) quiz++; });
  });
  return { steps, quiz };
}
function finishHTML(m) {
  const idx = MISSIONS.indexOf(m), nx = MISSIONS[idx + 1];
  if (S.done[m.id]) {
    return `<h3 style="justify-content:center">🎉 미션 ${idx + 1} 완료!</h3><p class="left">완료 도장을 받았어요. 정말 잘했어요!</p>
      <div class="row" style="justify-content:center">${nx ? `<a class="btn primary big" href="#/m/${nx.id}">다음 미션 · ${esc(nx.title)} →</a>` : '<button class="btn sun big" data-cert>🏅 수료증 보기</button>'}<a class="btn" href="#/">탐험 지도</a></div>`;
  }
  const l = leftOf(m), rest = [];
  if (l.steps) rest.push(`따라 하기 ${l.steps}개`);
  if (l.quiz) rest.push(`퀴즈 ${l.quiz}개`);
  return `<h3 style="justify-content:center">🏁 미션 마무리</h3>
    <p class="left">${rest.length ? `아직 남은 것: <b>${rest.join(', ')}</b>` : '모두 해냈어요! 도장을 받아요.'}</p>
    <button class="btn sun big" data-finish ${rest.length ? 'disabled' : ''}>완료 도장 받기 ✅</button>`;
}
const shot = (src, cap) => `<figure class="shot"><button class="shot-btn" data-zoom="${src}" aria-label="그림 크게 보기"><img loading="lazy" src="${src}" alt="${esc(cap || '엔트리 화면')}"></button><figcaption>📸 ${esc(cap || '실제 엔트리 화면')} <span>· 누르면 크게 보여요</span></figcaption></figure>`;
function stepHTML(m, si, b, it, i) {
  const key = `${m.id}.${si}.${i}`, ok = !!S.steps[key], label = b.check || '했어요';
  return `<div class="step ${ok ? 'ok' : ''}" data-step="${key}">
    <div class="step-n"></div>
    <div class="step-b">
      <h4>${fmt(it.h)}</h4>
      ${it.p ? `<p>${fmt(it.p)}</p>` : ''}
      ${it.list ? `<ul class="muted" style="margin:0;padding-left:1.2em;font-size:.96rem">${it.list.map(x => `<li>${fmt(x)}</li>`).join('')}</ul>` : ''}
      ${it.img ? shot(it.img, it.cap) : ''}
      ${it.code ? code(it.code) : ''}
      ${it.chips ? `<div><div class="tiny" style="margin-bottom:4px">${esc(it.chipsLabel || '')}</div><div class="chips">${it.chips.map(c => `<span class="chip">${esc(c)}</span>`).join('')}</div></div>` : ''}
      ${it.tip ? `<div class="tip">${fmt(it.tip)}</div>` : ''}
      <button class="check" data-check data-label="${esc(label)}"><i>✓</i><span>${ok ? esc(label) + '!' : (b.check ? esc(label) : '다 했으면 눌러요')}</span></button>
    </div></div>`;
}
function sectionHTML(m, b, si, no) {
  const title = b.title || SEC_TITLE[b.t] || '';
  const card = inner => `<section class="card"><h3><span class="sec-no">${no()}</span>${esc(title)}</h3>${inner}</section>`;
  switch (b.t) {
    case 'note': {
      const cls = { tipn: 'tipn', warn: 'warn', think: 'think', more: 'more' }[b.tone] || 'tipn';
      return `<aside class="note ${cls}"><em>${b.icon || '💡'}</em><div><b class="h">${fmt(b.h)}</b>${b.p ? `<p>${fmt(b.p)}</p>` : ''}${b.list ? `<ul>${b.list.map(x => `<li>${fmt(x)}</li>`).join('')}</ul>` : ''}</div></aside>`;
    }
    case 'steps': return card(`<div class="steps">${b.items.map((it, i) => stepHTML(m, si, b, it, i)).join('')}</div>`);
    case 'challenge': return card(`<p class="muted" style="margin-bottom:10px">할 수 있는 만큼 골라서 도전해요. 별이 많을수록 어려워요.</p><div class="levels">${b.items.map(c => `<div class="level"><span class="stars">${'★'.repeat(c.lv)}${'☆'.repeat(3 - c.lv)}</span><p>${fmt(c.p)}</p></div>`).join('')}</div>`);
    case 'quiz': return card(b.items.map((q, qi) => {
      const key = `${m.id}.${si}.${qi}`, ok = !!S.quiz[key];
      return `<div class="quiz-q" data-q="${key}" data-c="${q.c}"><b>Q${qi + 1}. ${fmt(q.q)}</b>
        <div class="opts">${q.a.map((a, ai) => `<button class="opt ${ok && ai === q.c ? 'right' : ''}" data-i="${ai}"><i>${ai + 1}</i><span>${fmt(a)}</span></button>`).join('')}</div>
        <div class="why" ${ok ? '' : 'hidden'}>👍 ${fmt(q.why)}</div></div>`;
    }).join(''));
    case 'tour': return card(tourHTML() + (b.img ? shot(b.img, b.cap) : ''));
    case 'demo': return card(demoHTML(b));
    case 'order': return card(`<p class="muted" style="margin-bottom:10px">${fmt(b.p)}</p><div class="order" data-w="order" data-si="${si}"></div>`);
    case 'sort': return card(`<p class="muted" style="margin-bottom:10px">카드를 보고, 인공지능이 들어 있는지 골라 보세요.</p><div class="sort" data-w="sort"></div>`);
    case 'kinds': return card(`<div class="kinds">${AI_KINDS.map(k => `<div><em>${k.e}</em><b>${esc(k.n)}</b><span>${esc(k.d)}</span></div>`).join('')}</div><p class="tiny" style="margin-top:10px">블록 하나하나가 궁금하면 <a href="#/dict">AI 블록 사전</a>을 펼쳐 보세요.</p>`);
    case 'pipe': return card(`<div class="pipe">${PIPE.map(k => `<div><em>${k.e}</em><b>${esc(k.n)}</b><span>${esc(k.d)}</span></div>`).join('')}</div>`);
    case 'ipo': return card(`<div class="pipe" style="grid-template-columns:repeat(3,1fr)">
      <div><em>⌨️</em><b>입력</b><span>키보드, 마이크, 카메라로 정보를 받아요</span></div>
      <div><em>⚙️</em><b>처리</b><span>받은 정보를 보고 판단하고 계산해요</span></div>
      <div><em>💬</em><b>출력</b><span>말하기, 움직이기, 소리로 결과를 보여 줘요</span></div></div>
      <p class="muted" style="margin-top:10px;font-size:.95rem">오늘 만들 퀴즈 작품은 <b>묻고 대답 기다리기</b>(입력) → <b>만일 대답 = 정답 이라면</b>(처리) → <b>말하기</b>(출력) 순서로 움직여요.</p>`);
    case 'terms': return card(`<div class="terms">${TERMS.map(k => `<div><b>${esc(k.n)}</b><span>${esc(k.d)}</span></div>`).join('')}</div>`);
    case 'ideas': return card(`<p class="muted" style="margin-bottom:10px">무엇을 만들지 떠오르지 않으면 여기서 골라 바꿔 봐도 좋아요.</p><div class="ideas">${IDEAS.map(k => `<div><b>${esc(k.n)}</b><span>${esc(k.d)}</span></div>`).join('')}</div>`);
    case 'textlab': return card(textlabHTML());
    case 'biaslab': return card(biaslabHTML());
    case 'planner': return card(plannerHTML());
    case 'tts': return card(ttsHTML());
  }
  return '';
}
function viewMission(m) {
  const p = partOf(m), idx = MISSIONS.indexOf(m), prev = MISSIONS[idx - 1], nx = MISSIONS[idx + 1];
  crumb(`미션 ${idx + 1}`, m.title);
  let n = 0;
  const no = () => ++n;
  view.innerHTML = `
    <header class="m-head" style="--pc:${p.color}">
      <div class="eyebrow">${p.no}부 · ${esc(p.name)} &nbsp;|&nbsp; 미션 ${idx + 1} &nbsp;|&nbsp; ⏱ ${m.time}</div>
      <h1><em>${m.icon}</em>${esc(m.title)}</h1>
      <p class="muted">${esc(m.sub)}</p>
      <ul class="goals">${m.goals.map(g => `<li>${esc(g)}</li>`).join('')}</ul>
    </header>
    <div class="talk"><img src="img_bot.webp" alt="아이봇"><div class="bubble">${fmt(m.talk)}</div></div>
    ${m.body.map((b, si) => sectionHTML(m, b, si, no)).join('')}
    <section class="card finish" id="finish">${finishHTML(m)}</section>
    <div class="pager">${prev ? `<a class="btn small" href="#/m/${prev.id}">← ${esc(prev.title)}</a>` : '<span></span>'}${nx ? `<a class="btn small" href="#/m/${nx.id}">${esc(nx.title)} →</a>` : '<span></span>'}</div>`;

  const refresh = () => { $('#finish').innerHTML = finishHTML(m); buildNav(m.id); };
  view.onclick = e => {
    const chk = e.target.closest('[data-check]');
    if (chk) {
      const st = chk.closest('[data-step]'), key = st.dataset.step, on = !S.steps[key];
      if (on) S.steps[key] = 1; else delete S.steps[key];
      st.classList.toggle('ok', on);
      const custom = chk.dataset.label !== '했어요';
      $('span', chk).textContent = on ? chk.dataset.label + '!' : (custom ? chk.dataset.label : '다 했으면 눌러요');
      save(); refresh(); return;
    }
    const opt = e.target.closest('.opt');
    if (opt) {
      const q = opt.closest('[data-q]');
      if (S.quiz[q.dataset.q]) return;
      if (+opt.dataset.i === +q.dataset.c) {
        opt.classList.add('right'); $('.why', q).hidden = false;
        S.quiz[q.dataset.q] = 1; save(); refresh();
      } else {
        opt.classList.add('wrong'); toast('다시 한번 생각해 봐요!');
        setTimeout(() => opt.classList.remove('wrong'), 700);
      }
      return;
    }
    if (e.target.closest('[data-finish]')) {
      S.done[m.id] = 1; save(); refresh(); confetti();
      toast(doneCount() === MISSIONS.length ? '모든 미션 완료! 수료증을 받을 수 있어요 🏅' : `미션 ${idx + 1} 완료 도장을 받았어요!`);
      return;
    }
    if (e.target.closest('[data-cert]')) showCert();
    const z = e.target.closest('[data-zoom]');
    if (z) modal(`<div class="modal-head"><h2>📸 실제 엔트리 화면</h2><button class="icon-btn" data-close>✕</button></div><img class="zoom-img" src="${z.dataset.zoom}" alt="">`, true);
  };

  // 체험 활동 붙이기
  $$('[data-w]', view).forEach(el => {
    const w = el.dataset.w;
    if (w === 'tour') mountTour(el);
    else if (w === 'demo') mountDemo(el);
    else if (w === 'order') mountOrder(el, m.body[+el.dataset.si].lines);
    else if (w === 'sort') mountSort(el);
    else if (w === 'textlab') mountTextlab(el);
    else if (w === 'biaslab') mountBiaslab(el);
    else if (w === 'planner') mountPlanner(el);
    else if (w === 'tts') mountTts(el);
  });
}

/* ───── 체험: 엔트리 화면 구경 ───── */
function tourHTML() {
  const cats = [['start', '시작'], ['flow', '흐름'], ['move', '움직임'], ['looks', '생김새'], ['sound', '소리'], ['judge', '판단'], ['calc', '계산'], ['var', '자료'], ['ai', '인공지능']];
  return `<p class="muted" style="margin-bottom:12px">엔트리 \'작품 만들기\' 화면을 간단히 그린 그림이에요. 번호 다섯 개를 모두 눌러 보세요.</p>
  <div class="tour" data-w="tour">
    <div class="mock"><div class="mock-top"><span>entry</span><span>작품 만들기</span></div>
      <div class="mock-grid">
        <div class="hot h-stage" role="button" tabindex="0" data-k="stage"><span class="pin">1</span><svg viewBox="0 0 120 120"><use href="#bot"/></svg></div>
        <div class="hot h-run" role="button" tabindex="0" data-k="run"><span class="pin">2</span>▶ 시작하기</div>
        <div class="hot h-obj" role="button" tabindex="0" data-k="obj"><span class="pin">3</span><span>🤖 엔트리봇</span></div>
        <div class="hot h-pal" role="button" tabindex="0" data-k="pal"><span class="pin">4</span>${cats.map(c => `<span class="c-${c[0]}">${c[1]}</span>`).join('')}</div>
        <div class="hot h-ws" role="button" tabindex="0" data-k="ws"><span class="pin">5</span>${renderStack(['start^ 시작하기 버튼을 클릭했을 때', 'flow> "10" 번 반복하기', '  move: 이동 방향으로 "10" 만큼 움직이기'])}</div>
      </div>
    </div>
    <div class="tour-info"><h4>번호를 눌러 보세요</h4><p class="muted">그림 속 ①~⑤를 누르면 이름과 하는 일이 여기에 나와요.</p><div class="dots">${TOUR.map(() => '<i></i>').join('')}</div></div>
  </div>`;
}
function mountTour(el) {
  const seen = new Set(), info = $('.tour-info', el);
  const pick = hot => {
    const t = TOUR.find(x => x.k === hot.dataset.k);
    seen.add(t.k);
    $$('.hot', el).forEach(h => h.classList.toggle('on', h === hot));
    hot.classList.add('seen');
    info.innerHTML = `<h4>${'①②③④⑤'[t.n - 1]} ${esc(t.name)}</h4><p class="muted">${esc(t.d)}</p>
      <div class="dots">${TOUR.map(x => `<i class="${seen.has(x.k) ? 'on' : ''}"></i>`).join('')}</div>
      ${seen.size === TOUR.length ? '<p class="ok-msg" style="margin-top:8px">🎉 다섯 곳을 모두 찾았어요!</p>' : ''}`;
  };
  el.addEventListener('click', e => { const h = e.target.closest('.hot'); if (h) pick(h); });
  el.addEventListener('keydown', e => { const h = e.target.closest('.hot'); if (h && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(h); } });
}

/* ───── 체험: 미리 보기 실행 화면 ───── */
function demoHTML(b) {
  const voice = b.kind === 'voice' ? ['앞으로', '뒤로', '점프'].map(c => `<button class="voice-btn" data-cmd="${c}">🎤 "${c}"</button>`).join('') : '';
  return `<div class="demo" data-w="demo" data-kind="${b.kind}">
    <div class="stage"><div class="spr"><div class="bub" hidden></div><img src="img_bot.webp" alt="" draggable="false"></div></div>
    <div class="demo-bar"><button class="run-btn">▶ 시작하기</button>${voice}</div>
    <p class="tiny">${fmt(b.cap || '')}</p></div>`;
}
function mountDemo(el) {
  const kind = el.dataset.kind, spr = $('.spr', el), bub = $('.bub', el), btn = $('.run-btn', el), svg = $('img', spr);
  let st, tok = 0, running = false, hover = false;
  const queue = [];
  const draw = () => {
    spr.style.left = (st.x + 240) / 480 * 100 + '%';
    spr.style.top = (135 - st.y) / 270 * 100 + '%';
    svg.style.transform = `scaleX(${st.dir})`;
    bub.textContent = st.say; bub.hidden = !st.say;
  };
  const reset = () => { st = { x: 0, y: -25, dir: 1, say: '' }; draw(); };
  const frame = t => new Promise((res, rej) => requestAnimationFrame(() => { if (t !== tok) return rej(new Error('stop')); draw(); res(); }));
  const wait = async (t, s) => { const end = performance.now() + s * 1000; while (performance.now() < end) await frame(t); };
  const glide = async (t, dx, dy, n) => { for (let i = 0; i < n; i++) { st.x += dx / n; st.y += dy / n; await frame(t); } };
  const scripts = {
    sayMove: async t => { st.x = -150; st.say = '안녕!'; await wait(t, 1.8); st.say = ''; for (let i = 0; i < 10; i++) { st.x += 20; await wait(t, 0.07); } await wait(t, 0.8); },
    bounce: async t => { for (;;) { st.x += 4 * st.dir; if (st.x > 195 || st.x < -195) st.dir *= -1; await frame(t); } },
    touch: async t => { for (;;) { st.say = hover ? '앗, 잡혔다!' : ''; await frame(t); } },
    voice: async t => {
      st.say = '명령을 말해 줘';
      for (;;) {
        if (queue.length) {
          const c = queue.shift();
          st.say = `"${c}" 인식!`; await wait(t, 0.5);
          if (c === '앞으로' && st.x < 180) await glide(t, 50, 0, 14);
          else if (c === '뒤로' && st.x > -180) await glide(t, -50, 0, 14);
          else if (c === '점프') { await glide(t, 0, 60, 10); await glide(t, 0, -60, 10); }
          st.say = '다음 명령은?';
        }
        await frame(t);
      }
    },
  };
  const idle = () => { running = false; btn.textContent = '▶ 시작하기'; btn.classList.remove('stop'); };
  const stop = () => { tok++; idle(); queue.length = 0; reset(); };
  const start = () => {
    const t = ++tok; running = true; reset();
    btn.textContent = '■ 정지하기'; btn.classList.add('stop');
    scripts[kind](t).then(() => { if (t === tok) { tok++; idle(); } }).catch(() => {});
  };
  btn.onclick = () => running ? stop() : start();
  spr.addEventListener('pointerenter', () => { hover = true; });
  spr.addEventListener('pointerleave', () => { hover = false; });
  spr.addEventListener('pointerdown', () => { hover = true; });
  const up = () => { if (matchMedia('(hover: none)').matches) hover = false; };
  window.addEventListener('pointerup', up);
  $$('.voice-btn', el).forEach(b => b.onclick = () => { if (!running) return toast('먼저 [▶ 시작하기]를 눌러요'); queue.push(b.dataset.cmd); });
  reset();
  cleanups.push(() => { tok++; window.removeEventListener('pointerup', up); });
}

/* ───── 체험: 순서 맞추기 ───── */
function mountOrder(el, lines) {
  let bank, picked;
  const shuffle = () => {
    do { bank = lines.map((_, i) => i).sort(() => Math.random() - 0.5); } while (bank.every((v, i) => v === i));
    picked = [];
  };
  const draw = () => {
    const full = picked.length === lines.length, ok = full && picked.every((v, i) => v === i);
    el.innerHTML = `
      <div><h5>블록 꾸러미 (눌러서 쌓기)</h5><div class="bank">${bank.filter(i => !picked.includes(i)).map(i => `<button class="pick" data-i="${i}">${blockHTML(parseLine(lines[i]))}</button>`).join('') || '<span class="tiny">모두 쌓았어요</span>'}</div></div>
      <div><h5>블록 조립소 (누르면 빠져요)</h5><div class="answer">${picked.map(i => `<button class="pick" data-out="${i}">${blockHTML(parseLine(lines[i]))}</button>`).join('') || '<span class="tiny">여기에 차례대로 쌓여요</span>'}</div></div>
      <div class="order-msg">${full ? (ok ? '<span class="ok-msg">🎉 정답! 위에서 아래로 차례대로 실행돼요.</span>' : '<span class="no-msg">순서가 조금 달라요. 블록을 눌러 빼고 다시 쌓아 보세요.</span>') : '<span class="tiny">블록을 순서대로 눌러 보세요.</span>'}
        <button class="btn small" data-reset>↺ 처음부터</button></div>`;
    if (ok) confetti();
  };
  el.onclick = e => {
    const a = e.target.closest('[data-i]'), o = e.target.closest('[data-out]');
    if (a) picked.push(+a.dataset.i);
    else if (o) picked = picked.filter(i => i !== +o.dataset.out);
    else if (e.target.closest('[data-reset]')) shuffle();
    else return;
    draw();
  };
  shuffle(); draw();
}

/* ───── 체험: AI 카드 분류 ───── */
function mountSort(el) {
  let i = 0, score = 0, answered = false;
  const draw = () => {
    if (i >= SORT.length) {
      el.innerHTML = `<div class="sort-card"><em>🏆</em><b>${SORT.length}개 중 ${score}개 맞혔어요!</b></div>
        <p class="sort-fb muted">인공지능은 <b>데이터로 배워서</b> 스스로 알아보고 판단해요. 정해진 대로만 움직이는 기계와는 달라요.</p>
        <button class="btn small" data-again>↺ 다시 하기</button>`;
      return;
    }
    const c = SORT[i];
    el.innerHTML = `<div class="tiny">${i + 1} / ${SORT.length}</div>
      <div class="sort-card"><em>${c.e}</em><b>${esc(c.n)}</b></div>
      <div class="row" style="justify-content:center"><button class="btn primary" data-a="1">🤖 AI가 숨어 있어요</button><button class="btn" data-a="0">🙅 AI는 없어요</button></div>
      <p class="sort-fb"></p>`;
    answered = false;
  };
  el.onclick = e => {
    const a = e.target.closest('[data-a]');
    if (a && !answered) {
      answered = true;
      const c = SORT[i], right = (a.dataset.a === '1') === c.ai;
      if (right) score++;
      $('.sort-fb', el).innerHTML = `<b class="${right ? 'ok-msg' : 'no-msg'}">${right ? '맞았어요!' : '아쉬워요!'}</b> ${esc(c.why)}<br><button class="btn small sun" data-next style="margin-top:8px">${i === SORT.length - 1 ? '결과 보기' : '다음 카드'} →</button>`;
    } else if (e.target.closest('[data-next]')) { i++; draw(); }
    else if (e.target.closest('[data-again]')) { i = 0; score = 0; draw(); }
  };
  draw();
}

/* ───── 체험: 글자 분류 학습 실험실 ───── */
function textlabHTML() {
  const cls = (n, name, data) => `<div class="cls"><label class="f">클래스 ${n} 이름</label><input type="text" class="cname" value="${name}" maxlength="10">
    <label class="f">데이터 (쉼표로 나눠 써요)</label><textarea class="cdata">${data}</textarea><span class="cnt"></span></div>`;
  return `<p class="muted" style="margin-bottom:12px">엔트리의 \'분류: 텍스트\' 모델과 비슷하게 움직이는 작은 실험실이에요. 여기에 쓴 글은 이 컴퓨터 밖으로 나가지 않아요.</p>
  <div class="lab" data-w="textlab">
    <div class="lab-classes">${cls(1, '칭찬', '최고야, 멋지다, 잘했어, 고마워, 대단해')}${cls(2, '속상한 말', '싫어, 짜증 나, 미워, 별로야, 화나')}</div>
    <div class="lab-train"><button class="btn primary train">🏋️ 학습하기</button><div class="meter"><i></i></div><span class="tiny msg">아직 학습하지 않았어요.</span></div>
    <div class="lab-test" hidden>
      <label class="f">분류해 볼 말</label>
      <div class="row"><input type="text" class="tin" placeholder="예: 정말 최고야" style="flex:1;min-width:180px"><button class="btn sun go">🔮 분류하기</button></div>
      <div class="bars" style="margin-top:12px"></div><p class="tiny verdict" style="margin-top:6px"></p>
    </div>
  </div>`;
}
function mountTextlab(el) {
  const parse = t => t.split(/[,，\n]/).map(s => s.trim()).filter(Boolean);
  const grams = s => { s = s.replace(/\s+/g, ''); const g = {}; for (let i = 0; i < s.length; i++) { g[s[i]] = (g[s[i]] || 0) + 1; if (i < s.length - 1) { const b = s.substr(i, 2); g[b] = (g[b] || 0) + 2; } } return g; };
  const cos = (a, b) => { let d = 0, na = 0, nb = 0; for (const k in a) { na += a[k] * a[k]; if (b[k]) d += a[k] * b[k]; } for (const k in b) nb += b[k] * b[k]; return na && nb ? d / Math.sqrt(na * nb) : 0; };
  const boxes = $$('.cls', el), msg = $('.msg', el), meter = $('.meter i', el), test = $('.lab-test', el);
  let model = null, busy = false;
  const count = () => boxes.forEach(b => { const n = parse($('.cdata', b).value).length; $('.cnt', b).textContent = `데이터 ${n}개${n < 5 ? ' · 5개 이상 필요해요' : ''}`; });
  boxes.forEach(b => b.addEventListener('input', () => { count(); if (model) msg.textContent = '데이터가 바뀌었어요. 다시 학습해야 모델에 반영돼요.'; }));
  $('.train', el).onclick = () => {
    if (busy) return;
    const cs = boxes.map((b, i) => ({ name: $('.cname', b).value.trim() || `클래스 ${i + 1}`, items: parse($('.cdata', b).value) }));
    if (cs.some(c => c.items.length < 5)) { msg.textContent = '클래스마다 데이터가 5개 이상 있어야 학습할 수 있어요. 엔트리도 똑같아요!'; return; }
    busy = true; msg.textContent = '학습하는 중…'; let p = 0;
    const iv = setInterval(() => {
      p += 8; meter.style.width = Math.min(p, 100) + '%';
      if (p >= 100) {
        clearInterval(iv); busy = false;
        model = cs.map(c => ({ name: c.name, vecs: c.items.map(grams) }));
        msg.textContent = `학습 완료! 데이터 ${cs.reduce((a, c) => a + c.items.length, 0)}개를 배웠어요.`;
        test.hidden = false; $('.bars', el).innerHTML = ''; $('.verdict', el).textContent = '';
      }
    }, 90);
  };
  const classify = () => {
    const q = $('.tin', el).value.trim();
    if (!q || !model) return;
    const g = grams(q), raw = model.map(c => Math.max(...c.vecs.map(v => cos(g, v))));
    const e = raw.map(s => (s + 0.05) ** 2), sum = e.reduce((a, b) => a + b, 0), conf = e.map(x => x / sum);
    const top = conf.indexOf(Math.max(...conf)), unsure = raw.every(s => s === 0);
    $('.bars', el).innerHTML = model.map((c, i) => `<div class="barrow ${i === top && !unsure ? 'top' : ''}"><span>${esc(c.name)}</span><div class="track"><i style="width:${Math.round(conf[i] * 100)}%"></i></div><b>${Math.round(conf[i] * 100)}%</b></div>`).join('');
    $('.verdict', el).innerHTML = unsure
      ? '🤷 배운 데이터와 겹치는 글자가 하나도 없어서 모르겠대요. 이런 말을 데이터에 넣고 다시 학습하면 배울 수 있어요.'
      : `🔮 "${esc(q)}" 은(는) <b>${esc(model[top].name)}</b>에 가장 가까워요. (신뢰도 ${Math.round(conf[top] * 100)}%) 이 모델은 뜻이 아니라 글자가 얼마나 겹치는지를 봐요.`;
  };
  $('.go', el).onclick = classify;
  $('.tin', el).addEventListener('keydown', e => { if (e.key === 'Enter') classify(); });
  count();
}

/* ───── 체험: 편향 실험실 ───── */
const FRUIT = {
  ra: { e: '🍎', n: '빨간 사과', cls: 0, hue: 0, shape: 0 },
  ga: { e: '🍏', n: '초록 사과', cls: 0, hue: 2, shape: 0 },
  yb: { e: '🍌', n: '노란 바나나', cls: 1, hue: 1, shape: 1 },
  gb: { e: '🍌', n: '초록 바나나', cls: 1, hue: 2, shape: 1, tint: true },
};
const FCLS = ['사과', '바나나'];
function biaslabHTML() {
  const chip = id => { const f = FRUIT[id]; return `<button class="data-chip" data-f="${id}"><i class="${f.tint ? 'green-tint' : ''}">${f.e}</i>${f.n} 사진 10장</button>`; };
  return `<p class="muted" style="margin-bottom:12px">사과와 바나나를 구별하는 모델을 가르쳐요. 클래스마다 어떤 사진을 넣을지 눌러서 고르고 학습시켜 보세요. 이 실험실의 AI는 사진에서 <b>색깔</b>을 가장 눈여겨보고, 그다음으로 <b>모양</b>을 봐요.</p>
  <div class="lab" data-w="biaslab">
    <div class="lab-classes">
      <div class="cls"><b style="font-family:var(--display);font-weight:400;font-size:1.1rem">클래스 1 · 사과</b><div class="chips">${chip('ra')}${chip('ga')}</div></div>
      <div class="cls"><b style="font-family:var(--display);font-weight:400;font-size:1.1rem">클래스 2 · 바나나</b><div class="chips">${chip('yb')}${chip('gb')}</div></div>
    </div>
    <div class="lab-train"><button class="btn primary train">🏋️ 학습하기</button><span class="tiny msg">보라색으로 켜진 사진만 학습해요.</span></div>
    <div class="lab-test" hidden><label class="f">학습한 모델에게 과일 네 가지를 보여 줬어요</label><div class="tests"></div><p class="verdict" style="margin-top:10px"></p></div>
  </div>`;
}
function mountBiaslab(el) {
  const on = new Set(['ra', 'yb']);
  const chips = $$('.data-chip', el), msg = $('.msg', el);
  const paint = () => chips.forEach(c => c.classList.toggle('on', on.has(c.dataset.f)));
  chips.forEach(c => c.onclick = () => { on.has(c.dataset.f) ? on.delete(c.dataset.f) : on.add(c.dataset.f); paint(); msg.textContent = '데이터를 바꿨어요. 다시 학습해야 반영돼요.'; });
  $('.train', el).onclick = () => {
    const train = [...on].map(id => FRUIT[id]);
    if (![0, 1].every(c => train.some(f => f.cls === c))) { msg.textContent = '클래스마다 사진을 한 가지 이상 골라야 학습할 수 있어요.'; return; }
    msg.textContent = `학습 완료! 사진 ${train.length * 10}장을 배웠어요.`;
    const wrong = [];
    $('.tests', el).innerHTML = Object.values(FRUIT).map(f => {
      const d = [0, 1].map(c => Math.min(...train.filter(t => t.cls === c).map(t => 1.2 * Math.abs(t.hue - f.hue) + Math.abs(t.shape - f.shape))));
      const e = d.map(x => Math.exp(-1.6 * x)), guess = e[0] >= e[1] ? 0 : 1, conf = Math.round(e[guess] / (e[0] + e[1]) * 100), ok = guess === f.cls;
      if (!ok) wrong.push(`${f.n}를 "${FCLS[guess]}"`);
      return `<div class="test ${ok ? 'good' : 'bad'}"><em class="${f.tint ? 'green-tint' : ''}">${f.e}</em><small>${f.n}</small><b>${ok ? '✅' : '❌'} "${FCLS[guess]}"</b><small>신뢰도 ${conf}%</small></div>`;
    }).join('');
    $('.verdict', el).innerHTML = wrong.length
      ? `<span class="no-msg">${wrong.join(', ')}라고 했어요!</span> 학습 데이터에 그 과일과 비슷한 사진이 있었나요? 데이터를 다시 골라 학습시켜 보세요.`
      : '<span class="ok-msg">🎉 네 가지를 모두 맞혔어요!</span> 색깔도 모양도 골고루 넣어 주니 한쪽으로 치우치지 않게 됐어요.';
    $('.lab-test', el).hidden = false;
    if (!wrong.length) confetti();
  };
  paint();
}

/* ───── 체험: 읽어주기 미리 듣기 ───── */
function ttsHTML() {
  return `<p class="muted" style="margin-bottom:12px">브라우저에 들어 있는 목소리로 \'읽어주기\'가 어떤 느낌인지 미리 들어 봐요. 엔트리의 목소리와는 달라요.</p>
  <div class="lab" data-w="tts">
    <div class="row"><input type="text" class="tin" value="안녕, 나는 통역 로봇이야" style="flex:1;min-width:200px">
      <select class="rate" style="width:auto"><option value="0.7">느린</option><option value="1" selected>보통</option><option value="1.4">빠른</option></select>
      <select class="pitch" style="width:auto"><option value="0.6">낮은</option><option value="1" selected>보통</option><option value="1.6">높은</option></select>
      <button class="btn sun go">🔊 들어 보기</button></div>
    <p class="tiny msg"></p></div>`;
}
function mountTts(el) {
  const ok = 'speechSynthesis' in window;
  if (!ok) $('.msg', el).textContent = '이 브라우저에서는 미리 듣기를 쓸 수 없어요. 엔트리에서 바로 들어 보세요.';
  $('.go', el).onclick = () => {
    if (!ok) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance($('.tin', el).value || '안녕');
    u.lang = 'ko-KR'; u.rate = +$('.rate', el).value; u.pitch = +$('.pitch', el).value;
    speechSynthesis.speak(u);
  };
  cleanups.push(() => { if (ok) speechSynthesis.cancel(); });
}

/* ───── 설계서 ───── */
function plannerHTML() {
  const v = k => esc(S.plan[k] || '');
  return `<div class="plan" data-w="planner">
    <div class="two"><div><label class="f">작품 이름</label><input type="text" data-p="title" value="${v('title')}" placeholder="예: 분리배출 도우미"></div>
      <div><label class="f">만든 사람 (모둠)</label><input type="text" data-p="who" value="${v('who')}" placeholder="이름 또는 모둠 이름"></div></div>
    <div><label class="f">누구의 어떤 불편을 도와주나요?</label><textarea data-p="problem" placeholder="예: 급식실에서 캔과 페트병을 어디에 버릴지 헷갈리는 친구들">${v('problem')}</textarea></div>
    <div><label class="f">쓸 인공지능 기능 (여러 개 골라도 돼요)</label><div class="chips">${AI_TOOLS.map(t => `<button class="data-chip ${(S.plan.tools || []).includes(t) ? 'on' : ''}" data-tool="${t}">${t}</button>`).join('')}</div></div>
    <div class="two"><div><label class="f">모델을 쓴다면: 클래스와 데이터 계획</label><textarea data-p="data" placeholder="예: 캔 / 페트병 / 종이, 클래스마다 사진 20장씩">${v('data')}</textarea></div>
      <div><label class="f">작품이 움직이는 순서 (입력 → 처리 → 출력)</label><textarea data-p="flow" placeholder="예: 카메라에 물건을 비춘다 → 모델이 분류한다 → 버릴 곳을 말해 준다">${v('flow')}</textarea></div></div>
    <div><label class="f">조심할 점 (개인정보, 치우친 데이터 등)</label><textarea data-p="care" placeholder="예: 사진에 친구 얼굴이 찍히지 않게 한다">${v('care')}</textarea></div>
    <div class="row no-print"><button class="btn primary" data-print>🖨️ 설계서 인쇄하기</button><span class="tiny">쓴 내용은 이 컴퓨터에 저절로 저장돼요.</span></div>
  </div>`;
}
function mountPlanner(el) {
  el.addEventListener('input', e => { const k = e.target.dataset.p; if (k) { S.plan[k] = e.target.value; save(); } });
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-tool]');
    if (t) {
      const set = new Set(S.plan.tools || []);
      set.has(t.dataset.tool) ? set.delete(t.dataset.tool) : set.add(t.dataset.tool);
      S.plan.tools = [...set]; t.classList.toggle('on'); save();
    } else if (e.target.closest('[data-print]')) window.print();
  });
}

/* ───── AI 블록 사전 ───── */
function viewDict() {
  crumb('AI 블록 사전', '블록 이름과 하는 일을 찾아봐요');
  let cur = '전체';
  const draw = () => {
    view.innerHTML = `
      <header class="m-head" style="--pc:var(--b-ai)"><div class="eyebrow">찾아보기</div><h1><em>🧩</em>AI 블록 사전</h1>
        <p class="muted">엔트리의 인공지능 블록을 묶음별로 모았어요. 블록 이름은 엔트리 작품 만들기 화면에 나오는 그대로 적었어요.</p></header>
      <div class="dict-tabs">${['전체', ...DICT.map(g => g.g)].map(g => `<button class="dict-tab ${g === cur ? 'on' : ''}" data-g="${g}">${g}</button>`).join('')}</div>
      ${DICT.filter(g => cur === '전체' || g.g === cur).map(g => `<section class="card"><h3><span class="sec-no">${g.e}</span>${esc(g.g)}</h3>
        <p class="tiny" style="margin-bottom:6px">${esc(g.note)}</p>
        ${g.items.map(it => `<div class="dict-row">${code(it[0])}<p>${esc(it[1])}</p></div>`).join('')}</section>`).join('')}`;
  };
  view.onclick = e => { const t = e.target.closest('[data-g]'); if (t) { cur = t.dataset.g; draw(); } };
  draw();
}

/* ───── 이름, 수료증, 선생님 메뉴 ───── */
function askName() {
  const m = modal(`<div class="modal-head"><h2>🙂 이름 쓰기</h2><button class="icon-btn" data-close>✕</button></div>
    <p class="muted">수료증에 들어갈 이름이에요. 이 컴퓨터에만 저장되고 다른 곳으로 보내지 않아요.</p>
    <input type="text" id="nameIn" maxlength="20" placeholder="예: 6학년 2반 홍길동" value="${esc(S.name)}">
    <button class="btn primary" id="nameOk">저장하기</button>`);
  const inp = $('#nameIn', m.el);
  inp.focus();
  const ok = () => { S.name = inp.value.trim(); save(); buildNav(currentId()); m.close(); };
  $('#nameOk', m.el).onclick = ok;
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
}
function showCert() {
  const d = new Date();
  const m = modal(`<div class="cert"><img src="img_bot.webp" alt="">
      <h2>수 료 증</h2><div class="who">${esc(S.name || '이름을 써 주세요')}</div>
      <p>위 학생은 <b>엔트리 AI 탐험대</b>의 미션 ${MISSIONS.length}개를 모두 마치고<br>인공지능을 바르게 이해하고 활용하는 탐험가가 되었기에 이 증서를 드립니다.</p>
      <p class="tiny">${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일</p></div>
    <div class="row no-print" style="justify-content:center"><button class="btn primary" id="certPrint">🖨️ 인쇄하기</button><button class="btn" id="certName">이름 고치기</button><button class="btn" data-close>닫기</button></div>`, true);
  $('#certPrint', m.el).onclick = () => { document.body.classList.add('print-cert'); window.print(); };
  $('#certName', m.el).onclick = askName;
}
function showTeacher() {
  const m = modal(`<div class="modal-head"><h2>🔑 선생님 메뉴</h2><button class="icon-btn" data-close>✕</button></div>
    <h4>차시 구성 예시 (8차시)</h4>
    <table class="plan-t"><tr><th>차시</th><th>미션</th><th>내용</th></tr>
      ${LESSON_PLAN.map(l => `<tr><td>${l.n}</td><td>${l.m.map(id => `${MISSIONS.indexOf(MAP[id]) + 1}. ${esc(MAP[id].title)}`).join('<br>')}</td><td>${esc(l.memo)}</td></tr>`).join('')}</table>
    <h4>수업 전 준비</h4>
    <ul class="muted" style="margin:0;padding-left:1.2em;font-size:.93rem">
      <li>크롬 또는 웨일 브라우저, 인터넷 연결 (모든 인공지능 블록에 필요)</li>
      <li>미션 7은 마이크, 미션 8·10은 웹캠이 필요합니다. 브라우저의 카메라·마이크 권한을 미리 허용해 두면 좋습니다.</li>
      <li>미션 10~12의 모델 학습은 엔트리 로그인이 필요합니다. 학급 계정을 미리 준비해 주세요.</li>
      <li>모델 학습 데이터는 엔트리 서버에 저장되므로 얼굴 사진 등 개인정보는 넣지 않도록 지도해 주세요.</li>
      <li>이 웹앱은 진행 기록과 설계서를 학생이 쓰는 브라우저에만 저장하며, 서버로 보내지 않습니다. 다른 기기에서는 기록이 이어지지 않습니다.</li>
    </ul>
    <h4>화면 설정</h4>
    <div class="row"><button class="btn small" id="bigBtn">${S.big ? '글자 보통으로' : '글자 크게 (TV·빔 화면용)'}</button>
      <button class="btn small" id="resetBtn">이 기기의 진행 기록 지우기</button></div>`, true);
  $('#bigBtn', m.el).onclick = () => { S.big = !S.big; save(); document.body.classList.toggle('big', S.big); m.close(); };
  let armed = false;
  $('#resetBtn', m.el).onclick = e => {
    if (!armed) { armed = true; e.target.textContent = '정말 지울까요? 한 번 더 누르면 지워져요'; return; }
    S = { name: '', steps: {}, quiz: {}, done: {}, plan: {}, big: S.big }; save(); m.close(); route(); toast('진행 기록을 지웠어요.');
  };
}

/* ───── 길 찾기 ───── */
const currentId = () => { const [a, b] = location.hash.replace(/^#\/?/, '').split('/'); return a === 'm' && MAP[b] ? b : a === 'dict' ? 'dict' : 'home'; };
function route() {
  cleanups.splice(0).forEach(f => f());
  view.onclick = null;
  const id = currentId();
  if (MAP[id]) viewMission(MAP[id]); else if (id === 'dict') viewDict(); else viewHome();
  buildNav(id);
  view.style.animation = 'none'; void view.offsetWidth; view.style.animation = '';
  $('#content').scrollTop = 0;
  closeSide();
}
window.addEventListener('hashchange', route);
$('#menuBtn').onclick = () => { $('#sidebar').classList.add('open'); $('#scrim').hidden = false; };
$('#scrim').onclick = closeSide;
$('#nameChip').onclick = askName;
$('#teacherBtn').onclick = showTeacher;
window.addEventListener('afterprint', () => document.body.classList.remove('print-cert'));
document.body.classList.toggle('big', S.big);
route();
})();
