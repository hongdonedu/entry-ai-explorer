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
S = Object.assign({ name: '', cls: '', num: '', steps: {}, quiz: {}, done: {}, caps: {}, sent: {}, vids: {}, plan: {}, big: false }, S);
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 저장을 못 해도 수업은 계속돼요 */ } };

const MAP = Object.fromEntries(MISSIONS.map(m => [m.id, m]));
const partOf = m => PARTS.find(p => p.id === m.part);
const view = $('#view');
const cleanups = [];
const BANNER = 'img_banner.webp';
const who = () => S.name ? `6-${S.cls} ${S.num}번 ${S.name}` : '내 정보 쓰기';
const whoFull = () => S.name ? `명진초등학교 6학년 ${S.cls}반 ${S.num}번 ${S.name}` : '이름을 써 주세요';

/* ───── 실습 화면 그림 보관함 (이 기기의 IndexedDB) ───── */
const DB = (() => {
  let p;
  const open = () => p || (p = new Promise((res, rej) => {
    const r = indexedDB.open('entry-ai-explorer', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('caps');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const tx = (mode, fn) => open().then(db => new Promise((res, rej) => {
    const t = db.transaction('caps', mode), q = fn(t.objectStore('caps'));
    t.oncomplete = () => res(q && q.result);
    t.onerror = () => rej(t.error);
  }));
  return { get: k => tx('readonly', s => s.get(k)), set: (k, v) => tx('readwrite', s => s.put(v, k)), del: k => tx('readwrite', s => s.delete(k)), clear: () => tx('readwrite', s => s.clear()) };
})();

/* ───── 선생님 서버 (구글 시트·드라이브) ───── */
const API = window.EAE_API || '', SHEET_URL = window.EAE_SHEET || '';
async function api(body) {
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  return r.json();
}
const pendingSend = mid => !!(API && S.caps[mid] && !(S.sent[mid] >= S.caps[mid]));
function thumbOf(dataUrl) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => { const c = document.createElement('canvas'); c.width = 240; c.height = Math.round(im.naturalHeight * 240 / im.naturalWidth); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.6)); };
    im.onerror = rej; im.src = dataUrl;
  });
}
async function sendCap(mid) {
  if (!API || !S.cls || !S.num || !S.name) return false;
  let rec = null;
  try { rec = await DB.get(mid); } catch (e) { /* 넘어가요 */ }
  if (!rec || !rec.img) return false;
  const r = await api({ a: 'up', cls: S.cls, num: S.num, name: S.name, mid, img: rec.img, thumb: rec.thumb || await thumbOf(rec.img) });
  if (!r.ok) throw new Error(r.error || '보내기 실패');
  S.sent[mid] = Date.now(); save();
  return true;
}
function posterOf(file) {
  return new Promise(res => {
    const url = URL.createObjectURL(file), v = document.createElement('video');
    const fallback = () => { const c = document.createElement('canvas'); c.width = 240; c.height = 135; const g = c.getContext('2d'); g.fillStyle = '#261e6c'; g.fillRect(0, 0, 240, 135); g.font = '54px sans-serif'; g.textAlign = 'center'; g.fillText('🎬', 120, 88); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.7)); };
    const t = setTimeout(fallback, 6000);
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.onloadeddata = () => { try { v.currentTime = Math.min(1, (v.duration || 2) / 2); } catch (e) { clearTimeout(t); fallback(); } };
    v.onseeked = () => { clearTimeout(t); const c = document.createElement('canvas'); c.width = 240; c.height = Math.round((v.videoHeight || 135) * 240 / (v.videoWidth || 240)); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.6)); };
    v.onerror = () => { clearTimeout(t); fallback(); };
    v.src = url;
  });
}
const readAsDataURL = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
/* 반 갤러리 칸: 같은 번호의 그림과 영상을 한 칸에 묶어요 */
function galleryGrid(items, opt) {
  const by = {};
  items.forEach(it => { const b = by[it.num] = by[it.num] || { name: it.name }; if (/-v$/.test(it.key)) b.vid = it; else b.img = it; });
  return `<div class="tvgrid">${Array.from({ length: 30 }, (_, i) => {
    const b = by[i + 1], me = opt.me && String(i + 1) === String(opt.me);
    if (!b) return `<div class="tvcell ${me ? 'me' : ''}"><em>${i + 1}</em><span>${me ? '나 · 아직' : '아직'}</span></div>`;
    const label = `${i + 1}번 ${esc(b.name)}${me ? ' (나)' : ''}`, main = b.img || b.vid;
    return `<div class="tvcell has ${me ? 'me' : ''}"><button class="tvthumb" data-key="${esc(main.key)}" data-label="${label}"><img src="${esc(main.thumb)}" alt="">${b.img ? '' : '<i class="play">▶</i>'}</button>
      <span>${label}</span>${b.img && b.vid ? `<button class="btn small vbtn" data-key="${esc(b.vid.key)}" data-label="${label}">🎬 영상 보기</button>` : ''}</div>`;
  }).join('')}</div>`;
}
async function showBig(box, r, label, key) {
  if (r.video || /-v$/.test(key || '')) {
    const src = r.video || String(r.img).replace(/^data:[^;]+;/, 'data:video/mp4;');
    const blob = await (await fetch(src)).blob();
    box.innerHTML = `<figure class="tvbig"><video controls autoplay src="${URL.createObjectURL(blob)}"></video><figcaption>🎬 ${label} <button class="btn small" data-tvclose>닫기</button></figcaption></figure>`;
  } else box.innerHTML = `<figure class="tvbig"><img src="${esc(r.img)}" alt=""><figcaption>${label} <button class="btn small" data-tvclose>닫기</button></figcaption></figure>`;
  box.scrollIntoView({ block: 'nearest' });
}
async function flushSends() { for (const m of MISSIONS) if (pendingSend(m.id)) { try { await sendCap(m.id); } catch (e) { /* 다음에 다시 보내요 */ } } }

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
function modal(html, wide, locked) {
  const host = $('#modalHost');
  host.innerHTML = `<div class="modal"><div class="modal-card${wide ? ' wide' : ''}">${html}</div></div>`;
  const m = $('.modal', host);
  const close = () => { host.innerHTML = ''; document.body.classList.remove('print-cert'); };
  m.addEventListener('click', e => { if ((e.target === m && !locked) || e.target.closest('[data-close]')) close(); });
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
      h += `<a href="#/m/${m.id}" class="${cur === m.id ? 'on' : ''} ${S.done[m.id] ? 'done' : ''}"><span class="nno">${n}</span><span class="nico"><img src="${m.ic}" alt="">${S.done[m.id] ? '<b>✓</b>' : ''}</span><span>${esc(m.title)}</span></a>`;
    });
  });
  $('#nav').innerHTML = h;
  $$('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === cur));
  const d = doneCount();
  $('#progBar').style.width = d / MISSIONS.length * 100 + '%';
  $('#progText').textContent = `${d}/${MISSIONS.length}`;
  $('#nameLabel').textContent = who();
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
  <section class="hero" ${BANNER ? `style="--hero-img:url(${BANNER})"` : ''}>
    <div>
      <span class="eyebrow">명진초등학교 6학년 실과 · 프로그래밍과 인공지능</span>
      <h1>엔트리 AI 탐험대</h1>
      <p>블록 코딩 기초부터 인공지능 모델 학습까지! 미션 ${MISSIONS.length}개를 차례대로 따라 하면 나만의 AI 작품을 만들 수 있어요.</p>
      <div class="row">
        ${all ? '<button class="btn sun big" id="certBtn">🏅 수료증 보기</button>'
              : `<a class="btn sun big" href="#/m/${next.id}">${d ? '이어서 하기' : '탐험 시작하기'} · 미션 ${MISSIONS.indexOf(next) + 1}</a>`}
        <a class="btn" href="#/dict">🧩 AI 블록 사전</a>
        ${API ? '<a class="btn" href="#/gallery">👀 우리 반 갤러리</a>' : ''}
      </div>
      ${S.name ? `<p class="who">🙂 ${esc(whoFull())} 대원</p>` : ''}
    </div>
    ${BANNER ? '' : '<img class="hero-bot" src="img_hero.webp" alt="코딩 블록을 쌓는 아이봇">'}
  </section>
  <section class="howto">
    <div><img src="ic_b7.webp" alt=""><p><b>읽어요</b><span>아이봇의 설명과 오늘의 목표를 읽어요.</span></p></div>
    <div><img src="ic_a5.webp" alt=""><p><b>따라 해요</b><span>엔트리를 열고 블록 그림과 똑같이 조립해요.</span></p></div>
    <div><img src="ic_b6.webp" alt=""><p><b>도전해요</b><span>별 하나부터 셋까지, 스스로 바꿔 봐요.</span></p></div>
    <div><img src="ic_b1.webp" alt=""><p><b>올려요</b><span>퀴즈를 풀고 실습 화면을 올리면 도장!</span></p></div>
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
          <img class="ico" src="${m.ic}" alt=""><span class="no">미션 ${n}</span><b>${esc(m.title)}</b><small>${esc(m.sub)}</small><span class="time">⏱ ${m.time}</span></a>`;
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
  return { steps, quiz, cap: (S.caps[m.id] || S.vids[m.id]) ? 0 : 1 };
}
function finishHTML(m) {
  const idx = MISSIONS.indexOf(m), nx = MISSIONS[idx + 1];
  if (S.done[m.id]) {
    return `<img src="img_pose4.webp" alt=""><h3 style="justify-content:center">🎉 미션 ${idx + 1} 완료!</h3><p class="left">완료 도장을 받았어요. 정말 잘했어요!</p>
      <div class="row" style="justify-content:center">${nx ? `<a class="btn primary big" href="#/m/${nx.id}">다음 미션 · ${esc(nx.title)} →</a>` : '<button class="btn sun big" data-cert>🏅 수료증 보기</button>'}<a class="btn" href="#/">탐험 지도</a></div>`;
  }
  const l = leftOf(m), rest = [];
  if (l.steps) rest.push(`따라 하기 ${l.steps}개`);
  if (l.quiz) rest.push(`퀴즈 ${l.quiz}개`);
  if (l.cap) rest.push('실습 화면(또는 영상) 올리기');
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
    case 'challenge': return card(`<img class="card-pose" src="img_pose2.webp" alt=""><p class="muted" style="margin-bottom:10px">할 수 있는 만큼 골라서 도전해요. 별이 많을수록 어려워요.</p><div class="levels">${b.items.map(c => `<div class="level"><span class="stars">${'★'.repeat(c.lv)}${'☆'.repeat(3 - c.lv)}</span><p>${fmt(c.p)}</p></div>`).join('')}</div>`);
    case 'quiz': return card('<img class="card-pose" src="img_pose3.webp" alt="">' + b.items.map((q, qi) => {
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
    <header class="m-head" style="--pc:${p.color}"><div>
      <div class="eyebrow">${p.no}부 · ${esc(p.name)} &nbsp;|&nbsp; 미션 ${idx + 1} &nbsp;|&nbsp; ⏱ ${m.time}</div>
      <h1>${esc(m.title)}</h1>
      <p class="muted">${esc(m.sub)}</p>
      <ul class="goals">${m.goals.map(g => `<li>${esc(g)}</li>`).join('')}</ul>
    </div><img class="m-ico" src="${m.ic}" alt=""></header>
    <div class="talk"><img src="img_pose1.webp" alt="아이봇"><div class="bubble">${fmt(m.talk)}</div></div>
    ${m.body.map((b, si) => sectionHTML(m, b, si, no)).join('')}
    ${capHTML(m)}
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
  mountCap(m, refresh);
}

/* ───── 실습 화면 올리기 (Ctrl + V) ───── */
function capHTML(m) {
  return `<section class="card" id="capCard"><h3><span class="sec-no">📸</span>실습 화면 올리기</h3>
    <p class="muted">방금 만든 화면을 캡처한 다음, 이 화면에서 <span class="ui">Ctrl</span> + <span class="ui">V</span> 를 눌러 붙여 넣으세요. 올려야 완료 도장을 받을 수 있고, 올린 화면은 선생님과 우리 반 친구들이 볼 수 있어요.</p>
    <p class="tiny" style="margin:4px 0 10px">캡처하는 법: 윈도우는 Win + Shift + S, 크롬북은 Ctrl + Shift + 창 전환 키로 영역을 고르면 저절로 복사돼요.</p>
    <div class="drop" id="capDrop" tabindex="0"></div>
    <div class="row" style="margin-top:10px"><label class="btn small">📁 파일로 올리기<input type="file" id="capFile" accept="image/*" hidden></label><button class="btn small" id="capDel" hidden>🗑️ 지우고 다시 올리기</button><button class="btn small sun" id="capRetry" hidden>📨 선생님께 다시 보내기</button>${API ? '<label class="btn small vid-up">🎬 영상 올리기<input type="file" id="vidFile" accept="video/*" hidden></label>' : ''}${API ? `<a class="btn small" href="#/gallery/${m.id}">👀 친구들 화면 보기</a>` : ''}<span class="tiny" id="capMsg"></span></div>${API ? '<p class="tiny" id="vidMsg" style="margin-top:8px">🎬 작품이 움직이는 모습은 화면 녹화(크롬북: Ctrl + Shift + 창 전환 키 → 녹화)로 찍어 [영상 올리기]로 보낼 수 있어요. 20MB까지 올라가요.</p>' : ''}</section>`;
}
function mountCap(m, refresh) {
  const drop = $('#capDrop'), del = $('#capDel'), msg = $('#capMsg'), retry = $('#capRetry');
  let sending = false;
  const draw = async () => {
    let rec = null;
    try { rec = await DB.get(m.id); } catch (e) { /* 저장소를 못 쓰는 브라우저 */ }
    if (rec && rec.img) {
      drop.className = 'drop has'; drop.innerHTML = `<img src="${rec.img}" alt="내가 올린 실습 화면">`;
      del.hidden = false; retry.hidden = sending || !pendingSend(m.id);
      msg.textContent = sending ? '선생님께 보내는 중…' : pendingSend(m.id) ? '이 기기에는 저장했지만 선생님께는 아직 못 보냈어요. 인터넷을 확인하고 다시 보내 주세요.' : (API ? '선생님께 보냈어요 ✓ ' : '올리기 완료! ') + '다른 화면으로 바꾸려면 다시 Ctrl + V 를 눌러요.';
    } else {
      drop.className = 'drop'; drop.innerHTML = '<em>📋</em><b>여기에서 Ctrl + V</b><span>캡처한 그림을 붙여 넣으면 올라가요</span>';
      del.hidden = true; retry.hidden = true; msg.textContent = '';
    }
  };
  const push = async () => {
    if (!API || sending) return;
    sending = true; await draw();
    try { await sendCap(m.id); } catch (e) { /* 아래에서 다시 보내기 단추를 보여 줘요 */ }
    sending = false; if ($('#capDrop') === drop) await draw();
  };
  retry.onclick = push;
  const take = file => {
    if (!file || !/^image\//.test(file.type)) { toast('그림을 찾지 못했어요. 화면을 캡처한 다음 다시 붙여 넣어요.'); return; }
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = async () => {
      const w = Math.min(1280, img.naturalWidth), h = Math.round(img.naturalHeight * w / img.naturalWidth), c = document.createElement('canvas');
      c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      const t = document.createElement('canvas'); t.width = 240; t.height = Math.round(h * 240 / w); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
      try { await DB.set(m.id, { img: c.toDataURL('image/jpeg', 0.82), thumb: t.toDataURL('image/jpeg', 0.6), at: Date.now() }); }
      catch (e) { toast('이 브라우저에는 그림을 저장할 수 없어요. 선생님께 알려 주세요.'); return; }
      S.caps[m.id] = Date.now(); save(); await draw(); refresh(); toast('실습 화면을 올렸어요! 📸'); push();
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('그림을 읽지 못했어요.'); };
    img.src = url;
  };
  const onPaste = e => {
    if ($('.modal')) return;
    const items = [...((e.clipboardData && e.clipboardData.items) || [])], it = items.find(i => i.type.startsWith('image/'));
    const typing = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
    if (!it) { if (!typing) toast('복사된 그림이 없어요. 먼저 화면을 캡처해요.'); return; }
    e.preventDefault(); take(it.getAsFile());
  };
  document.addEventListener('paste', onPaste);
  cleanups.push(() => document.removeEventListener('paste', onPaste));
  $('#capFile').onchange = e => { take(e.target.files[0]); e.target.value = ''; };
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); take(e.dataTransfer.files[0]); };
  const vf = $('#vidFile'), vmsg = $('#vidMsg');
  const vdraw = () => { if (vmsg && S.vids[m.id]) vmsg.innerHTML = '🎬 영상을 선생님께 보냈어요 ✓ 다시 올리면 새 영상으로 바뀌어요.'; };
  if (vf) vf.onchange = async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (!/^video\//.test(f.type)) { toast('영상 파일만 올릴 수 있어요.'); return; }
    if (f.size > 20 * 1024 * 1024) { toast('영상이 너무 커요. 20MB 이하로 짧게 녹화해 주세요.'); return; }
    if (!S.cls || !S.num || !S.name) { askLogin(true); return; }
    vmsg.textContent = '🎬 영상을 선생님께 보내는 중… 창을 닫지 말고 잠깐 기다려 주세요.';
    try {
      const [vid, thumb] = await Promise.all([readAsDataURL(f), posterOf(f)]);
      const r = await api({ a: 'up', cls: S.cls, num: S.num, name: S.name, mid: m.id, vid, thumb });
      if (!r.ok) throw new Error(r.error);
      S.vids[m.id] = Date.now(); save(); vdraw(); refresh(); toast('영상을 올렸어요! 🎬');
    } catch (err) { vmsg.textContent = '영상을 보내지 못했어요. 인터넷을 확인하고 다시 올려 주세요. (' + ((err && err.message) || err) + ')'; }
  };
  vdraw();
  del.onclick = async () => { try { await DB.del(m.id); } catch (e) { /* 넘어가요 */ } delete S.caps[m.id]; delete S.sent[m.id]; save(); await draw(); refresh(); };
  draw();
}

/* ───── 체험: 엔트리 화면 구경 ───── */
function tourHTML() {
  const cats = [['start', '시작'], ['flow', '흐름'], ['move', '움직임'], ['looks', '생김새'], ['sound', '소리'], ['judge', '판단'], ['calc', '계산'], ['var', '자료'], ['ai', '인공지능']];
  return `<p class="muted" style="margin-bottom:12px">엔트리 \'작품 만들기\' 화면을 간단히 그린 그림이에요. 번호 다섯 개를 모두 눌러 보세요.</p>
  <div class="tour" data-w="tour">
    <div class="mock"><div class="mock-top"><span>entry</span><span>작품 만들기</span></div>
      <div class="mock-grid">
        <div class="hot h-stage" role="button" tabindex="0" data-k="stage"><span class="pin">1</span><img src="img_bot.webp" alt=""></div>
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
      <header class="m-head" style="--pc:var(--p3)"><div><div class="eyebrow">찾아보기</div><h1>AI 블록 사전</h1>
        <p class="muted">엔트리의 인공지능 블록과 데이터분석 블록을 묶음별로 모았어요. 블록 이름은 엔트리 작품 만들기 화면에 나오는 그대로 적었어요.</p></div><img class="m-ico" src="ic_b7.webp" alt=""></header>
      <div class="dict-tabs">${['전체', ...DICT.map(g => g.g)].map(g => `<button class="dict-tab ${g === cur ? 'on' : ''}" data-g="${g}">${g}</button>`).join('')}</div>
      ${DICT.filter(g => cur === '전체' || g.g === cur).map(g => `<section class="card"><h3><span class="sec-no">${g.e}</span>${esc(g.g)}</h3>
        <p class="tiny" style="margin-bottom:6px">${esc(g.note)}</p>
        ${g.items.map(it => `<div class="dict-row">${code(it[0])}<p>${esc(it[1])}</p></div>`).join('')}</section>`).join('')}`;
  };
  view.onclick = e => { const t = e.target.closest('[data-g]'); if (t) { cur = t.dataset.g; draw(); } };
  draw();
}

/* ───── 우리 반 갤러리 (같은 반 친구들이 올린 실습 화면) ───── */
function viewGallery(mid0) {
  crumb('우리 반 갤러리', '친구들이 올린 실습 화면');
  let mid = MAP[mid0] ? mid0 : (MISSIONS.slice().reverse().find(m => S.caps[m.id]) || MISSIONS[0]).id;
  view.innerHTML = `
    <header class="m-head" style="--pc:var(--p2)"><div><div class="eyebrow">함께 보기</div><h1>우리 반 갤러리</h1>
      <p class="muted">${S.cls ? `6학년 ${esc(S.cls)}반` : '우리 반'} 친구들이 올린 실습 화면이에요. 친구 작품에서 배울 점을 찾아보고, 좋은 점을 말해 줘요.</p></div><img class="m-ico" src="ic_b1.webp" alt=""></header>
    <section class="card">
      <div class="row"><select id="glMid" style="width:auto;max-width:100%">${MISSIONS.map((ms, i) => `<option value="${ms.id}" ${ms.id === mid ? 'selected' : ''}>미션 ${i + 1}. ${esc(ms.title)}</option>`).join('')}</select>
        <button class="btn small primary" id="glGo">🔄 새로 고침</button></div>
      <div id="glOut" class="tv" style="margin-top:12px"></div>
    </section>`;
  const out = $('#glOut');
  const load = async () => {
    if (!API) { out.innerHTML = '<p class="tiny">선생님 서버가 연결되지 않아 갤러리를 볼 수 없어요.</p>'; return; }
    if (!S.cls || !S.num) { out.innerHTML = '<p class="tiny">먼저 내 반과 번호를 등록해 주세요.</p>'; return; }
    out.innerHTML = '<p class="tiny">불러오는 중…</p>';
    try {
      const r = await api({ a: 'class', cls: S.cls, num: S.num, mid });
      if (!r.ok) throw new Error(r.error);
      if (!$('#glOut') || out !== $('#glOut')) return;
      const cnt = new Set(r.items.map(it => it.num)).size;
      out.innerHTML = `<p class="tiny">미션 ${MISSIONS.indexOf(MAP[mid]) + 1}. ${esc(MAP[mid].title)} · 올린 친구 ${cnt}명 (그림을 누르면 크게, ▶는 영상이에요)</p><div id="glBig"></div>${galleryGrid(r.items, { me: S.num })}`;
    } catch (e) { out.innerHTML = `<p class="err">불러오지 못했어요. 인터넷을 확인하고 [새로 고침]을 눌러 주세요.</p>`; }
  };
  $('#glMid').onchange = e => { mid = e.target.value; load(); };
  $('#glGo').onclick = load;
  out.onclick = async e => {
    const big = $('#glBig');
    if (e.target.closest('[data-tvclose]')) { big.innerHTML = ''; return; }
    const b = e.target.closest('[data-key]');
    if (!b || !big) return;
    big.innerHTML = '<p class="tiny">불러오는 중…</p>';
    try {
      const r = await api({ a: 'peek', cls: S.cls, num: S.num, key: b.dataset.key });
      if (!r.ok) throw new Error(r.error);
      await showBig(big, r, b.dataset.label, b.dataset.key);
    } catch (err) { big.innerHTML = '<p class="err">불러오지 못했어요.</p>'; }
  };
  load();
}

/* ───── 이름, 수료증, 선생님 메뉴 ───── */
function askLogin(first) {
  const opt = (n, cur, suf) => Array.from({ length: n }, (_, i) => `<option value="${i + 1}" ${String(cur) === String(i + 1) ? 'selected' : ''}>${i + 1}${suf}</option>`).join('');
  const m = modal(`<div class="login" style="display:grid;gap:12px">
    <img src="img_bot.webp" alt="">
    <h2>탐험대원 등록</h2>
    <div class="fixed"><span>명진초등학교</span><span>6학년</span></div>
    <div class="grid">
      <div><label class="f">반</label><select id="lgCls"><option value="">반 고르기</option>${opt(5, S.cls, '반')}</select></div>
      <div><label class="f">번호</label><select id="lgNum"><option value="">번호 고르기</option>${opt(30, S.num, '번')}</select></div>
      <div class="full"><label class="f">이름</label><input type="text" id="lgName" maxlength="10" placeholder="내 이름을 써요" value="${esc(S.name)}" autocomplete="off"></div>
    </div>
    <p class="err" id="lgErr"></p>
    <button class="btn sun big" id="lgOk">${first ? '탐험 시작! 🚀' : '저장하기'}</button>
    <p class="tiny">진행 기록은 지금 쓰는 이 기기에 저장되고, 올린 실습 화면은 선생님과 우리 반 친구들이 볼 수 있어요.</p>
    ${first ? '' : '<button class="btn small" data-close>닫기</button>'}</div>`, false, first);
  const ok = () => {
    const c = $('#lgCls', m.el).value, n = $('#lgNum', m.el).value, nm = $('#lgName', m.el).value.trim();
    if (!c || !n || !nm) { $('#lgErr', m.el).textContent = '반, 번호, 이름을 모두 채워 주세요.'; return; }
    S.cls = c; S.num = n; S.name = nm; save(); m.close(); route(); toast(`${nm} 대원, 환영해요!`);
  };
  $('#lgOk', m.el).onclick = ok;
  $('#lgName', m.el).addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
}
function showCert() {
  const d = new Date();
  const m = modal(`<div class="cert"><img src="img_pose4.webp" alt="">
      <h2>수 료 증</h2><div class="who">${esc(whoFull())}</div>
      <p>위 학생은 <b>엔트리 AI 탐험대</b>의 미션 ${MISSIONS.length}개를 모두 마치고<br>인공지능을 바르게 이해하고 활용하는 탐험가가 되었기에 이 증서를 드립니다.</p>
      <p class="tiny">${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일</p></div>
    <div class="row no-print" style="justify-content:center"><button class="btn primary" id="certPrint">🖨️ 인쇄하기</button><button class="btn" id="certName">내 정보 고치기</button><button class="btn" data-close>닫기</button></div>`, true);
  $('#certPrint', m.el).onclick = () => { document.body.classList.add('print-cert'); window.print(); };
  $('#certName', m.el).onclick = () => askLogin(false);
}
const PW = 'zodni2';
const hsh = s => { let h = 2166136261; for (const ch of 'eae:' + s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
let teacherOK = false, teacherPin = '';
function showTeacher() {
  if (teacherOK) return teacherPanel();
  const m = modal(`<div class="modal-head"><h2>🔑 선생님 메뉴</h2><button class="icon-btn" data-close>✕</button></div>
    <p class="muted">선생님 암호를 입력해 주세요.</p>
    <input type="password" id="pwIn" inputmode="numeric" autocomplete="off" placeholder="암호">
    <p class="err" id="pwErr"></p>
    <button class="btn primary" id="pwOk">들어가기</button>`);
  const inp = $('#pwIn', m.el);
  inp.focus();
  const ok = () => {
    if (hsh(inp.value.trim()) === PW) { teacherOK = true; teacherPin = inp.value.trim(); m.close(); teacherPanel(); }
    else { $('#pwErr', m.el).textContent = '암호가 맞지 않아요.'; inp.select(); }
  };
  $('#pwOk', m.el).onclick = ok;
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
}
function teacherPanel() {
  const m = modal(`<div class="modal-head"><h2>🔑 선생님 메뉴</h2><button class="icon-btn" data-close>✕</button></div>
    <h4>반 전체 실습 화면</h4>
    ${API ? `<div class="row"><select id="tvCls" style="width:auto">${[1, 2, 3, 4, 5].map(c => `<option value="${c}" ${String(S.cls) === String(c) ? 'selected' : ''}>6학년 ${c}반</option>`).join('')}</select>
      <select id="tvMid" style="width:auto;max-width:260px">${MISSIONS.map((ms, i) => `<option value="${ms.id}">${i + 1}. ${esc(ms.title)}</option>`).join('')}</select>
      <button class="btn small primary" id="tvGo">🖼️ 테마별 보기</button><button class="btn small" id="tvBoard">📋 현황판</button>
      ${SHEET_URL ? `<a class="btn small" href="${SHEET_URL}" target="_blank" rel="noopener">구글 시트 열기 ↗</a>` : ''}</div>
    <div id="tvOut" class="tv"><p class="tiny">반과 미션을 고르고 [테마별 보기]를 누르면 30명의 실습 화면이 한눈에 보여요. [현황판]은 누가 어느 미션까지 올렸는지 보여 줘요.</p></div>`
      : '<p class="tiny">서버가 연결되지 않아 이 기기의 기록만 볼 수 있어요.</p>'}
    <h4>차시 구성 예시 (9차시)</h4>
    <table class="plan-t"><tr><th>차시</th><th>미션</th><th>내용</th></tr>
      ${LESSON_PLAN.map(l => `<tr><td>${l.n}</td><td>${l.m.map(id => `${MISSIONS.indexOf(MAP[id]) + 1}. ${esc(MAP[id].title)}`).join('<br>')}</td><td>${esc(l.memo)}</td></tr>`).join('')}</table>
    <h4>수업 전 준비</h4>
    <ul class="muted" style="margin:0;padding-left:1.2em;font-size:.93rem">
      <li>크롬 또는 웨일 브라우저, 인터넷 연결 (모든 인공지능 블록에 필요)</li>
      <li>미션 7은 마이크, 미션 8·10은 웹캠이 필요합니다. 브라우저의 카메라·마이크 권한을 미리 허용해 두면 좋습니다.</li>
      <li>미션 10~12의 모델 학습은 엔트리 로그인이 필요합니다. 학급 계정을 미리 준비해 주세요.</li>
      <li>모델 학습 데이터는 엔트리 서버에 저장되므로 얼굴 사진 등 개인정보는 넣지 않도록 지도해 주세요.</li>
      <li>미션 13(데이터분석)의 예측 모델도 엔트리 로그인이 필요합니다.</li>
      <li>학생이 올린 실습 화면은 반·번호·이름과 함께 선생님 구글 드라이브(미션별 폴더)와 구글 시트에 저장됩니다. 퀴즈·따라 하기 진행 기록은 학생 기기에만 저장되어 다른 기기에서는 이어지지 않습니다.</li>
      <li>학생은 [우리 반 갤러리]에서 자기 반 친구들이 올린 화면을 미션별로 볼 수 있습니다. 다른 반 화면은 보이지 않습니다.</li>
    </ul>
    <h4>이 기기에 올린 실습 화면 · ${esc(who())}</h4>
    <div class="gal" id="gal"><p class="tiny">불러오는 중…</p></div>
    <h4>화면 설정</h4>
    <div class="row"><button class="btn small" id="bigBtn">${S.big ? '글자 보통으로' : '글자 크게 (TV·빔 화면용)'}</button>
      <button class="btn small" id="resetBtn">이 기기의 진행 기록 지우기</button></div>`, true);
  const tvOut = $('#tvOut', m.el);
  if (tvOut) {
    const fail = e => { tvOut.innerHTML = `<p class="err">불러오지 못했어요: ${esc((e && e.message) || e)}</p>`; };
    $('#tvGo', m.el).onclick = async () => {
      const cls = $('#tvCls', m.el).value, mid = $('#tvMid', m.el).value;
      tvOut.innerHTML = '<p class="tiny">불러오는 중…</p>';
      try {
        const r = await api({ a: 'list', pin: teacherPin, cls, mid });
        if (!r.ok) throw new Error(r.error);
        const cnt = new Set(r.items.map(it => it.num)).size;
        tvOut.innerHTML = `<p class="tiny">6학년 ${cls}반 · ${MISSIONS.indexOf(MAP[mid]) + 1}. ${esc(MAP[mid].title)} · 올린 학생 ${cnt}명 (그림을 누르면 크게, ▶는 영상이에요)</p><div id="tvBig"></div>${galleryGrid(r.items, {})}`;
      } catch (e) { fail(e); }
    };
    $('#tvBoard', m.el).onclick = async () => {
      const cls = $('#tvCls', m.el).value;
      tvOut.innerHTML = '<p class="tiny">불러오는 중…</p>';
      try {
        const r = await api({ a: 'list', pin: teacherPin, cls });
        if (!r.ok) throw new Error(r.error);
        const has = {}, names = {};
        r.items.forEach(it => { has[it.num + '|' + it.mid] = 1; names[it.num] = it.name; });
        tvOut.innerHTML = `<p class="tiny">6학년 ${cls}반 현황판 · ● 는 실습 화면이나 영상을 올린 미션이에요.</p><div style="overflow:auto"><table class="board"><tr><th>번호</th><th>이름</th>${MISSIONS.map((_, i) => `<th title="${esc(MISSIONS[i].title)}">${i + 1}</th>`).join('')}<th>합계</th></tr>
          ${Array.from({ length: 30 }, (_, i) => { const n = i + 1, cnt = MISSIONS.filter(ms => has[n + '|' + ms.id]).length; return `<tr class="${names[n] ? '' : 'none'}"><td>${n}</td><td>${esc(names[n] || '')}</td>${MISSIONS.map(ms => `<td>${has[n + '|' + ms.id] ? '<i>●</i>' : ''}</td>`).join('')}<td>${cnt || ''}</td></tr>`; }).join('')}</table></div>`;
      } catch (e) { fail(e); }
    };
    tvOut.onclick = async e => {
      const big = $('#tvBig', m.el);
      if (e.target.closest('[data-tvclose]')) { big.innerHTML = ''; return; }
      const b = e.target.closest('[data-key]');
      if (!b || !big) return;
      big.innerHTML = '<p class="tiny">불러오는 중…</p>';
      try {
        const r = await api({ a: 'full', pin: teacherPin, key: b.dataset.key });
        if (!r.ok) throw new Error(r.error);
        await showBig(big, r, b.dataset.label, b.dataset.key);
      } catch (err) { big.innerHTML = `<p class="err">${esc(err.message)}</p>`; }
    };
  }
  (async () => {
    let g = '';
    for (const ms of MISSIONS) {
      let r = null;
      try { r = await DB.get(ms.id); } catch (e) { /* 넘어가요 */ }
      if (r && r.img) g += `<figure><button class="shot-btn" data-zoomraw="${ms.id}"><img src="${r.img}" alt=""></button><figcaption>${MISSIONS.indexOf(ms) + 1}. ${esc(ms.title)}</figcaption></figure>`;
    }
    const box = $('#gal', m.el);
    if (box) box.innerHTML = g || '<p class="tiny">아직 올린 실습 화면이 없어요.</p>';
  })();
  $('#bigBtn', m.el).onclick = () => { S.big = !S.big; save(); document.body.classList.toggle('big', S.big); m.close(); };
  let armed = false;
  $('#resetBtn', m.el).onclick = e => {
    if (!armed) { armed = true; e.target.textContent = '정말 지울까요? 한 번 더 누르면 지워져요'; return; }
    S = { name: '', cls: '', num: '', steps: {}, quiz: {}, done: {}, caps: {}, sent: {}, vids: {}, plan: {}, big: S.big }; save(); DB.clear().catch(() => {}); m.close(); route(); toast('진행 기록을 지웠어요.'); askLogin(true);
  };
}

/* ───── 길 찾기 ───── */
const currentId = () => { const [a, b] = location.hash.replace(/^#\/?/, '').split('/'); return a === 'm' && MAP[b] ? b : a === 'dict' ? 'dict' : a === 'gallery' ? 'gallery' : 'home'; };
function route() {
  cleanups.splice(0).forEach(f => f());
  view.onclick = null;
  const id = currentId();
  if (MAP[id]) viewMission(MAP[id]); else if (id === 'dict') viewDict(); else if (id === 'gallery') viewGallery(location.hash.split('/')[2]); else viewHome();
  buildNav(id);
  view.style.animation = 'none'; void view.offsetWidth; view.style.animation = '';
  $('#content').scrollTop = 0;
  closeSide();
}
window.addEventListener('hashchange', route);
$('#menuBtn').onclick = () => { $('#sidebar').classList.add('open'); $('#scrim').hidden = false; };
$('#scrim').onclick = closeSide;
$('#nameChip').onclick = () => askLogin(false);
$('#teacherBtn').onclick = showTeacher;
window.addEventListener('afterprint', () => document.body.classList.remove('print-cert'));
document.body.classList.toggle('big', S.big);
route();
if (!S.cls || !S.num || !S.name) askLogin(true);
flushSends();
})();
