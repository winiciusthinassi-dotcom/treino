import { CATALOG, exInfo, imgUrls } from './catalog.js';
import { load, save, uid, markDirty } from './store.js';
import * as L from './logic.js';
import { pull, push } from './sync.js';

let S = load();
let tab = 'hoje';
let view = S.active ? 'workout' : 'tabs';
let histKey = null;
let toastTimer = null;
const app = document.getElementById('app');
const modalEl = document.getElementById('modal');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let saveWarned = false;
const persist = () => {
  if (save(S)) { saveWarned = false; return; }
  if (!saveWarned) { saveWarned = true; toast('Sem espaço no iPhone para salvar. Libere espaço; os dados seguem enviados à planilha'); trySync(); }
};

// ---------------------------------------------------------------- utilidades de UI
function toast(msg) {
  let t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

function openModal(html) {
  modalEl.innerHTML = `<div class="sheet"><button class="sheet-close" data-act="close-modal" aria-label="Fechar">✕</button>${html}</div>`;
  modalEl.classList.add('open');
}
function closeModal() { modalEl.classList.remove('open'); modalEl.innerHTML = ''; }

function exImg(key, cls = 'eximg') {
  const u = imgUrls(key);
  if (!u.length) return `<div class="${cls} noimg">🏋️</div>`;
  return `<div class="${cls} anim"><img src="${u[0]}" alt="" loading="lazy"><img src="${u[1]}" alt="" loading="lazy"></div>`;
}

// ---------------------------------------------------------------- som, tela ligada
let audioCtx = null;
function unlockAudio() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch {}
}
function beep(times = 1) {
  if (!audioCtx) return;
  for (let i = 0; i < times; i++) {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = times > 1 ? 660 : 880;
    o.connect(g); g.connect(audioCtx.destination);
    const t = audioCtx.currentTime + i * 0.35;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    o.start(t); o.stop(t + 0.3);
  }
  if (navigator.vibrate) navigator.vibrate(times > 1 ? [200, 100, 200] : 200);
}
let wakeLock = null;
async function requestWake() {
  try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.active) requestWake(); });

// ---------------------------------------------------------------- sincronização em segundo plano
let syncing = false;
async function trySync(silent = true) {
  if (syncing || !S.settings.syncUrl) return;
  syncing = true;
  try {
    const r = await push(S);
    if (!silent && r.nothing) toast('Nada novo para enviar');
    else if (r.sent || r.weights) toast(`Planilha atualizada ✓`);
  } catch (e) {
    if (!silent) toast('Falha ao enviar: ' + e.message);
  } finally { syncing = false; if (view === 'tabs' && tab === 'ajustes') render(); }
}
// Ao abrir o app (ou voltar para ele): envia o pendente e importa a planilha, no máximo a cada 5 min.
// Assim treinos lançados por outro caminho (ou por mim, direto na planilha) aparecem sem tocar em "Importar".
let pulling = false;
async function autoSync(force = false) {
  if (pulling || !S.settings.syncUrl || !navigator.onLine) return;
  await trySync();
  if (!force && S.settings.lastPull && Date.now() - S.settings.lastPull < 5 * 60000) return;
  pulling = true;
  try {
    const before = S.sessions.length + S.weights.length;
    await pull(S);
    if (L.alignWeekOffset(S, L.currentCycle(S))) persist();
    const busy = view !== 'tabs' || modalEl.classList.contains('open') || document.activeElement?.matches('input, select, textarea');
    if (!busy) render();
    const added = S.sessions.length + S.weights.length - before;
    if (added > 0) toast(`Planilha: ${added} registro(s) novo(s)`);
  } catch {} finally { pulling = false; }
}
window.addEventListener('online', () => autoSync());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') autoSync(); });

// ---------------------------------------------------------------- contexto do treino ativo
function ctx() {
  const A = S.active;
  if (!A) return null;
  const session = S.sessions.find(s => s.id === A.sessionId);
  const cycle = S.plan.cycles.find(c => c.id === session.cycleId);
  const day = cycle.days.find(d => d.id === session.dayId);
  return { A, session, cycle, day };
}
const itemKey = (A, day, idx) => A.swaps[idx] || day.items[idx].key;
const setsFor = (session, idx) => session.sets.filter(s => s.itemIdx === idx);
const kindFor = (item, key) => (key === item.key ? item.kind : (CATALOG[key]?.kind || 'load'));
const fixedFor = (cycleId) => ((S.fixedSwaps || (S.fixedSwaps = {}))[cycleId] || (S.fixedSwaps[cycleId] = {}));

// ---------------------------------------------------------------- RENDER
function render() {
  try { renderInner(); }
  catch (e) { console.error(e); if (window.showRecovery) window.showRecovery(e && e.stack || e); }
}
function renderInner() {
  if (view === 'workout' && S.active) { renderWorkout(); return; }
  view = 'tabs';
  const body = { hoje: renderHome, plano: renderPlan, historico: renderHistory, peso: renderWeight, ajustes: renderSettings }[tab]();
  app.innerHTML = `<main class="page">${body}</main>
  <nav class="tabbar">
    ${[['hoje', '🏠', 'Hoje'], ['plano', '📋', 'Plano'], ['historico', '📈', 'Histórico'], ['peso', '⚖️', 'Peso'], ['ajustes', '⚙️', 'Ajustes']]
      .map(([k, i, t]) => `<button class="${tab === k ? 'on' : ''}" data-act="tab" data-v="${k}"><span>${i}</span>${t}</button>`).join('')}
  </nav>`;
}

// ---------- HOJE
function renderHome() {
  const cycle = L.currentCycle(S);
  if (!cycle) {
    return `<h1>Treino</h1>
    <div class="card"><h2>Vamos começar</h2>
    <p>Conecte o app à sua planilha para importar o plano, o histórico e o peso.</p>
    <p class="muted small">Copie o link de configuração e toque abaixo.</p>
    <div class="row gap wrap"><button class="btn primary" data-act="paste-cfg">Colar link de configuração</button>
    <button class="btn ghost" data-act="tab" data-v="ajustes">Configurar manualmente</button></div></div>`;
  }
  const week = L.cycleWeek(S, cycle);
  const sug = L.suggestDay(S, cycle, week);
  const ws = L.weightStats(S, cycle);
  const today = L.todayISO();
  const todayW = S.weights.find(w => w.date === today);
  const dt = new Date();
  const dateTxt = dt.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });
  const over = week > cycle.weeks;
  let html = `<header class="top"><div><div class="muted cap">${esc(dateTxt)}</div><h1>Hoje</h1></div>
    <div class="weekchip"><button data-act="week" data-v="-1">‹</button><span>${esc(cycle.name)} · Sem ${week}/${cycle.weeks}</span><button data-act="week" data-v="1">›</button></div></header>`;

  if (S.active) {
    const c = ctx();
    html += `<button class="banner" data-act="resume">⏱ Treino em andamento: <b>${esc(c.day.label)}</b> desde ${L.fmtClock(c.session.start)} — continuar</button>`;
  }
  if (over) html += `<div class="card warn">O ${esc(cycle.name)} terminou (${cycle.weeks} semanas). Crie o próximo ciclo na planilha e importe em Ajustes.</div>`;
  if (L.isLightWeek(cycle, week)) html += `<div class="pill-note">Semana ${week} é leve: ${Math.round(L.weekPct(cycle, week) * 100)}% da carga, sobrando reps.</div>`;

  // Peso
  const band = cycle.weightMin != null ? `${L.fmtKg(cycle.weightMin)}–${L.fmtKg(cycle.weightMax)} kg` : '';
  html += `<div class="card">
    <div class="row between"><h2>Peso de hoje</h2>${ws.status ? `<span class="tag ${ws.status === 'na faixa' ? 'ok' : 'bad'}">${ws.status}</span>` : ''}</div>
    ${todayW ? `<div class="big">${L.fmtKg(todayW.kg)} kg <button class="link" data-act="edit-weight">editar</button></div>` :
      `<div class="row gap"><input id="wIn" class="num" type="number" inputmode="decimal" step="0.05" placeholder="${ws.last ? L.fmtKg(ws.last.kg) : '72,0'}"><button class="btn primary" data-act="save-weight">Salvar</button></div>`}
    <div class="muted small">${ws.avg7 != null ? `Média 7 dias: ${L.fmtKg(Math.round(ws.avg7 * 100) / 100)} kg` : ''}${band ? ` · alvo ${band}` : ''}</div>
  </div>`;

  // Treino sugerido
  if (!S.active) {
    if (sug.day) {
      html += `<div class="card hero">
        <div class="muted small">${esc(sug.reason)}</div>
        <h2>${esc(sug.day.label)}</h2>
        ${sug.note ? `<div class="small warnc">${esc(sug.note)}</div>` : ''}
        <ul class="preview">${sug.day.items.map(it => {
          const s = L.suggest(S, it, it.key, cycle, week);
          const val = s.kind === 'time' ? `${s.secs}s` : s.kind === 'bw' ? `${it.repText}` : (s.load != null ? `${L.fmtKg(s.load)} kg` : '—');
          return `<li><span>${esc(exInfo(it.key, it.name).name)}</span><b>${it.sets}× · ${esc(val)}</b></li>`;
        }).join('')}</ul>
        <button class="btn primary big" data-act="start" data-v="${esc(sug.day.id)}">Iniciar treino</button>${prefetchDay(sug.day, cycle)}
      </div>`;
    } else {
      html += `<div class="card"><h2>${esc(sug.reason)}</h2>${sug.note ? `<div class="muted small">${esc(sug.note)}</div>` : ''}
        ${sug.later ? `<button class="btn ghost" data-act="start" data-v="${esc(sug.later.id)}">Adiantar ${esc(sug.later.label)}</button>` : ''}</div>`;
    }
  }

  // Semana
  // semana do calendário (seg a dom): marca o treino no dia em que foi feito de verdade
  const short = (label) => esc(label.replace(/^(Upper|Lower) /, (m) => m[0]).replace(/^Pontos Fracos$/i, 'PF'));
  const mon = L.mondayOf(today);
  html += `<div class="card"><h2>Semana ${week}</h2><div class="weekstrip">${[0, 1, 2, 3, 4, 5, 6].map(n => {
    const iso = new Date(new Date(mon + 'T12:00:00').getTime() + n * 86400000).toISOString().slice(0, 10);
    const sess = S.sessions.find(x => x.date === iso && (x.end || x.imported) && x.cycleId === cycle.id);
    const isToday = iso === today;
    const label = sess ? short(sess.dayLabel) : isToday && sug.day && !S.active ? short(sug.day.label) : iso < today ? '—' : '';
    return `<div class="wd ${isToday ? 'today' : ''} ${sess ? 'done' : ''} ${!sess && iso < today ? 'rest' : ''}"><b>${L.WD_SHORT[(n + 1) % 7]}</b><span>${label}</span><i>${sess ? '✓' : ''}</i></div>`;
  }).join('')}</div>
  ${sug.pending.length ? `<div class="muted small">Faltam: ${sug.pending.map(d => esc(d.label)).join(', ')}</div>` : '<div class="ok small">Semana completa 🎉</div>'}</div>`;

  if (!S.active) {
    html += `<div class="card"><h2>Outro treino</h2><div class="grid2">${cycle.days.map(d =>
      `<button class="btn ${sug.done.has(d.id) ? 'ghost' : ''}" data-act="start" data-v="${esc(d.id)}">${esc(d.label)}${sug.done.has(d.id) ? ' ✓' : ''}</button>`).join('')}</div>
      <button class="btn ghost wide" data-act="manual">✎ Lançar treino que não registrei</button></div>`;
  }
  if (cycle.rules?.length) {
    html += `<details class="card"><summary><h2>Regras do ${esc(cycle.name)}</h2></summary><ol class="rules">${cycle.rules.map(r => `<li>${esc(r.replace(/^\d+\.\s*/, ''))}</li>`).join('')}</ol></details>`;
  }
  return html;
}

// Baixa antes as imagens do treino sugerido (ficam guardadas para a academia sem sinal).
const prefetched = new Set();
function prefetchDay(day, cycle) {
  if (prefetched.has(day.id)) return '';
  prefetched.add(day.id);
  const fx = fixedFor(cycle.id);
  setTimeout(() => day.items.forEach(it => imgUrls(fx[it.key] || it.key).forEach(u => fetch(u).catch(() => {}))), 1500);
  return '';
}

// ---------- TREINO
function renderWorkout() {
  const { A, session, cycle, day } = ctx();
  const idx = A.cur;
  const item = day.items[idx];
  const key = itemKey(A, day, idx);
  const info = exInfo(key, item.name);
  const kind = kindFor(item, key);
  const done = setsFor(session, idx);
  const sug = L.suggest(S, item, key, cycle, session.week, session.id);
  const inc = L.incFor(S, key);
  const inp = A.inputs[idx] || (A.inputs[idx] = { load: sug.load, reps: sug.reps ?? item.repMax ?? 10, secs: sug.secs ?? 30 });
  const n = done.length + 1;
  const finished = A.finished[idx];
  const showEntry = !finished || A.extra?.[idx];
  const target = L.targetEffort(item, cycle, session.week, n);
  const setup = S.exSettings[key]?.setup;
  const pain = L.lastPain(S, key);
  const swappedName = key !== item.key ? exInfo(item.key, item.name).name : null;
  const isFixed = key !== item.key && fixedFor(cycle.id)[item.key] === key;
  // trocas repetidas: sugere ajustar o plano
  let swapHint = '';
  if (!finished && !done.length && !isFixed) {
    const origName = exInfo(item.key, item.name).name;
    if (key !== item.key) {
      const p = L.swapPattern(S, item.key, session.id, key);
      if (p && p.sub === key) swapHint = `<div class="alert soft">${p.streak ? '2ª vez seguida' : `${p.times}ª vez nas últimas ${p.of}`} trocando ${esc(origName)}. Vale ajustar o plano e usar ${esc(info.name)} sempre? <button class="btn small" data-act="fix-swap" data-v="${esc(key)}">Fixar troca</button></div>`;
    } else {
      const p = L.swapPattern(S, item.key, session.id);
      if (p) swapHint = `<div class="alert soft">Você trocou ${esc(origName)} por ${esc(exInfo(p.sub).name)} ${p.streak ? 'nas 2 últimas vezes' : `em ${p.times} das últimas ${p.of}`}. <div class="row gap wrap"><button class="btn small" data-act="swap-to" data-v="${esc(p.sub)}">Usar hoje</button><button class="btn small" data-act="fix-swap" data-v="${esc(p.sub)}">Fixar no plano</button></div></div>`;
    }
  }

  let entry = '';
  if (showEntry) {
    const stepper = (field, val, step, unit) => `<div class="stepper">
      <button data-act="step" data-f="${field}" data-v="${-step}">−</button>
      <input class="num" data-f="${field}" type="number" inputmode="decimal" step="${step}" value="${val ?? ''}" placeholder="kg">
      <button data-act="step" data-f="${field}" data-v="${step}">+</button><small>${unit}</small></div>`;
    const running = A.watch && A.watch.idx === idx;
    const watch = kind !== 'time' ? '' : running
      ? `<div class="watch on" id="watchBox"><div class="watch-time" id="watchTime">0:00</div><div class="muted small" id="watchLbl">alvo ${esc(item.repText)}</div>
         <button class="btn big danger" data-act="watch-stop">■ Parar</button></div>`
      : `<button class="btn big primary" data-act="watch-start">▶ Iniciar cronômetro</button>`;
    entry = `<div class="entry">
      <div class="muted small">Série ${n}${n > item.sets ? ' (extra)' : ` de ${item.sets}`} · alvo ${esc(item.repText)}${kind === 'time' ? '' : ' reps'}</div>
      ${watch}
      <div class="steppers">
        ${kind === 'load' ? stepper('load', inp.load, inc, 'kg') : ''}
        ${kind === 'time' ? stepper('secs', inp.secs, 5, 'seg') : stepper('reps', inp.reps, 1, 'reps')}
      </div>
      <div class="muted small">Como foi? <b>${esc(target.text)}</b></div>
      <div class="efforts">${L.EFFORTS.map((e, i) => `<button class="eff e${i} ${i === target.idx ? 'tgt' : ''}" data-act="log" data-v="${i}"><b>${e.label}</b><small>${e.hint}</small></button>`).join('')}</div>
    </div>`;
  }

  let after = '';
  if (finished) {
    const next = A.order.find(i => !A.finished[i]);
    after = `<div class="done-box">✓ ${esc(info.name)} concluído
      ${info.knee && session.pain[key] == null ? `<div class="pain"><div class="small">Dor no joelho (0–10)?</div><div class="painrow">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(v => `<button data-act="pain" data-v="${v}">${v}</button>`).join('')}</div></div>` : ''}
      ${session.pain[key] != null ? `<div class="small">Dor: ${session.pain[key]}/10${session.pain[key] > 3 && key === 'hack' ? ' — regra do plano: na próxima, troque por Leg Press' : ''}</div>` : ''}
      <div class="row gap">${next != null ? `<button class="btn primary" data-act="goto" data-v="${next}">Próximo: ${esc(exInfo(itemKey(A, day, next), day.items[next].name).name)}</button>` : `<button class="btn primary" data-act="finish">Finalizar treino</button>`}
      ${!A.extra?.[idx] ? `<button class="btn ghost" data-act="extra">+ série</button>` : ''}</div></div>`;
  }

  const restHtml = A.rest ? `<div class="rest" id="rest"><div class="rest-top"><span id="restLbl">Descanso</span><span class="rest-range">${L.fmtDur(A.rest.min)}${A.rest.max !== A.rest.min ? '–' + L.fmtDur(A.rest.max) : ''}</span></div>
    <div class="rest-time" id="restTime">0:00</div><div class="bar"><div id="restBar"></div><i style="left:${(A.rest.min / Math.max(A.rest.max, 1)) * 100}%"></i></div>
    <div class="row gap"><button class="btn ghost" data-act="rest-add">+30 s</button><button class="btn ghost" data-act="rest-skip">Encerrar descanso</button></div></div>` : '';

  const alert = A.alert && A.alert.idx === idx ? `<div class="alert">${esc(A.alert.text)} ${A.alert.reduceTo ? `<button class="btn small" data-act="reduce">Usar ${L.fmtKg(A.alert.reduceTo)} kg</button>` : ''}<button class="x" data-act="dismiss-alert">✕</button></div>` : '';

  const totalSets = day.items.reduce((a, it) => a + it.sets, 0);
  const queue = A.order.map(i => {
    const it = day.items[i];
    const k = itemKey(A, day, i);
    const c = setsFor(session, i).length;
    const st = A.finished[i] ? 'fin' : i === idx ? 'cur' : A.postponed[i] ? 'post' : '';
    return `<button class="q ${st}" data-act="goto" data-v="${i}"><span>${A.finished[i] ? '✓' : A.postponed[i] ? '↻' : '○'}</span><span class="qn">${esc(exInfo(k, it.name).name)}${k !== it.key ? ' <em>(troca)</em>' : ''}</span><span class="qc">${c}/${it.sets}</span></button>`;
  }).join('');

  app.innerHTML = `<div class="workout">
    <header class="wtop">
      <button class="link" data-act="minimize">‹ Início</button>
      <div class="wtitle"><b>${esc(day.label)}</b><small>Sem ${session.week} · início ${L.fmtClock(session.start)}</small></div>
      <button class="link" data-act="finish">Finalizar</button>
    </header>
    <div class="clockbar"><div><small>Tempo</small><b id="elapsed">0:00</b></div><div><small>Séries</small><b>${session.sets.length}/${totalSets}</b></div><div><small>Previsão fim</small><b id="eta">–</b></div></div>
    ${restHtml}
    <section class="excard">
      <div class="exhead" data-act="ex-info" data-v="${esc(key)}">${exImg(key)}<div><h2>${esc(info.name)}</h2>
        ${swappedName ? `<div class="small warnc">no lugar de ${esc(swappedName)}${isFixed ? ' (troca fixa)' : ''}</div>` : ''}
        <div class="muted small">${item.sets} × ${esc(item.repText)} · descanso ${esc(item.restText)}${info.group ? ' · ' + esc(info.group) : ''}</div>
        ${item.note && !swappedName ? `<div class="small note">📝 ${esc(item.note)}</div>` : ''}
        ${setup ? `<div class="small note">🔧 ${esc(setup)}</div>` : ''}
      </div></div>
      <div class="sug"><div><small>Sugerido</small><b>${kind === 'time' ? `${sug.secs}s` : kind === 'bw' ? `${esc(item.repText)} reps` : sug.load != null ? `${L.fmtKg(sug.load)} kg` : '—'}</b></div><p>${esc(sug.reason)}</p></div>
      ${sug.warn ? `<div class="alert soft">${esc(sug.warn)}</div>` : ''}
      ${swapHint}
      ${info.knee && pain != null && pain > 3 ? `<div class="alert">Na última vez a dor no joelho foi ${pain}/10. ${key === 'hack' ? 'Regra do plano: troque por Leg Press.' : 'Use só a amplitude sem dor.'} ${key === 'hack' ? '<button class="btn small" data-act="swap-to" data-v="leg_press">Trocar</button>' : ''}</div>` : ''}
      ${alert}
      ${done.length ? `<ol class="setlist">${done.map(s => `<li><span>${s.i}</span><b>${kind === 'time' ? `${s.secs}s` : `${s.load != null ? L.fmtKg(s.load) + ' kg × ' : ''}${s.reps}`}</b><em class="e${s.effort}">${s.effort != null ? L.EFFORTS[s.effort].label : ''}</em><button data-act="undo" data-v="${s.i}" aria-label="Apagar série">✕</button></li>`).join('')}</ol>` : ''}
      ${entry}
      ${after}
      ${!finished ? `<div class="row gap wrap actions">
        <button class="btn ghost" data-act="postpone">⏭ Ocupado: fazer depois</button>
        <button class="btn ghost" data-act="swap">⇄ Trocar aparelho</button>
        <button class="btn ghost" data-act="finish-ex">Encerrar exercício</button></div>` : ''}
    </section>
    <section class="queue"><h3>Ordem do treino</h3>${queue}</section>
  </div>`;
  tick();
}

function tick() {
  if (view !== 'workout' || !S.active) return;
  const c = ctx();
  if (!c) return;
  const { A, session, day } = c;
  const now = Date.now();
  const el = document.getElementById('elapsed');
  if (el) el.textContent = L.fmtDur((now - session.start) / 1000);
  // previsão de término: séries restantes × (40 s de execução + descanso médio)
  let rem = 0;
  day.items.forEach((it, i) => {
    if (A.finished[i]) return;
    const left = Math.max(0, it.sets - setsFor(session, i).length);
    rem += left * (40 + (it.restMin + it.restMax) / 2);
  });
  const eta = document.getElementById('eta');
  if (eta) eta.textContent = rem ? L.fmtClock(now + rem * 1000) : 'agora';
  if (A.watch) {
    const e = (now - A.watch.start) / 1000;
    const wt = document.getElementById('watchTime'), wl = document.getElementById('watchLbl'), wb = document.getElementById('watchBox');
    const it = day.items[A.watch.idx];
    const tmin = it.repMin || 0, tmax = it.repMax || tmin;
    if (wt) {
      wt.textContent = L.fmtDur(e);
      if (e < tmin) wl.textContent = `faltam ${L.fmtDur(tmin - e)} para o mínimo (${tmin}s)`;
      else if (e < tmax) { wl.textContent = `mínimo atingido ✓ · máximo ${tmax}s`; wb.className = 'watch on r1'; }
      else { wl.textContent = `alvo máximo atingido (${tmax}s) — pode parar`; wb.className = 'watch on r2'; }
    }
    if (tmin && e >= tmin && !A.watch.b1) { A.watch.b1 = true; beep(1); persist(); }
    if (tmax > tmin && e >= tmax && !A.watch.b2) { A.watch.b2 = true; beep(2); persist(); }
  }
  if (A.rest) {
    const e = (now - A.rest.start) / 1000;
    const t = document.getElementById('restTime'), lbl = document.getElementById('restLbl'), bar = document.getElementById('restBar'), box = document.getElementById('rest');
    if (t) {
      t.textContent = L.fmtDur(e);
      bar.style.width = Math.min(100, (e / A.rest.max) * 100) + '%';
      let cls = 'r0';
      if (e < A.rest.min) lbl.textContent = `Descansando · mínimo em ${L.fmtDur(A.rest.min - e)}`;
      else if (e < A.rest.max) { lbl.textContent = 'Pode ir ✓'; cls = 'r1'; }
      else { lbl.textContent = `Passou do máximo +${L.fmtDur(e - A.rest.max)}`; cls = 'r2'; }
      box.className = 'rest ' + cls;
    }
    if (e >= A.rest.min && !A.rest.b1) { A.rest.b1 = true; beep(1); persist(); }
    if (e >= A.rest.max && A.rest.max > A.rest.min && !A.rest.b2) { A.rest.b2 = true; beep(2); persist(); }
  }
}
setInterval(tick, 250);

// ---------- HISTÓRICO
function renderHistory() {
  const sessions = [...S.sessions].filter(s => s.end || s.imported).sort((a, b) => b.date.localeCompare(a.date) || (b.start || 0) - (a.start || 0));
  const keys = new Map();
  for (const s of S.sessions) for (const x of s.sets) if (!keys.has(x.key)) keys.set(x.key, exInfo(x.key, x.name).name);
  const sorted = [...keys.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  if (!histKey && sorted.length) {
    // padrão: o exercício com mais sessões registradas
    const count = new Map();
    for (const s of S.sessions) for (const k of new Set(s.sets.map(x => x.key))) count.set(k, (count.get(k) || 0) + 1);
    histKey = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }
  let html = `<h1>Histórico</h1>`;

  // presença por semana (últimas 8 semanas)
  const today = L.todayISO();
  const mon = L.mondayOf(today);
  const dates = new Set(S.sessions.filter(s => s.end || s.imported).map(s => s.date));
  const wdates = new Set(S.weights.map(w => w.date));
  let grid = '';
  for (let w = 7; w >= 0; w--) {
    const start = new Date(new Date(mon + 'T12:00:00').getTime() - w * 7 * 86400000);
    let cells = '';
    for (let d = 0; d < 7; d++) {
      const iso = new Date(start.getTime() + d * 86400000).toISOString().slice(0, 10);
      cells += `<i class="${dates.has(iso) ? 'on' : wdates.has(iso) ? 'w' : ''} ${iso > today ? 'fut' : ''}" title="${iso}"></i>`;
    }
    grid += `<div class="hrow"><small>${L.fmtDateBR(start.toISOString().slice(0, 10))}</small>${cells}</div>`;
  }
  html += `<div class="card"><h2>Presença</h2><div class="heat">${grid}</div><div class="muted small"><i class="lg on"></i> treino <i class="lg w"></i> só peso</div></div>`;

  // progresso por exercício
  if (sorted.length) {
    const hist = L.exerciseHistory(S, histKey).slice().reverse();
    const pts = hist.map(h => ({ x: h.session.date, y: L.workingLoad(h.sets) })).filter(p => p.y != null);
    const pts2 = hist.map(h => ({ x: h.session.date, y: Math.max(...h.sets.map(s => L.e1rm(s.load, s.reps) || 0)) })).filter(p => p.y > 0);
    html += `<div class="card"><h2>Progresso</h2>
      <select id="histSel" data-act="hist-key">${sorted.map(([k, n]) => `<option value="${esc(k)}" ${k === histKey ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      ${pts.length > 1 ? lineChart([{ pts, cls: 'l1' }, { pts: pts2, cls: 'l2' }]) + `<div class="muted small"><i class="lg l1"></i> carga de trabalho <i class="lg l2"></i> 1RM estimado</div>` : '<p class="muted small">Poucos registros para o gráfico.</p>'}
      <ul class="hlist">${hist.slice().reverse().slice(0, 12).map(h => `<li><span>${L.fmtDateBR(h.session.date)}</span><b>${h.sets.map(s => s.secs != null ? s.secs + 's' : `${s.load != null ? L.fmtKg(s.load) : 'pc'}×${s.reps}`).join(' / ')}</b></li>`).join('')}</ul></div>`;
  }

  html += `<div class="card"><h2>Treinos</h2><ul class="slist">${sessions.slice(0, 60).map(s => {
    const dur = s.start && s.end ? Math.round((s.end - s.start) / 60000) + ' min' : '';
    return `<li data-act="session" data-v="${esc(s.id)}"><div><b>${esc(s.dayLabel)}</b><small>${L.fmtDateBR(s.date)} · Sem ${s.week ?? '–'}${s.imported ? ' · planilha' : ''}</small></div><div class="r"><small>${s.start ? `${L.fmtClock(s.start)}–${L.fmtClock(s.end)}` : ''}</small><small>${dur}</small></div></li>`;
  }).join('')}</ul></div>`;
  return html;
}

function lineChart(series, opts = {}) {
  const W = 340, H = 150, P = 26;
  const all = series.flatMap(s => s.pts);
  if (!all.length) return '';
  const xs = [...new Set(all.map(p => p.x))].sort();
  let ymin = Math.min(...all.map(p => p.y)), ymax = Math.max(...all.map(p => p.y));
  if (opts.band) { ymin = Math.min(ymin, opts.band[0]); ymax = Math.max(ymax, opts.band[1]); }
  const pad = (ymax - ymin) * 0.1 || 1; ymin -= pad; ymax += pad;
  const t0 = new Date(xs[0]).getTime(), t1 = new Date(xs[xs.length - 1]).getTime() || t0 + 1;
  const X = (x) => P + ((new Date(x).getTime() - t0) / Math.max(1, t1 - t0)) * (W - P - 8);
  const Y = (y) => H - 18 - ((y - ymin) / (ymax - ymin)) * (H - 28);
  let svg = `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">`;
  if (opts.band) svg += `<rect x="${P}" y="${Y(opts.band[1])}" width="${W - P - 8}" height="${Y(opts.band[0]) - Y(opts.band[1])}" class="band"/>`;
  [ymin + pad, (ymin + ymax) / 2, ymax - pad].forEach(v => { svg += `<text x="2" y="${Y(v) + 3}">${L.fmtKg(Math.round(v * 10) / 10)}</text><line x1="${P}" x2="${W - 8}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/>`; });
  svg += `<text x="${P}" y="${H - 3}">${L.fmtDateBR(xs[0])}</text><text x="${W - 8}" y="${H - 3}" text-anchor="end">${L.fmtDateBR(xs[xs.length - 1])}</text>`;
  for (const s of series) {
    if (!s.pts.length) continue;
    svg += `<polyline class="${s.cls}" points="${s.pts.map(p => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ')}"/>`;
    if (!s.noDots) svg += s.pts.map(p => `<circle class="${s.cls}" cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="2.5"/>`).join('');
  }
  return svg + '</svg>';
}

// ---------- PESO
function renderWeight() {
  const cycle = L.currentCycle(S);
  const ws = L.weightStats(S, cycle);
  const pts = ws.ws.map(w => ({ x: w.date, y: w.kg }));
  const avg = ws.ws.map((w, i) => {
    const from = new Date(new Date(w.date + 'T12:00:00').getTime() - 7 * 86400000).toISOString().slice(0, 10);
    const win = ws.ws.filter(v => v.date > from && v.date <= w.date);
    return { x: w.date, y: win.reduce((a, v) => a + v.kg, 0) / win.length };
  });
  const band = cycle?.weightMin != null ? [cycle.weightMin, cycle.weightMax] : null;
  return `<h1>Peso</h1>
  <div class="card"><div class="row gap"><input id="wDate" type="date" value="${L.todayISO()}"><input id="wIn" class="num" type="number" inputmode="decimal" step="0.05" placeholder="kg"><button class="btn primary" data-act="save-weight">Salvar</button></div>
  ${cycle?.protMin ? `<div class="muted small">Plano: peso ${L.fmtKg(cycle.weightMin)}–${L.fmtKg(cycle.weightMax)} kg · proteína ${cycle.protMin}–${cycle.protMax} g/dia</div>` : ''}</div>
  <div class="card"><div class="row between"><h2>Evolução</h2>${ws.status ? `<span class="tag ${ws.status === 'na faixa' ? 'ok' : 'bad'}">média ${L.fmtKg(Math.round(ws.avg7 * 100) / 100)} · ${ws.status}</span>` : ''}</div>
  ${pts.length > 1 ? lineChart([{ pts, cls: 'l2' }, { pts: avg, cls: 'l1', noDots: true }], { band }) + `<div class="muted small"><i class="lg l2"></i> pesagens <i class="lg l1"></i> média 7 dias${band ? ' <i class="lg band"></i> faixa alvo' : ''}</div>` : '<p class="muted small">Registre alguns dias para ver o gráfico.</p>'}</div>
  <div class="card"><ul class="hlist">${[...ws.ws].reverse().map(w => `<li><span>${L.fmtDateBR(w.date)}/${w.date.slice(2, 4)}</span><b>${L.fmtKg(w.kg)} kg</b><button class="x" data-act="del-weight" data-v="${w.date}">✕</button></li>`).join('')}</ul></div>`;
}

// ---------- AJUSTES
function renderSettings() {
  const st = S.settings;
  const cycles = S.plan.cycles;
  const cycle = L.currentCycle(S);
  const keys = cycle ? [...new Set(cycle.days.flatMap(d => d.items.map(i => i.key)))] : [];
  return `<h1>Ajustes</h1>
  <div class="card"><h2>Sincronização com a planilha</h2>
    <button class="btn primary" data-act="paste-cfg">Colar link de configuração</button>
    <label>URL do Apps Script (termina em /exec)<input id="sUrl" type="url" value="${esc(st.syncUrl)}" placeholder="https://script.google.com/macros/s/.../exec"></label>
    <label>Token<div class="row gap"><input id="sTok" value="${esc(st.token)}" placeholder="gere e cole no Apps Script"><button class="btn" data-act="gen-token">Gerar</button><button class="btn" data-act="copy-token">Copiar</button></div></label>
    <div class="row gap wrap"><button class="btn primary" data-act="save-sync">Salvar</button><button class="btn" data-act="pull">Importar planilha</button><button class="btn" data-act="push">Enviar agora</button></div>
    <div class="muted small">Último envio: ${st.lastSync ? new Date(st.lastSync).toLocaleString('pt-BR') : 'nunca'} · Última importação: ${st.lastPull ? new Date(st.lastPull).toLocaleString('pt-BR') : 'nunca'}
    ${S.dirty.sessions.length || S.dirty.weights.length ? `<br><b class="warnc">Pendente: ${S.dirty.sessions.length} treino(s), ${S.dirty.weights.length} peso(s)</b>` : ''}</div>
  </div>
  ${cycles.length ? `<div class="card"><h2>Ciclo</h2>
    <select data-act="cycle-sel">${[{ id: '', name: 'Automático (pela data)' }, ...cycles].map(c => `<option value="${c.id}" ${(st.cycleId || '') === c.id ? 'selected' : ''}>${esc(c.name)}${c.start ? ' · início ' + L.fmtDateBR(c.start) : ''}</option>`).join('')}</select>
    <div class="muted small">Semana atual: ${L.cycleWeek(S, cycle)} (ajuste: ${st.weekOffset > 0 ? '+' : ''}${st.weekOffset || 0}). Use ‹ › na tela Hoje se pulou uma semana.</div></div>` : ''}
  ${keys.length ? `<div class="card"><h2>Exercícios</h2><p class="muted small">Incremento de carga, ajuste do aparelho e link de vídeo.</p>
    <ul class="exset">${keys.map(k => `<li data-act="ex-info" data-v="${esc(k)}">${exImg(k, 'thumb')}<span>${esc(exInfo(k).name)}</span><small>+${L.fmtKg(L.incFor(S, k))} kg ›</small></li>`).join('')}</ul></div>` : ''}
  <div class="card"><h2>Backup</h2><div class="row gap wrap"><button class="btn" data-act="export">Exportar JSON</button><label class="btn">Importar JSON<input type="file" accept="application/json" id="impFile" hidden></label><button class="btn danger" data-act="reset">Apagar tudo</button></div></div>
  <p class="muted small center">Imagens de execução: free-exercise-db (domínio público).</p>`;
}

// ---------------------------------------------------------------- modais
function exInfoModal(key) {
  const info = exInfo(key);
  const es = S.exSettings[key] || {};
  const hist = L.exerciseHistory(S, key).slice(0, 5);
  const yt = `https://www.youtube.com/results?search_query=${encodeURIComponent(info.name + ' execução')}`;
  openModal(`<h2>${esc(info.name)}</h2>${exImg(key, 'eximg large')}
    <div class="muted small">${esc(info.group || '')}</div>
    <div class="row gap wrap">${es.video ? `<a class="btn primary" href="${esc(es.video)}" target="_blank" rel="noopener">▶ Meu vídeo</a>` : ''}<a class="btn" href="${yt}" target="_blank" rel="noopener">Buscar vídeo no YouTube</a></div>
    <label>Ajuste do aparelho (banco, pino, pegada)<input id="exSetup" value="${esc(es.setup || '')}" placeholder="ex.: banco 4, pegada neutra"></label>
    <label>Link do vídeo (YouTube, Instagram…)<input id="exVideo" type="url" value="${esc(es.video || '')}" placeholder="https://"></label>
    <label>Incremento de carga (kg)<input id="exInc" type="number" inputmode="decimal" step="0.25" value="${L.incFor(S, key)}"></label>
    <button class="btn primary" data-act="save-ex" data-v="${esc(key)}">Salvar</button>
    ${hist.length ? `<h3>Últimas vezes</h3><ul class="hlist">${hist.map(h => `<li><span>${L.fmtDateBR(h.session.date)}</span><b>${h.sets.map(s => s.secs != null ? s.secs + 's' : `${s.load != null ? L.fmtKg(s.load) : 'pc'}×${s.reps}`).join(' / ')}</b></li>`).join('')}</ul>` : ''}`);
}

function swapModal() {
  const { A, day, cycle, session } = ctx();
  const item = day.items[A.cur];
  const cur = itemKey(A, day, A.cur);
  const subs = [...new Set([item.key, ...(CATALOG[item.key]?.subs || []), ...(CATALOG[cur]?.subs || [])])].filter(k => k !== cur);
  const group = CATALOG[item.key]?.group;
  const others = Object.keys(CATALOG).filter(k => !subs.includes(k) && k !== cur && CATALOG[k].group === group);
  const row = (k) => {
    const s = L.suggest(S, item, k, cycle, session.week, session.id);
    const h = s.last ? `${s.last.sets[0].load != null ? L.fmtKg(L.workingLoad(s.last.sets)) + ' kg · ' : ''}${L.fmtDateBR(s.last.session.date)}` : 'sem histórico';
    return `<li data-act="swap-to" data-v="${k}">${exImg(k, 'thumb')}<div><b>${esc(exInfo(k).name)}${k === item.key ? ' (original)' : ''}</b><small>${esc(h)}</small></div></li>`;
  };
  openModal(`<h2>Trocar ${esc(exInfo(cur, item.name).name)}</h2><p class="muted small">Do mais parecido ao menos parecido. A troca vale só para hoje e fica registrada.</p>
    <ul class="swaplist">${subs.map(row).join('')}</ul>
    ${others.length ? `<h3>Outros de ${esc(group)}</h3><ul class="swaplist">${others.map(row).join('')}</ul>` : ''}`);
}

function sessionModal(id) {
  const s = S.sessions.find(x => x.id === id);
  if (!s) return;
  const byKey = new Map();
  for (const x of s.sets) { if (!byKey.has(x.key)) byKey.set(x.key, []); byKey.get(x.key).push(x); }
  const dur = s.start && s.end ? Math.round((s.end - s.start) / 60000) : null;
  const vol = s.sets.reduce((a, x) => a + (x.load || 0) * (x.reps || 0), 0);
  openModal(`<h2>${esc(s.dayLabel)}</h2><div class="muted small">${L.fmtDateBR(s.date)} · Semana ${s.week ?? '–'}${s.start ? ` · ${L.fmtClock(s.start)}–${L.fmtClock(s.end)} (${dur} min)` : ''}${s.imported ? ' · importado da planilha' : ''}</div>
    <div class="stats"><div><b>${s.sets.length}</b><small>séries</small></div><div><b>${Math.round(vol)}</b><small>kg volume</small></div>${dur ? `<div><b>${dur}</b><small>min</small></div>` : ''}</div>
    ${[...byKey.entries()].map(([k, sets]) => `<h3>${esc(exInfo(k, sets[0].name).name)}${sets[0].plannedKey && sets[0].plannedKey !== k ? ' <em class="small">(troca)</em>' : ''}</h3>
      <ul class="hlist">${sets.map(x => `<li><span>${x.i}</span><b>${x.secs != null ? x.secs + 's' : `${x.load != null ? L.fmtKg(x.load) + ' kg × ' : ''}${x.reps}`}</b><em class="e${x.effort}">${x.effort != null ? L.EFFORTS[x.effort].label : ''}</em></li>`).join('')}</ul>`).join('')}
    ${Object.keys(s.pain || {}).length ? `<p class="small">Dor no joelho: ${Object.entries(s.pain).map(([k, v]) => `${esc(exInfo(k).name)} ${v}/10`).join(', ')}</p>` : ''}
    ${!s.imported ? `<button class="btn danger" data-act="del-session" data-v="${esc(s.id)}">Apagar este treino</button>` : ''}`);
}

// ---------- PLANO (treinos do ciclo atual)
function renderPlan() {
  const cycle = L.currentCycle(S);
  if (!cycle) return `<h1>Plano</h1><div class="card"><p>Conecte a planilha em Ajustes para ver o plano.</p></div>`;
  const week = L.cycleWeek(S, cycle);
  const fx = fixedFor(cycle.id);
  const done = new Set(L.sessionsInWeek(S, cycle, week).filter(s => s.end || s.imported).map(s => s.dayId));
  const end = cycle.start ? L.fmtDateBR(new Date(new Date(cycle.start + 'T12:00:00').getTime() + (cycle.weeks * 7 - 1) * 86400000).toISOString().slice(0, 10)) : '';
  let html = `<h1>Plano</h1>
  <div class="card"><div class="row between"><h2>${esc(cycle.name)}</h2><span class="tag">Sem ${week}/${cycle.weeks}</span></div>
    <div class="muted small">${cycle.start ? `${L.fmtDateBR(cycle.start)} a ${end} · ` : ''}${cycle.days.length} treinos por semana${L.isLightWeek(cycle, week) ? ` · semana leve (${Math.round(L.weekPct(cycle, week) * 100)}%)` : ''}</div></div>`;
  for (const d of cycle.days) {
    html += `<details class="card plan-day"${done.has(d.id) ? '' : ' open'}><summary><div class="row between"><h2>${esc(d.label)}${done.has(d.id) ? ' <span class="ok small">✓ feito</span>' : ''}</h2><span class="muted small">${d.weekday != null ? L.WD_SHORT[d.weekday] : ''}</span></div></summary>
      <ul class="plan-list">${d.items.map(it => {
        const k = fx[it.key] || it.key;
        const s = L.suggest(S, it, k, cycle, week);
        const kind = kindFor(it, k);
        const val = kind === 'time' ? `${s.secs}s` : kind === 'bw' ? 'peso corporal' : (s.load != null ? `${L.fmtKg(s.load)} kg` : '—');
        return `<li>${exImg(k, 'thumb')}<div class="pl-main" data-act="ex-info" data-v="${esc(k)}"><b>${esc(exInfo(k, it.name).name)}</b>
          <small>${it.sets} × ${esc(it.repText)}${kind === 'time' ? '' : ' reps'} · descanso ${esc(it.restText)}</small>
          ${fx[it.key] ? `<small class="warnc">troca fixa no lugar de ${esc(exInfo(it.key, it.name).name)}</small>` : ''}
          ${it.note ? `<small class="muted">📝 ${esc(it.note)}</small>` : ''}</div>
          <div class="pl-side"><b>${esc(val)}</b>${fx[it.key] ? `<button class="link small" data-act="unfix-swap" data-v="${esc(it.key)}">desfazer</button>` : ''}</div></li>`;
      }).join('')}</ul>
      ${S.active ? '' : `<div class="row gap"><button class="btn" data-act="start" data-v="${esc(d.id)}">Iniciar</button><button class="btn ghost" data-act="manual" data-v="${esc(d.id)}">Lançar feito</button></div>`}
    </details>`;
  }
  return html + `<p class="muted small center">Carga ao lado = sugestão para a semana ${week}. Para mudar o plano, edite a aba ${esc(cycle.name)} na planilha e importe em Ajustes.</p>`;
}

// ---------- lançar um treino feito sem o app (o app não abriu, esqueceu de registrar...)
// Cada exercício: carga, séries e reps. Aceita valores diferentes por série separados por / (ex.: reps 12/10/9).
function manualModal(dayId, date) {
  const cycle = L.currentCycle(S);
  if (!cycle) return;
  const yest = L.todayISO(new Date(Date.now() - 86400000));
  date = date || yest;
  const week = L.cycleWeek(S, cycle, date);
  const day = cycle.days.find(d => d.id === dayId) || L.suggestDay(S, cycle, week, date)?.day || cycle.days[0];
  const fx = fixedFor(cycle.id);
  const rows = day.items.map((it, i) => {
    const k = fx[it.key] || it.key;
    const kind = kindFor(it, k);
    const s = L.suggest(S, it, k, cycle, week);
    return `<li class="man-row" data-i="${i}" data-k="${esc(k)}" data-kind="${kind}"><div class="man-name"><b>${i + 1}. ${esc(exInfo(k, it.name).name)}</b><small>${it.sets} × ${esc(it.repText)}</small></div>
      <div class="man-in">
        ${kind === 'load' ? `<label>kg<input data-m="load" inputmode="decimal" placeholder="${s.load != null ? L.fmtKg(s.load) : ''}"></label>` : ''}
        <label>séries<input data-m="sets" type="number" inputmode="numeric" value="${it.sets}"></label>
        <label>${kind === 'time' ? 'seg' : 'reps'}<input data-m="reps" inputmode="decimal" placeholder="${kind === 'time' ? s.secs : (it.repMax || '')}"></label>
      </div></li>`;
  }).join('');
  openModal(`<h2>Lançar treino</h2>
    <p class="muted small">Para o treino que você fez sem registrar. Deixe em branco o que não fez. Valores diferentes por série: use / (ex.: reps 12/10/9).</p>
    <div class="row gap wrap man-head">
      <label>Data<input id="mDate" type="date" value="${date}" max="${L.todayISO()}"></label>
      <label>Treino<select id="mDay">${cycle.days.map(d => `<option value="${esc(d.id)}" ${d.id === day.id ? 'selected' : ''}>${esc(d.label)}</option>`).join('')}</select></label>
      <label>Início<input id="mStart" type="time" value=""></label>
      <label>Fim<input id="mEnd" type="time" value=""></label>
    </div>
    <div class="muted small">Semana ${week} do ${esc(cycle.name)}${L.isLightWeek(cycle, week) ? ' (leve)' : ''}</div>
    <ul class="man-list">${rows}</ul>
    <button class="btn primary big" data-act="manual-save" data-v="${esc(day.id)}">Salvar treino</button>`);
}

function saveManual(dayId) {
  const cycle = L.currentCycle(S);
  const day = cycle.days.find(d => d.id === dayId);
  const date = document.getElementById('mDate').value;
  if (!date || date > L.todayISO()) { toast('Data inválida'); return; }
  const list = (v) => String(v || '').split(/[\/;]/).map(x => parseFloat(x.trim().replace(',', '.'))).filter(x => !isNaN(x));
  const at = (hm) => (hm ? new Date(`${date}T${hm}:00`).getTime() : null);
  const sets = [];
  document.querySelectorAll('.man-row').forEach(row => {
    const i = Number(row.dataset.i), k = row.dataset.k, kind = row.dataset.kind, it = day.items[i];
    const get = (m) => row.querySelector(`[data-m="${m}"]`)?.value;
    const loads = list(get('load')), reps = list(get('reps'));
    let n = parseInt(get('sets'), 10) || 0;
    if (!reps.length || !n || (kind === 'load' && !loads.length)) return; // não feito
    n = Math.max(n, reps.length, loads.length);
    for (let j = 0; j < n; j++) {
      const r = reps[Math.min(j, reps.length - 1)];
      sets.push({ itemIdx: i, key: k, plannedKey: it.key, name: k === it.key ? it.name : exInfo(k).name, i: j + 1,
        load: kind === 'load' ? loads[Math.min(j, loads.length - 1)] : null, reps: kind === 'time' ? null : r, secs: kind === 'time' ? r : null, effort: null, ts: null });
    }
  });
  if (!sets.length) { toast('Preencha pelo menos um exercício'); return; }
  let start = at(document.getElementById('mStart').value), end = at(document.getElementById('mEnd').value);
  if (start && end && end < start) end += 86400000;
  const week = L.cycleWeek(S, cycle, date);
  const s = { id: uid(), cycleId: cycle.id, dayId: day.id, dayLabel: day.label, week, date, start, end: end || start || new Date(`${date}T12:00:00`).getTime(),
    imported: false, manual: true, sets, pain: {}, note: 'Lançado depois' };
  S.sessions.push(s);
  markDirty(S, 'sessions', s.id);
  persist(); closeModal(); render();
  toast(`${day.label} de ${L.fmtDateBR(date)} salvo (${sets.length} séries)`);
  trySync();
}

// ---------------------------------------------------------------- ações
function startWorkout(dayId) {
  const cycle = L.currentCycle(S);
  const day = cycle.days.find(d => d.id === dayId);
  if (!day) return;
  unlockAudio();
  const week = L.cycleWeek(S, cycle);
  const id = uid();
  S.sessions.push({ id, cycleId: cycle.id, dayId: day.id, dayLabel: day.label, week, date: L.todayISO(), start: Date.now(), end: null, imported: false, sets: [], pain: {}, note: '' });
  const fx = fixedFor(cycle.id);
  const swaps = {};
  day.items.forEach((it, i) => { if (fx[it.key]) swaps[i] = fx[it.key]; });
  S.active = { sessionId: id, order: day.items.map((_, i) => i), cur: 0, swaps, postponed: {}, finished: {}, inputs: {}, extra: {}, rest: null, alert: null };
  persist();
  view = 'workout';
  requestWake();
  render();
  window.scrollTo(0, 0);
}

function readInputs() {
  const c = ctx();
  if (!c) return;
  const inp = c.A.inputs[c.A.cur];
  if (!inp) return;
  document.querySelectorAll('.entry input[data-f]').forEach(i => {
    const v = parseFloat(String(i.value).replace(',', '.'));
    inp[i.dataset.f] = isNaN(v) ? null : v;
  });
}

function logSet(effort) {
  readInputs();
  const { A, session, day } = ctx();
  const idx = A.cur, item = day.items[idx], key = itemKey(A, day, idx), kind = kindFor(item, key), inp = A.inputs[idx];
  if (kind === 'load' && inp.load == null) { toast('Informe a carga'); return; }
  if (kind !== 'time' && !inp.reps) { toast('Informe as reps'); return; }
  const prev = setsFor(session, idx);
  const n = prev.length + 1;
  const set = { itemIdx: idx, key, plannedKey: item.key, name: key === item.key ? item.name : exInfo(key).name, i: n,
    load: kind === 'load' ? inp.load : null, reps: kind === 'time' ? null : inp.reps, secs: kind === 'time' ? inp.secs : null, effort, ts: Date.now() };
  session.sets.push(set);
  let rmin = item.restMin, rmax = item.restMax;
  A.alert = null;
  const last = prev[prev.length - 1];
  if (last && last.reps != null && set.reps != null && last.reps - set.reps > 3) {
    rmin = rmax;
    A.alert = { idx, text: `As reps caíram ${last.reps - set.reps} (${last.reps}→${set.reps}). Regra 3 do plano: descanse o máximo (${item.restText}) ou reduza 5%.`,
      reduceTo: kind === 'load' ? L.reduce5(set.load, L.incFor(S, key)) : null };
  }
  if (effort === 3 && n < item.sets) A.alert = A.alert || { idx, text: 'Falha antes da última série: o plano pede evitar a falha precoce. Considere reduzir a carga.', reduceTo: kind === 'load' ? L.reduce5(set.load, L.incFor(S, key)) : null };
  if (n >= item.sets) { A.finished[idx] = true; A.extra[idx] = false; }
  const remaining = A.order.some(i => !A.finished[i]);
  A.rest = remaining || !A.finished[idx] ? { start: Date.now(), min: rmin, max: rmax } : null;
  persist();
  render();
}

function goto(i) {
  const c = ctx();
  c.A.cur = i;
  persist(); render(); window.scrollTo(0, 0);
}

async function finishWorkout() {
  const { A, session, day } = ctx();
  const pending = A.order.filter(i => !A.finished[i] && setsFor(session, i).length < day.items[i].sets);
  if (pending.length && !confirm(`Ainda faltam ${pending.length} exercício(s). Finalizar mesmo assim?`)) return;
  if (!session.sets.length) {
    if (!confirm('Nenhuma série registrada. Descartar este treino?')) return;
    S.sessions = S.sessions.filter(s => s.id !== session.id);
    S.active = null; persist(); view = 'tabs'; render(); return;
  }
  session.end = Date.now();
  S.active = null;
  markDirty(S, 'sessions', session.id);
  persist();
  if (wakeLock) { try { wakeLock.release(); } catch {} wakeLock = null; }
  view = 'tabs'; tab = 'hoje';
  render();
  const dur = Math.round((session.end - session.start) / 60000);
  const vol = session.sets.reduce((a, x) => a + (x.load || 0) * (x.reps || 0), 0);
  const prs = L.prsInSession(S, session);
  const skipped = pending.map(i => day.items[i].name);
  openModal(`<h2>Treino concluído 💪</h2><div class="muted">${esc(session.dayLabel)} · ${L.fmtClock(session.start)}–${L.fmtClock(session.end)}</div>
    <div class="stats"><div><b>${dur}</b><small>min</small></div><div><b>${session.sets.length}</b><small>séries</small></div><div><b>${Math.round(vol)}</b><small>kg volume</small></div></div>
    ${prs.length ? `<h3>Recordes 🏆</h3><ul class="hlist">${prs.map(p => `<li><span>${esc(exInfo(p.key, p.name).name)}</span><b>${L.fmtKg(p.load)} kg × ${p.reps}</b></li>`).join('')}</ul>` : ''}
    ${skipped.length ? `<p class="small warnc">Ficou de fora: ${skipped.map(esc).join(', ')}</p>` : ''}
    <button class="btn primary big" data-act="close-modal">Fechar</button>`);
  trySync();
}

function saveWeight() {
  const inp = document.getElementById('wIn');
  const dIn = document.getElementById('wDate');
  const kg = parseFloat(String(inp?.value || '').replace(',', '.'));
  if (!kg || kg < 30 || kg > 300) { toast('Peso inválido'); return; }
  const date = dIn?.value || L.todayISO();
  S.weights = S.weights.filter(w => w.date !== date).concat({ date, kg }).sort((a, b) => a.date.localeCompare(b.date));
  markDirty(S, 'weights', date);
  persist(); render(); toast('Peso salvo'); trySync();
}

function genToken() {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  return Array.from(a, b => b.toString(36).padStart(2, '0')).join('').slice(0, 28);
}

// Link de configuração: ...#cfg=<base64 de "url|token">. Configura a sincronização e importa a planilha.
async function applyConfigText(text) {
  const m = String(text || '').match(/#cfg=([A-Za-z0-9+/=_-]+)/);
  if (!m) { toast('Não encontrei um link de configuração'); return false; }
  let raw;
  try { raw = atob(m[1].replace(/-/g, '+').replace(/_/g, '/')); } catch { toast('Link de configuração inválido'); return false; }
  const [url, token] = raw.split('|');
  if (!/^https:\/\/script\.google\.com\//.test(url) || !token) { toast('Link de configuração inválido'); return false; }
  S.settings.syncUrl = url;
  S.settings.token = token;
  persist();
  toast('Configurado. Importando a planilha…');
  try {
    const wb = await pull(S);
    toast(`Pronto: ${wb.cycles.length} ciclo(s), ${wb.sessions.length} treinos, ${wb.weights.length} pesos`);
  } catch (e) { toast('Configurado, mas a importação falhou: ' + e.message); }
  tab = 'hoje'; view = S.active ? 'workout' : 'tabs';
  render();
  return true;
}

// ---------------------------------------------------------------- eventos
document.addEventListener('click', async (ev) => {
  const t = ev.target.closest('[data-act]');
  if (!t) { if (ev.target === modalEl) closeModal(); return; }
  const act = t.dataset.act, v = t.dataset.v;
  const c = ctx();
  switch (act) {
    case 'tab': tab = v; view = 'tabs'; render(); window.scrollTo(0, 0); break;
    case 'close-modal': closeModal(); break;
    case 'week': S.settings.weekOffset = (S.settings.weekOffset || 0) + Number(v); persist(); render(); break;
    case 'start': if (S.active) { toast('Já existe um treino em andamento'); break; } startWorkout(v); break;
    case 'resume': view = 'workout'; requestWake(); unlockAudio(); render(); break;
    case 'minimize': readInputs(); persist(); view = 'tabs'; tab = 'hoje'; render(); break;
    case 'save-weight': saveWeight(); break;
    case 'edit-weight': { const w = S.weights.find(x => x.date === L.todayISO()); S.weights = S.weights.filter(x => x.date !== L.todayISO()); persist(); render(); const i = document.getElementById('wIn'); if (i && w) i.value = w.kg; break; }
    case 'del-weight': if (confirm('Apagar este peso do app? (na planilha continua)')) { S.weights = S.weights.filter(w => w.date !== v); persist(); render(); } break;
    case 'step': {
      readInputs();
      const inp = c.A.inputs[c.A.cur];
      const f = t.dataset.f;
      inp[f] = Math.max(0, Math.round(((inp[f] || 0) + Number(v)) * 100) / 100);
      persist();
      const el = document.querySelector(`.entry input[data-f="${f}"]`);
      if (el) el.value = inp[f];
      break;
    }
    case 'log': if (c.A.watch) { toast('Pare o cronômetro antes'); break; } logSet(Number(v)); break;
    case 'watch-start': unlockAudio(); c.A.rest = null; c.A.watch = { idx: c.A.cur, start: Date.now() }; persist(); render(); break;
    case 'watch-stop': {
      const secs = Math.round((Date.now() - c.A.watch.start) / 1000);
      const widx = c.A.watch.idx;
      c.A.watch = null;
      if (secs < 3) { persist(); render(); toast('Cronômetro cancelado'); break; }
      c.A.cur = widx;
      const it = c.day.items[widx];
      const inp = c.A.inputs[widx] || (c.A.inputs[widx] = {});
      inp.secs = secs;
      // esforço: pelo alvo atingido (abaixo do mínimo = Difícil, no máximo ou acima = Ok, entre = alvo da série)
      const n = setsFor(c.session, widx).length + 1;
      const tgt = L.targetEffort(it, c.cycle, c.session.week, n).idx;
      const eff = it.repMin && secs < it.repMin ? 2 : tgt;
      render();
      logSet(eff);
      toast(`Série ${n}: ${secs}s registrados (${L.EFFORTS[eff].label}). Descanso iniciado`);
      break;
    }
    case 'undo': {
      if (!confirm(`Apagar a série ${v}?`)) break;
      const idx = c.A.cur;
      c.session.sets = c.session.sets.filter(s => !(s.itemIdx === idx && s.i === Number(v)));
      setsFor(c.session, idx).forEach((s, k) => { s.i = k + 1; });
      if (setsFor(c.session, idx).length < c.day.items[idx].sets) c.A.finished[idx] = false;
      persist(); render(); break;
    }
    case 'extra': c.A.extra[c.A.cur] = true; persist(); render(); break;
    case 'goto': readInputs(); goto(Number(v)); break;
    case 'postpone': {
      readInputs();
      const idx = c.A.cur;
      c.A.postponed[idx] = true;
      c.A.order = c.A.order.filter(i => i !== idx).concat(idx);
      const next = c.A.order.find(i => !c.A.finished[i] && i !== idx);
      toast('Movido para o fim da fila');
      goto(next ?? idx); break;
    }
    case 'finish-ex': {
      if (!confirm('Encerrar este exercício com as séries feitas?')) break;
      c.A.finished[c.A.cur] = true; persist(); render(); break;
    }
    case 'swap': readInputs(); swapModal(); break;
    case 'fix-swap': {
      const item = c.day.items[c.A.cur];
      fixedFor(c.cycle.id)[item.key] = v;
      c.A.swaps[c.A.cur] = v; delete c.A.inputs[c.A.cur];
      persist(); render();
      toast(`Fixado: ${exInfo(v).name} no lugar de ${exInfo(item.key, item.name).name}. Desfaça na aba Plano`);
      break;
    }
    case 'unfix-swap': { const cy = L.currentCycle(S); delete fixedFor(cy.id)[v]; persist(); render(); toast('Troca fixa desfeita'); break; }
    case 'manual': if (S.active) { toast('Finalize o treino em andamento antes'); break; } manualModal(v); break;
    case 'manual-save': saveManual(document.getElementById('mDay')?.value || v); break;
    case 'swap-to': {
      const idx = c.A.cur;
      const item = c.day.items[idx];
      if (v === item.key) delete c.A.swaps[idx]; else c.A.swaps[idx] = v;
      delete c.A.inputs[idx];
      persist(); closeModal(); render();
      toast(v === item.key ? 'Voltou ao original' : `Trocado por ${exInfo(v).name}`);
      break;
    }
    case 'pain': { const key = itemKey(c.A, c.day, c.A.cur); c.session.pain[key] = Number(v); persist(); render(); break; }
    case 'rest-add': c.A.rest.max += 30; c.A.rest.min = Math.min(c.A.rest.min + 30, c.A.rest.max); c.A.rest.b2 = false; persist(); render(); break;
    case 'rest-skip': c.A.rest = null; persist(); render(); break;
    case 'reduce': { const inp = c.A.inputs[c.A.cur]; inp.load = c.A.alert.reduceTo; c.A.alert = null; persist(); render(); break; }
    case 'dismiss-alert': c.A.alert = null; persist(); render(); break;
    case 'finish': readInputs(); finishWorkout(); break;
    case 'ex-info': if (c) readInputs(); exInfoModal(v); break;
    case 'save-ex': {
      const es = S.exSettings[v] || (S.exSettings[v] = {});
      es.setup = document.getElementById('exSetup').value.trim();
      es.video = document.getElementById('exVideo').value.trim();
      const inc = parseFloat(String(document.getElementById('exInc').value).replace(',', '.'));
      if (inc > 0) es.inc = inc;
      persist(); closeModal(); render(); toast('Salvo'); break;
    }
    case 'session': sessionModal(v); break;
    case 'del-session': if (confirm('Apagar este treino do app? (na planilha continua)')) { S.sessions = S.sessions.filter(s => s.id !== v); persist(); closeModal(); render(); } break;
    case 'gen-token': document.getElementById('sTok').value = genToken(); toast('Token gerado: copie, salve e cole no Apps Script'); break;
    case 'copy-token': { const tk = document.getElementById('sTok').value; try { await navigator.clipboard.writeText(tk); toast('Token copiado'); } catch { toast('Selecione e copie manualmente'); } break; }
    case 'save-sync':
      S.settings.syncUrl = document.getElementById('sUrl').value.trim();
      S.settings.token = document.getElementById('sTok').value.trim();
      persist(); toast('Salvo'); render(); break;
    case 'pull':
      S.settings.syncUrl = document.getElementById('sUrl').value.trim();
      S.settings.token = document.getElementById('sTok').value.trim();
      persist();
      toast('Importando…');
      try { const wb = await pull(S); toast(`Importado: ${wb.cycles.length} ciclo(s), ${wb.sessions.length} treinos, ${wb.weights.length} pesos`); }
      catch (e) { toast('Erro: ' + e.message); }
      render(); break;
    case 'push': trySync(false); break;
    case 'paste-cfg': {
      let txt = '';
      try { txt = await navigator.clipboard.readText(); } catch {}
      if (!txt) txt = prompt('Cole aqui o link de configuração') || '';
      applyConfigText(txt);
      break;
    }
    case 'export': {
      const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `treino-backup-${L.todayISO()}.json`; a.click();
      break;
    }
    case 'reset': if (confirm('Apagar todos os dados deste aparelho? A planilha não é afetada.') && confirm('Tem certeza?')) { localStorage.clear(); S = load(); view = 'tabs'; render(); } break;
  }
});

document.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.id === 'histSel') { histKey = t.value; render(); }
  if (t.dataset.act === 'cycle-sel') { S.settings.cycleId = t.value || null; S.settings.weekOffset = 0; persist(); render(); }
  if (t.matches('.entry input[data-f]')) { readInputs(); persist(); }
  if (t.id === 'mDay' || t.id === 'mDate') {
    // refaz a lista do treino escolhido; mantém o que já foi digitado se o treino não mudou
    const keep = t.id === 'mDate' ? [...document.querySelectorAll('.man-list input, #mStart, #mEnd')].map(i => i.value) : null;
    manualModal(document.getElementById('mDay').value, document.getElementById('mDate').value);
    if (keep) [...document.querySelectorAll('.man-list input, #mStart, #mEnd')].forEach((i, n) => { if (keep[n] != null) i.value = keep[n]; });
  }
  if (t.id === 'impFile' && t.files[0]) {
    t.files[0].text().then(txt => {
      try { const d = JSON.parse(txt); if (!d.plan || !d.sessions) throw new Error(); if (confirm('Substituir os dados deste aparelho pelo backup?')) { S = { ...load(), ...d }; persist(); render(); toast('Backup restaurado'); } }
      catch { toast('Arquivo inválido'); }
    });
  }
});

// ---------------------------------------------------------------- início
if (L.alignWeekOffset(S, L.currentCycle(S))) persist();
render();
window.__booted = true;
// Pede ao iOS para não apagar os dados do app quando faltar espaço
try { navigator.storage?.persist?.(); } catch {}
if (location.hash.startsWith('#cfg=')) {
  const h = location.hash;
  history.replaceState(null, '', location.pathname);
  applyConfigText(h);
}
if (S.active) requestWake();
autoSync(true);
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then(reg => {
    // procura versão nova ao voltar para o app; ela é baixada inteira e vale na próxima abertura
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
}
