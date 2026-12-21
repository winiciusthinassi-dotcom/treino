import { CATALOG, exInfo, imgUrls } from './catalog.js';
import { load, save, uid, markDirty, applyHidden } from './store.js';
import * as L from './logic.js';
import { pull, push } from './sync.js';

let S = load();
let tab = 'hoje';
let progTab = 'cargas';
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

// ---------------------------------------------------------------- ícones (traço fino, sem dependências)
const I = {
  home: 'M3 11l9-8 9 8M5 10v10h14V10',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  chart: 'M4 19h16M5 15l4-5 4 3 6-7',
  gear: 'M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6zM19.4 13.2a7.6 7.6 0 0 0 0-2.4l2-1.5-2-3.4-2.3 1a7.4 7.4 0 0 0-2.1-1.2L14.6 3h-4l-.4 2.7c-.8.3-1.5.7-2.1 1.2l-2.3-1-2 3.4 2 1.5a7.6 7.6 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-1c.6.5 1.3.9 2.1 1.2l.4 2.7h4l.4-2.7c.8-.3 1.5-.7 2.1-1.2l2.3 1 2-3.4z',
  down: 'M6 9l6 6 6-6',
  swap: 'M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',
  later: 'M12 7v5l3 2M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18z',
  queue: 'M4 6h16M4 12h16M4 18h10',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  x: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  info: 'M12 8h.01M11 12h1v5h1M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18z',
  edit: 'M4 20h4L19 9l-4-4L4 16v4z',
  chevR: 'M9 6l6 6-6 6',
  dot: 'M12 12h.01',
  circle: 'M12 20a8 8 0 1 1 0-16 8 8 0 0 1 0 16z',
  dumbbell: 'M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12',
  play: 'M8 5.5v13l10.5-6.5z',
  stop: 'M7 7h10v10H7z',
};
const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;

// ---------------------------------------------------------------- utilidades de UI
function toast(msg) {
  let t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

function openModal(html) {
  modalEl.innerHTML = `<div class="sheet"><button class="sheet-close" data-act="close-modal" aria-label="Fechar">${ic('x', 'sm')}</button>${html}</div>`;
  modalEl.classList.add('open');
}
function closeModal() { modalEl.classList.remove('open'); modalEl.innerHTML = ''; }

function exImg(key, cls = 'eximg') {
  const u = imgUrls(key);
  if (!u.length) return `<div class="${cls} noimg">${ic('dumbbell')}</div>`;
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
    else if (r.sent || r.weights) toast('Planilha atualizada');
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
const isoAdd = (iso, n) => new Date(new Date(iso + 'T12:00:00').getTime() + n * 86400000).toISOString().slice(0, 10);
const shortLabel = (label) => {
  const s = label.replace(/^(Upper|Lower) /, (m) => m[0]).replace(/^Pontos Fracos$/i, 'PF').replace(/^(?:Treino )?([A-F])\s*[-–:·].*$/, '$1');
  // outros nomes ("Glúteo + Core") viram iniciais: GC
  return s.length <= 3 ? s : s.split(/\s+/).filter(w => /[a-zà-ú0-9]/i.test(w)).map(w => w[0]).join('').toUpperCase().slice(0, 3);
};
const loadTxt = (s, kind, item) => kind === 'time' ? `${s.secs}s` : kind === 'bw' ? 'corpo' : (s.load != null ? `${L.fmtKg(s.load)} kg` : '—');
// bi-set: o descanso só conta depois do último exercício do par
const estMin = (day) => Math.round(day.items.reduce((a, it, i) => {
  const restAfter = it.group && day.items[i + 1]?.group === it.group ? 0 : (it.restMin + it.restMax) / 2;
  return a + it.sets * (40 + restAfter);
}, 0) / 60);
// índices dos exercícios do mesmo bi-set (null se não for bi-set)
const groupOf = (day, idx) => {
  const g = day.items[idx]?.group;
  if (!g) return null;
  const m = day.items.map((it, i) => (it.group === g ? i : -1)).filter(i => i >= 0);
  return m.length > 1 ? m : null;
};

// ---------- cardio: fixo ou quando o treino for mais curto que a média da pessoa
// padrão vem do plano da pessoa (linha "Cardio:" nas regras); o que ela salvar em Ajustes vale por cima
const cardioCfg = () => ({ mode: 'spare', fixedMin: 15, type: 'Esteira inclinada', days: null, ...(L.currentCycle(S)?.cardio || {}), ...(S.settings.cardio || {}) });
const durMin = (s) => (s.start && s.end ? (s.end - s.start) / 60000 : null);
function avgWorkoutMin(label) {
  const ds = S.sessions.filter(s => !s.imported && (!label || s.dayLabel === label)).map(durMin).filter(d => d && d >= 15 && d <= 150);
  const last = ds.slice(-12);
  return last.length >= 3 ? Math.round(last.reduce((a, b) => a + b, 0) / last.length) : null;
}
// Cardio fixo de um treino: ajuste da pessoa (Ajustes) > planilha por dia > dias da planilha > todo treino
function cardioForWorkout(label) {
  const c = cardioCfg();
  const own = label && c.byWorkout ? c.byWorkout[label] : null;
  if (own) return own.min > 0 ? { min: own.min, type: own.type || c.type } : null;
  const pd = label ? L.currentCycle(S)?.days.find(d => d.label === label) : null;
  const wd = pd?.weekday ?? new Date().getDay();
  if (c.perDay) { const p = c.perDay[wd]; return p ? { min: p.min, type: p.type } : null; }
  if (c.days && !c.days.includes(wd)) return null;
  return { min: c.fixedMin, type: c.type };
}
// minutes: duração prevista (início) ou já decorrida (fim do treino)
function cardioSuggest(minutes, label) {
  const c = cardioCfg();
  if (c.mode === 'off') return null;
  if (c.mode === 'fixed') {
    // o cardio acompanha o treino (o dia dele na planilha), mesmo se a pessoa treina em outros dias
    const sp = cardioForWorkout(label);
    return sp ? { ...sp, why: c.days || c.byWorkout ? 'cardio fixo deste treino' : 'cardio fixo' } : null;
  }
  const avg = avgWorkoutMin();
  if (!avg || minutes == null) return null;
  const spare = avg - minutes;
  if (spare < 8) return null;
  return { min: Math.min(30, Math.max(10, Math.floor(spare / 5) * 5)), type: c.type, why: `treino ~${Math.round(spare)} min mais curto que a sua média (${avg} min)` };
}

const APP_VERSION = 'v17';

// ---------------------------------------------------------------- RENDER
function render() {
  try { renderInner(); }
  catch (e) { console.error(e); if (window.showRecovery) window.showRecovery(e && e.stack || e); }
}
function renderInner() {
  if (view === 'workout' && S.active) { renderWorkout(); return; }
  view = 'tabs';
  if (tab === 'historico' || tab === 'peso') { progTab = tab === 'peso' ? 'peso' : 'treinos'; tab = 'progresso'; }
  const body = { hoje: renderHome, plano: renderPlan, progresso: renderProgress, ajustes: renderSettings }[tab]();
  app.innerHTML = `<main class="page">${body}</main>
  <nav class="tabbar">
    ${[['hoje', 'home', 'Hoje'], ['plano', 'list', 'Plano'], ['progresso', 'chart', 'Progresso'], ['ajustes', 'gear', 'Ajustes']]
      .map(([k, i, t]) => `<button class="${tab === k ? 'on' : ''}" data-act="tab" data-v="${k}">${ic(i)}${t}</button>`).join('')}
  </nav>`;
}

// ---------- HOJE
function renderHome() {
  const cycle = L.currentCycle(S);
  if (!cycle) {
    return `<div><div class="eyebrow">Treino</div><h1>Vamos começar</h1></div>
    <div class="card stack"><p class="muted">Conecte o app à sua planilha para importar o plano, o histórico e o peso.</p>
    <button class="btn primary big" data-act="paste-cfg">Colar link de configuração</button>
    <button class="btn ghost wide" data-act="tab" data-v="ajustes">Configurar manualmente</button></div>`;
  }
  const week = L.cycleWeek(S, cycle);
  const sug = L.suggestDay(S, cycle, week);
  const ws = L.weightStats(S, cycle);
  const today = L.todayISO();
  const todayW = S.weights.find(w => w.date === today);
  const now = new Date();
  const hr = now.getHours();
  const hello = hr < 12 ? 'Bom dia' : hr < 18 ? 'Boa tarde' : 'Boa noite';
  const dateTxt = now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'short' }).replace('.', '');
  const over = week > cycle.weeks;

  let html = `<header class="top"><div><div class="eyebrow">${esc(dateTxt.charAt(0).toUpperCase() + dateTxt.slice(1))}</div><h1>${hello}</h1></div>
    <div class="weekadj"><button data-act="week" data-v="-1" aria-label="Semana anterior">‹</button><span>Semana ${week} de ${cycle.weeks}</span><button data-act="week" data-v="1" aria-label="Próxima semana">›</button></div></header>`;

  // semana do calendário: um ponto por dia, cheio = treinou naquele dia
  const mon = L.mondayOf(today);
  const letters = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
  html += `<div class="dots">${letters.map((l, n) => {
    const iso = isoAdd(mon, n);
    const sess = S.sessions.find(x => x.date === iso && (x.end || x.imported) && x.cycleId === cycle.id);
    const lab = sess ? shortLabel(sess.dayLabel) : (iso === today && sug.day && !S.active ? shortLabel(sug.day.label) : '');
    return `<div class="d ${sess ? 'done' : ''} ${iso === today ? 'today' : ''}"><b>${esc(lab)}</b><i></i><span>${l}</span></div>`;
  }).join('')}</div>
  <div class="small muted">${sug.done.size} de ${cycle.days.length} treinos${sug.pending.length ? ` · falta ${sug.pending.map(d => esc(d.label)).join(', ')}` : ' · semana completa'}</div>`;

  if (S.active) {
    const c = ctx();
    html += `<button class="banner" data-act="resume"><span><b>${esc(c.day.label)}</b> em andamento desde ${L.fmtClock(c.session.start)}</span><span>Continuar ${ic('chevR', 'sm')}</span></button>`;
  }
  if (over) html += `<div class="card outline small">O ${esc(cycle.name)} terminou (${cycle.weeks} semanas). Monte o próximo ciclo na planilha; o app importa sozinho.</div>`;

  if (!S.active) {
    if (sug.day) {
      const d = sug.day, fx = fixedFor(cycle.id);
      html += `<div class="card hero">
        <div class="eyebrow">${esc(sug.reason)}</div>
        <h2 style="font-size:24px;margin:4px 0 2px">${esc(d.label)}</h2>
        <div class="small muted">${d.items.length} exercícios · ~${estMin(d)} min${L.isLightWeek(cycle, week) ? (L.weekPct(cycle, week) >= 1 ? ' · semana de adaptação' : ` · semana leve (${Math.round(L.weekPct(cycle, week) * 100)}%)`) : ''}</div>
        ${sug.note ? `<div class="small muted" style="margin-top:6px">${esc(sug.note)}</div>` : ''}
        ${(() => { const cs = cardioSuggest(avgWorkoutMin(d.label) ?? estMin(d), d.label); return cs ? `<div class="small" style="margin-top:6px">+ ${cs.min} min de cardio${cs.type ? ` (${esc(cs.type)})` : ''} · <span class="muted">${esc(cs.why)}</span></div>` : ''; })()}
        <ul class="list" style="margin:10px 0 4px">${d.items.map(it => {
          const k = fx[it.key] || it.key, kind = kindFor(it, k), s = L.suggest(S, it, k, cycle, week);
          return `<li style="padding:8px 0"><div class="main"><b style="font-size:14px">${it.group ? `<span class="tag">${esc(it.ord)}</span> ` : ''}${esc(exInfo(k, it.name).name)}</b></div><div class="side small">${it.sets}× · ${esc(kind === 'bw' ? it.repText : loadTxt(s, kind, it))}</div></li>`;
        }).join('')}</ul>
        <button class="btn primary big" data-act="start" data-v="${esc(d.id)}">Iniciar treino</button>${prefetchDay(d, cycle)}
      </div>`;
    } else {
      html += `<div class="card hero"><div class="eyebrow">Hoje</div><h2 style="font-size:22px;margin-top:4px">${esc(sug.reason)}</h2>
        ${sug.note ? `<div class="small muted" style="margin-top:6px">${esc(sug.note)}</div>` : ''}
        ${sug.later ? `<button class="btn big" data-act="start" data-v="${esc(sug.later.id)}">Adiantar ${esc(sug.later.label)}</button>` : ''}</div>`;
    }
  }

  // peso
  const band = cycle.weightMin != null ? `alvo ${L.fmtKg(cycle.weightMin)}–${L.fmtKg(cycle.weightMax)}` : '';
  html += `<div class="row gap" style="align-items:stretch">
    <div class="card metric"><div class="eyebrow">Peso hoje</div>
      ${todayW ? `<div class="v">${L.fmtKg(todayW.kg)} <small>kg</small></div><button class="link xs" data-act="edit-weight">editar</button>`
        : `<div class="wform"><input id="wIn" type="number" inputmode="decimal" step="0.05" placeholder="${ws.last ? L.fmtKg(ws.last.kg) : '72,0'}"><button class="btn primary" data-act="save-weight" aria-label="Salvar peso">${ic('check', 'sm')}</button></div>`}
    </div>
    <div class="card metric"><div class="eyebrow">Média 7 dias</div><div class="v">${ws.avg7 != null ? L.fmtKg(Math.round(ws.avg7 * 10) / 10) : '—'} <small>kg</small></div>
      <div class="xs muted">${ws.status ? esc(ws.status) : ''}${band ? ` · ${band}` : ''}</div></div>
  </div>`;

  if (!S.active) {
    html += `<details class="card"><summary class="row between"><h2>Outro treino</h2>${ic('down', 'chev')}</summary>
      <ul class="list">${cycle.days.map(d => `<li class="tap" data-act="start" data-v="${esc(d.id)}"><div class="main"><b>${esc(d.label)}</b><small>${d.items.length} exercícios · ~${estMin(d)} min</small></div><div class="side">${sug.done.has(d.id) ? `<span class="state">${ic('check', 'sm')} feito</span>` : ic('chevR', 'sm dim')}</div></li>`).join('')}
      <li class="tap" data-act="manual"><div class="main"><b>Lançar treino não registrado</b><small>Para quando o app não estava aberto</small></div>${ic('edit', 'sm dim')}</li></ul></details>`;
  }
  if (cycle.rules?.length) {
    html += `<details class="card"><summary class="row between"><h2>Regras do ${esc(cycle.name)}</h2>${ic('down', 'chev')}</summary><ol class="rules">${cycle.rules.map(r => `<li>${esc(r.replace(/^\d+\.\s*/, ''))}</li>`).join('')}</ol></details>`;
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

// ---------- TREINO (modo foco: um exercício por tela)
function nextUp(A, session, cycle, day) {
  const idx = A.cur;
  let i = idx;
  if (A.finished[idx]) i = A.order.find(j => !A.finished[j]);
  if (i == null) return null;
  const it = day.items[i], k = itemKey(A, day, i), kind = kindFor(it, k);
  const n = setsFor(session, i).length + 1;
  const s = L.suggest(S, it, k, cycle, session.week, session.id);
  const inp = A.inputs[i];
  const load = inp?.load ?? s.load, reps = inp?.reps ?? s.reps ?? it.repMax;
  const val = kind === 'time' ? `${inp?.secs ?? s.secs}s` : `${kind === 'load' && load != null ? L.fmtKg(load) + ' kg × ' : ''}${reps ?? ''}`;
  return { i, name: exInfo(k, it.name).name, n, of: it.sets, val, same: i === idx };
}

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
  const sel = A.eff && A.eff.idx === idx && A.eff.n === n ? A.eff.v : target.idx;
  const setup = S.exSettings[key]?.setup;
  const pain = L.lastPain(S, key);
  const swappedName = key !== item.key ? exInfo(item.key, item.name).name : null;
  const isFixed = key !== item.key && fixedFor(cycle.id)[item.key] === key;
  const totalSets = day.items.reduce((a, it) => a + it.sets, 0);
  const pos = A.order.indexOf(idx) + 1;

  const top = `<header class="wtop"><button class="iconbtn" data-act="minimize" aria-label="Voltar ao início">${ic('down')}</button>
      <b id="elapsed">0:00</b><span>termina <span id="eta">–</span></span></header>
    <div class="pbar"><i style="width:${Math.min(100, (session.sets.length / Math.max(1, totalSets)) * 100)}%"></i></div>`;
  const actbar = `<nav class="actbar">
      <button data-act="swap">${ic('swap')}Trocar</button>
      <button data-act="postpone">${ic('later')}Depois</button>
      <button data-act="queue">${ic('queue')}Fila · ${pos}/${A.order.length}</button></nav>`;
  const alertHtml = A.alert && A.alert.idx === idx ? `<div class="alert">${esc(A.alert.text)}${A.alert.reduceTo ? `<div class="row"><button class="btn small" data-act="reduce">Usar ${L.fmtKg(A.alert.reduceTo)} kg</button></div>` : ''}<button class="x" data-act="dismiss-alert" aria-label="Fechar">${ic('x', 'sm')}</button></div>` : '';

  // descanso em tela cheia
  if (A.rest && !A.restMin) {
    const nx = nextUp(A, session, cycle, day);
    app.innerHTML = `<div class="workout">${top}
      <div class="restview">
        <div class="row between" style="width:100%"><span class="eyebrow">Descanso</span><span class="eyebrow">${L.fmtDur(A.rest.min)}${A.rest.max !== A.rest.min ? '–' + L.fmtDur(A.rest.max) : ''}</span></div>
        <div class="ring" id="ring"><svg viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="46"/><circle class="fg" id="ringFg" cx="50" cy="50" r="46" stroke-dasharray="289" stroke-dashoffset="289"/></svg>
          <div class="in"><div class="t" id="restTime">0:00</div><div class="s" id="restLbl"></div></div></div>
        ${alertHtml}
        ${nx ? `<div class="card nextcard" data-act="rest-min"><div class="eyebrow">A seguir</div><div style="font-weight:500;margin-top:2px">${esc(nx.name)} · série ${nx.n} de ${nx.of}</div><div class="small muted">${esc(nx.val)} · toque para ajustar</div></div>` : ''}
        <div class="row gap" style="width:100%;margin-top:auto"><button class="btn big" data-act="rest-add">+30 s</button><button class="btn big" data-act="rest-skip">Encerrar</button></div>
      </div></div>`;
    tick();
    return;
  }

  // trocas repetidas: sugere ajustar o plano
  let swapHint = '';
  if (!finished && !done.length && !isFixed) {
    const origName = exInfo(item.key, item.name).name;
    if (key !== item.key) {
      const p = L.swapPattern(S, item.key, session.id, key);
      if (p && p.sub === key) swapHint = `<div class="alert soft">${p.streak ? '2ª vez seguida' : `${p.times}ª vez nas últimas ${p.of}`} trocando ${esc(origName)}. Usar ${esc(info.name)} sempre?<div class="row"><button class="btn small" data-act="fix-swap" data-v="${esc(key)}">Fixar troca</button></div></div>`;
    } else {
      const p = L.swapPattern(S, item.key, session.id);
      if (p) swapHint = `<div class="alert soft">Você trocou ${esc(origName)} por ${esc(exInfo(p.sub).name)} ${p.streak ? 'nas 2 últimas vezes' : `em ${p.times} das últimas ${p.of}`}.<div class="row gap"><button class="btn small" data-act="swap-to" data-v="${esc(p.sub)}">Usar hoje</button><button class="btn small" data-act="fix-swap" data-v="${esc(p.sub)}">Fixar no plano</button></div></div>`;
    }
  }

  let entry = '';
  if (showEntry) {
    const numCard = (field, val, step, unit) => `<div class="num"><small>${unit}</small>
      <input data-f="${field}" type="number" inputmode="decimal" step="${step}" value="${val ?? ''}" placeholder="–">
      <div class="pm"><button data-act="step" data-f="${field}" data-v="${-step}" aria-label="Menos">${ic('minus', 'sm')}</button><button data-act="step" data-f="${field}" data-v="${step}" aria-label="Mais">${ic('plus', 'sm')}</button></div></div>`;
    const running = A.watch && A.watch.idx === idx;
    const watch = kind !== 'time' ? '' : running
      ? `<div class="watch on" id="watchBox"><div class="watch-time" id="watchTime">0:00</div><div class="small muted" id="watchLbl">alvo ${esc(item.repText)}</div>
         <button class="btn big primary" data-act="watch-stop">${ic('stop', 'fill sm')} Parar e registrar</button></div>`
      : `<button class="btn big primary" data-act="watch-start">${ic('play', 'fill sm')} Iniciar cronômetro</button>`;
    entry = `${watch}
      <div class="nums entry">
        ${kind === 'load' ? numCard('load', inp.load, inc, 'kg') : ''}
        ${kind === 'time' ? numCard('secs', inp.secs, 5, 'segundos') : numCard('reps', inp.reps, 1, 'reps')}
      </div>
      <div class="sugline">Sugerido <b>${kind === 'time' ? `${sug.secs}s` : kind === 'bw' ? `${esc(item.repText)} reps` : sug.load != null ? `${L.fmtKg(sug.load)} kg` : '—'}</b> · ${esc(sug.reason)}</div>
      <div class="effs">${L.EFFORTS.map((e, i) => `<button class="${i === sel ? 'on' : ''}" data-act="eff" data-v="${i}">${e.label}<small>${e.hint}</small></button>`).join('')}</div>
      <div class="xs muted center">${esc(target.text)}</div>
      ${running ? '' : `<button class="btn primary big" data-act="log" data-v="${sel}">Registrar série ${n}</button>`}`;
  }

  let after = '';
  if (finished) {
    const next = A.order.find(i => !A.finished[i]);
    after = `<div class="done-box"><div class="row gap">${ic('check')}<b>${esc(info.name)} concluído</b></div>
      ${info.knee && session.pain[key] == null ? `<div class="small muted" style="margin-top:10px">Dor no joelho (0–10)?</div><div class="painrow">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(v => `<button data-act="pain" data-v="${v}">${v}</button>`).join('')}</div>` : ''}
      ${session.pain[key] != null ? `<div class="small ${session.pain[key] > 3 ? 'danger' : 'muted'}" style="margin-top:8px">Dor: ${session.pain[key]}/10${session.pain[key] > 3 && key === 'hack' ? ' · regra do plano: na próxima, troque por Leg Press' : ''}</div>` : ''}
      ${next == null ? cardioBox(session) : ''}
      ${next != null ? `<button class="btn primary big" data-act="goto" data-v="${next}">Próximo: ${esc(exInfo(itemKey(A, day, next), day.items[next].name).name)}</button>` : `<button class="btn primary big" data-act="finish">Finalizar treino</button>`}
      ${!A.extra?.[idx] ? `<button class="btn ghost wide" style="margin-top:8px" data-act="extra">${ic('plus', 'sm')} Série extra</button>` : ''}</div>`;
  }

  const restBar = A.rest ? `<button class="restbar" data-act="rest-max"><span class="muted">Descanso</span><b id="restTime">0:00</b><span class="small" id="restLbl"></span></button>` : '';

  app.innerHTML = `<div class="workout">${top}
    ${restBar}
    <div class="exhead" data-act="ex-info" data-v="${esc(key)}">${exImg(key, 'thumb')}<div style="min-width:0">
      <div class="eyebrow">${pos} de ${A.order.length} · ${finished && !A.extra?.[idx] ? 'concluído' : `série ${n}${n > item.sets ? ' extra' : ` de ${item.sets}`}`}</div>
      <h2>${esc(info.name)}</h2>
      <div class="small muted">${esc(item.repText)}${kind === 'time' ? '' : ' reps'} · descanso ${esc(item.restText)}</div></div></div>
    ${(() => { const m = groupOf(day, idx); if (!m) return ''; const nx = m[m.indexOf(idx) + 1]; return `<div class="note"><b>Bi-set ${esc(item.ord)}</b> · ${m.map(j => esc(exInfo(itemKey(A, day, j), day.items[j].name).name)).join(' + ')}. ${nx != null ? `Sem descanso: depois desta série, vá direto para ${esc(exInfo(itemKey(A, day, nx), day.items[nx].name).name)}.` : 'Depois desta série, descanse.'}</div>`; })()}
    ${swappedName ? `<div class="note">No lugar de ${esc(swappedName)}${isFixed ? ' (troca fixa)' : ''}</div>` : ''}
    ${item.note && !swappedName ? `<div class="note">${esc(item.note)}</div>` : ''}
    ${item.alts?.length && !swappedName ? `<div class="small muted" style="margin-top:4px">Variação: ${item.alts.map(x => esc(exInfo(x.key, x.name).name)).join(' ou ')} (em Trocar)</div>` : ''}
    ${setup ? `<div class="note">Ajuste: ${esc(setup)}</div>` : ''}
    ${sug.warn ? `<div class="alert soft">${esc(sug.warn)}</div>` : ''}
    ${info.knee && pain != null && pain > 3 ? `<div class="alert">Na última vez a dor no joelho foi ${pain}/10. ${key === 'hack' ? 'Regra do plano: troque por Leg Press.' : 'Use só a amplitude sem dor.'}${key === 'hack' ? '<div class="row"><button class="btn small" data-act="swap-to" data-v="leg_press">Trocar por Leg Press</button></div>' : ''}</div>` : ''}
    ${swapHint}
    ${alertHtml}
    ${done.length ? `<div class="chips">${done.map(s => `<span class="chip">${s.i} · <b>${kind === 'time' ? `${s.secs}s` : `${s.load != null ? L.fmtKg(s.load) + '×' : ''}${s.reps}`}</b><em>${s.effort != null ? L.EFFORTS[s.effort].label : ''}</em><button data-act="undo" data-v="${s.i}" aria-label="Apagar série ${s.i}">${ic('x', 'sm')}</button></span>`).join('')}</div>` : ''}
    ${entry}
    ${after}
  </div>${actbar}`;
  tick();
}

function queueModal() {
  const { A, session, day } = ctx();
  openModal(`<h2>Ordem do treino</h2>
    <ul class="list">${A.order.map(i => {
      const it = day.items[i], k = itemKey(A, day, i), c = setsFor(session, i).length;
      const st = A.finished[i] ? ic('check', 'sm') : i === A.cur ? ic('chevR', 'sm') : A.postponed[i] ? ic('later', 'sm dim') : ic('circle', 'sm dim');
      return `<li class="tap" data-act="goto" data-v="${i}">${st}<div class="main"><b style="${i === A.cur ? '' : A.finished[i] ? 'color:var(--muted)' : ''}">${esc(exInfo(k, it.name).name)}</b>${k !== it.key ? '<small>troca</small>' : ''}</div><div class="side small muted">${A.postponed[i] && !A.finished[i] && !c ? 'depois' : `${c}/${it.sets}`}</div></li>`;
    }).join('')}</ul>
    ${!A.finished[A.cur] ? `<button class="btn ghost wide" style="margin-top:12px" data-act="finish-ex">Encerrar exercício atual</button>` : ''}
    <button class="btn primary big" data-act="finish">Finalizar treino</button>`);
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
    const wt = document.getElementById('watchTime'), wl = document.getElementById('watchLbl');
    const it = day.items[A.watch.idx];
    const tmin = it.repMin || 0, tmax = it.repMax || tmin;
    if (wt) {
      wt.textContent = L.fmtDur(e);
      if (e < tmin) wl.textContent = `faltam ${L.fmtDur(tmin - e)} para o mínimo (${tmin}s)`;
      else if (e < tmax) wl.textContent = `mínimo atingido · máximo ${tmax}s`;
      else wl.textContent = `alvo máximo atingido (${tmax}s)`;
    }
    if (tmin && e >= tmin && !A.watch.b1) { A.watch.b1 = true; beep(1); persist(); }
    if (tmax > tmin && e >= tmax && !A.watch.b2) { A.watch.b2 = true; beep(2); persist(); }
  }
  if (A.rest) {
    const e = (now - A.rest.start) / 1000;
    const t = document.getElementById('restTime'), lbl = document.getElementById('restLbl');
    if (t) {
      t.textContent = L.fmtDur(e);
      if (e < A.rest.min) lbl.textContent = `pode ir em ${L.fmtDur(A.rest.min - e)}`;
      else if (e < A.rest.max) lbl.textContent = 'pode ir';
      else lbl.textContent = `+${L.fmtDur(e - A.rest.max)} acima do máximo`;
      const fg = document.getElementById('ringFg');
      if (fg) { fg.setAttribute('stroke-dashoffset', String(289 * (1 - Math.min(1, e / Math.max(1, A.rest.max))))); document.getElementById('ring').classList.toggle('over', e >= A.rest.max + 30); }
    }
    if (e >= A.rest.min && !A.rest.b1) { A.rest.b1 = true; beep(1); persist(); }
    if (e >= A.rest.max && A.rest.max > A.rest.min && !A.rest.b2) { A.rest.b2 = true; beep(2); persist(); }
  }
}
setInterval(tick, 250);

// ---------- PLANO
function renderPlan() {
  const cycle = L.currentCycle(S);
  if (!cycle) return `<h1>Plano</h1><div class="card muted">Conecte a planilha em Ajustes para ver o plano.</div>`;
  const week = L.cycleWeek(S, cycle);
  const fx = fixedFor(cycle.id);
  const sug = L.suggestDay(S, cycle, week);
  const weekSess = L.sessionsInWeek(S, cycle, week).filter(s => s.end || s.imported);
  // fim real do ciclo, contando o ajuste de semana (semanas puladas empurram o fim)
  const end = cycle.start ? L.fmtDateBR(isoAdd(L.mondayOf(cycle.start), (cycle.weeks - L.weekOffsetFor(S, cycle)) * 7 - 1)) : '';
  let html = `<div><div class="eyebrow">${esc(cycle.name)}${cycle.start ? ` · ${L.fmtDateBR(cycle.start)} a ${end}` : ''} · semana ${week} de ${cycle.weeks}</div><h1>Plano</h1></div>`;
  if (L.isLightWeek(cycle, week)) html += `<div class="small muted">Semana leve: ${Math.round(L.weekPct(cycle, week) * 100)}% da carga, sobrando reps.</div>`;
  for (const d of cycle.days) {
    const ds = weekSess.find(s => s.dayId === d.id);
    const isNext = !S.active && sug.day?.id === d.id;
    const state = ds ? `<span class="state">${ic('check', 'sm')} ${L.WD_SHORT[new Date(ds.date + 'T12:00:00').getDay()].toLowerCase()}</span>` : isNext ? '<span class="state next">próximo</span>' : '<span class="state">pendente</span>';
    html += `<details class="card plan-day ${isNext ? 'next' : ''}"${isNext ? ' open' : ''}><summary class="plan-head"><div><h2>${esc(d.label)}</h2><div class="xs muted">${d.items.length} exercícios · ~${estMin(d)} min</div></div><div class="row gap">${state}${ic('down', 'chev sm')}</div></summary>
      <ul class="list">${d.items.map(it => {
        const k = fx[it.key] || it.key, s = L.suggest(S, it, k, cycle, week), kind = kindFor(it, k);
        return `<li class="tap" data-act="ex-info" data-v="${esc(k)}" data-d="${esc(d.label)}" data-i="${esc(it.key)}">${exImg(k, 'thumb')}<div class="main"><b>${esc(exInfo(k, it.name).name)}</b>
          <small>${it.group ? `Bi-set ${esc(it.ord)} · ` : ''}${it.sets} × ${esc(it.repText)}${kind === 'time' ? '' : ' reps'} · descanso ${esc(it.restText)}</small>
          ${fx[it.key] ? `<small>Troca fixa no lugar de ${esc(exInfo(it.key, it.name).name)} · <button class="link xs" data-act="unfix-swap" data-v="${esc(it.key)}">desfazer</button></small>` : ''}
          ${it.note ? `<small>${esc(it.note)}</small>` : ''}
          ${it.alts?.length ? `<small>Variação: ${it.alts.map(v => esc(exInfo(v.key, v.name).name)).join(' ou ')}</small>` : ''}</div>
          <div class="side">${esc(kind === 'bw' ? '—' : loadTxt(s, kind, it))}</div></li>`;
      }).join('')}</ul>
      ${d.hidden?.length ? `<div class="xs muted" style="padding:4px 2px 8px">Tirados do seu plano: ${d.hidden.map(h => `${esc(exInfo(h.key, h.name).name)} <button class="link xs" data-act="plan-unhide" data-d="${esc(d.label)}" data-i="${esc(h.key)}">voltar</button>`).join(' · ')}</div>` : ''}
      ${S.active ? '' : `<div class="row gap" style="margin-top:10px"><button class="btn ${isNext ? 'primary' : ''}" style="flex:1" data-act="start" data-v="${esc(d.id)}">Iniciar</button><button class="btn ghost" style="flex:1" data-act="manual" data-v="${esc(d.id)}">Lançar feito</button></div>`}
    </details>`;
  }
  return html + `<p class="xs muted center">Carga = sugestão para a semana ${week}. Para mudar o plano, edite a aba ${esc(cycle.name)} na planilha.</p>`;
}

// ---------- PROGRESSO (cargas, peso, treinos)
function renderProgress() {
  let html = `<h1>Progresso</h1>
    <div class="seg">${[['cargas', 'Cargas'], ['peso', 'Peso'], ['treinos', 'Treinos']].map(([k, t]) => `<button class="${progTab === k ? 'on' : ''}" data-act="prog" data-v="${k}">${t}</button>`).join('')}</div>`;
  if (progTab === 'peso') return html + progWeight();
  if (progTab === 'treinos') return html + progSessions();
  return html + progLoads();
}

function progLoads() {
  const keys = new Map();
  for (const s of S.sessions) for (const x of s.sets) if (!keys.has(x.key)) keys.set(x.key, exInfo(x.key, x.name).name);
  const sorted = [...keys.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  if (!sorted.length) return `<div class="card muted small">Registre treinos para ver a evolução das cargas.</div>`;
  if (!histKey || !keys.has(histKey)) {
    const count = new Map();
    for (const s of S.sessions) for (const k of new Set(s.sets.map(x => x.key))) count.set(k, (count.get(k) || 0) + 1);
    histKey = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }
  const hist = L.exerciseHistory(S, histKey).slice().reverse();
  const pts = hist.map(h => ({ x: h.session.date, y: L.workingLoad(h.sets) })).filter(p => p.y != null);
  const pts2 = hist.map(h => ({ x: h.session.date, y: Math.max(...h.sets.map(s => L.e1rm(s.load, s.reps) || 0)) })).filter(p => p.y > 0);
  const cur = pts.length ? pts[pts.length - 1].y : null;
  const cycle = L.currentCycle(S);
  const first = cycle ? pts.find(p => p.x >= cycle.start) : null;
  const delta = cur != null && first ? Math.round((cur - first.y) * 100) / 100 : null;
  return `<div class="card">
    <select id="histSel">${sorted.map(([k, n]) => `<option value="${esc(k)}" ${k === histKey ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
    <div class="metric" style="margin-top:12px"><div class="eyebrow">Carga de trabalho atual</div><div class="v">${cur != null ? L.fmtKg(cur) : '—'} <small>kg${delta ? ` · ${delta > 0 ? '+' : ''}${L.fmtKg(delta)} no ciclo` : ''}</small></div></div>
    ${pts.length > 1 ? lineChart([{ pts, cls: 'l1' }, { pts: pts2, cls: 'l2' }]) + `<div class="legend"><span><i></i>carga de trabalho</span><span><i class="l2"></i>1RM estimado</span></div>` : '<p class="small muted">Poucos registros para o gráfico.</p>'}
  </div>
  <div class="card"><h3 style="margin-top:0">Últimas vezes</h3><ul class="list">${hist.slice().reverse().slice(0, 12).map(h => `<li><div class="main"><b style="font-size:14px">${L.fmtDateBR(h.session.date)}</b><small>${esc(h.session.dayLabel)}</small></div><div class="side small">${h.sets.map(s => s.secs != null ? s.secs + 's' : `${s.load != null ? L.fmtKg(s.load) : 'pc'}×${s.reps}`).join(' · ')}</div></li>`).join('')}</ul></div>`;
}

function progWeight() {
  const cycle = L.currentCycle(S);
  const ws = L.weightStats(S, cycle);
  const pts = ws.ws.map(w => ({ x: w.date, y: w.kg }));
  const avg = ws.ws.map(w => {
    const from = isoAdd(w.date, -7);
    const win = ws.ws.filter(v => v.date > from && v.date <= w.date);
    return { x: w.date, y: win.reduce((a, v) => a + v.kg, 0) / win.length };
  });
  const band = cycle?.weightMin != null ? [cycle.weightMin, cycle.weightMax] : null;
  return `<div class="card"><div class="eyebrow">Registrar peso</div>
    <div class="row gap" style="margin-top:8px"><input id="wDate" type="date" value="${L.todayISO()}" style="flex:1.3"><input id="wIn" type="number" inputmode="decimal" step="0.05" placeholder="kg" style="flex:1"><button class="btn primary" data-act="save-weight">Salvar</button></div>
    ${cycle?.protMin ? `<div class="xs muted" style="margin-top:8px">Plano: ${L.fmtKg(cycle.weightMin)}–${L.fmtKg(cycle.weightMax)} kg · proteína ${cycle.protMin}–${cycle.protMax} g/dia</div>` : ''}</div>
  <div class="row gap">
    <div class="card metric"><div class="eyebrow">Último</div><div class="v">${ws.last ? L.fmtKg(ws.last.kg) : '—'} <small>kg</small></div></div>
    <div class="card metric"><div class="eyebrow">Média 7 dias</div><div class="v">${ws.avg7 != null ? L.fmtKg(Math.round(ws.avg7 * 10) / 10) : '—'} <small>${ws.status ? esc(ws.status) : 'kg'}</small></div></div>
  </div>
  <div class="card"><div class="eyebrow">Evolução</div>
    ${pts.length > 1 ? lineChart([{ pts, cls: 'l2' }, { pts: avg, cls: 'l1', noDots: true }], { band }) + `<div class="legend"><span><i class="l2"></i>pesagens</span><span><i></i>média 7 dias</span>${band ? '<span><i class="band"></i>faixa alvo</span>' : ''}</div>` : '<p class="small muted">Registre alguns dias para ver o gráfico.</p>'}</div>
  <div class="card"><ul class="list">${[...ws.ws].reverse().slice(0, 40).map(w => `<li><div class="main"><b style="font-size:14px">${L.fmtDateBR(w.date)}/${w.date.slice(2, 4)}</b></div><div class="side">${L.fmtKg(w.kg)} kg</div><button class="dim" data-act="del-weight" data-v="${w.date}" aria-label="Apagar">${ic('x', 'sm')}</button></li>`).join('')}</ul></div>`;
}

function progSessions() {
  const sessions = [...S.sessions].filter(s => s.end || s.imported).sort((a, b) => b.date.localeCompare(a.date) || (b.start || 0) - (a.start || 0));
  const today = L.todayISO();
  const mon = L.mondayOf(today);
  const thisWeek = sessions.filter(s => s.date >= mon && s.date <= today);
  const mins = thisWeek.reduce((a, s) => a + (s.start && s.end ? (s.end - s.start) / 60000 : 0), 0);
  const prs = thisWeek.reduce((a, s) => a + L.prsInSession(S, s).length, 0);
  const dates = new Set(sessions.map(s => s.date));
  const wdates = new Set(S.weights.map(w => w.date));
  let grid = '';
  for (let w = 7; w >= 0; w--) {
    const start = isoAdd(mon, -w * 7);
    let cells = '';
    for (let d = 0; d < 7; d++) {
      const iso = isoAdd(start, d);
      cells += `<i class="${dates.has(iso) ? 'on' : wdates.has(iso) ? 'w' : ''} ${iso > today ? 'fut' : ''}"></i>`;
    }
    grid += `<div class="hrow"><small>${L.fmtDateBR(start)}</small>${cells}</div>`;
  }
  return `<div class="card"><div class="eyebrow">Esta semana</div>
      <div class="stats" style="margin-bottom:0"><div><b>${thisWeek.length}</b><small>treinos</small></div><div><b>${Math.floor(mins / 60)}h${String(Math.round(mins % 60)).padStart(2, '0')}</b><small>tempo</small></div><div><b>${prs}</b><small>recordes</small></div></div></div>
    <div class="card"><div class="eyebrow">Presença · 8 semanas</div><div class="heat">${grid}</div><div class="legend"><span><i style="height:8px;width:8px;border-radius:2px"></i>treino</span><span><i class="band" style="width:8px;border-radius:2px"></i>só peso</span></div></div>
    <div class="card"><ul class="list">${sessions.slice(0, 60).map(s => {
      const dur = s.start && s.end ? Math.round((s.end - s.start) / 60000) + ' min' : '';
      return `<li class="tap" data-act="session" data-v="${esc(s.id)}"><div class="main"><b>${esc(s.dayLabel)}</b><small>${L.fmtDateBR(s.date)} · semana ${s.week ?? '–'}${s.manual ? ' · lançado depois' : ''}</small></div><div class="side">${s.start ? L.fmtClock(s.start) : ''}<small>${dur}</small></div></li>`;
    }).join('')}</ul></div>`;
}

function lineChart(series, opts = {}) {
  const W = 340, H = 150, P = 28;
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
    if (!s.noDots) svg += s.pts.map(p => `<circle class="${s.cls}" cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="2.2"/>`).join('');
  }
  return svg + '</svg>';
}

// ---------- AJUSTES
function cardioCard() {
  const c = cardioCfg(), avg = avgWorkoutMin(), cyc = L.currentCycle(S);
  const opt = (v, t) => `<option value="${v}"${c.mode === v ? ' selected' : ''}>${t}</option>`;
  return `<div class="card"><h2>Cardio</h2>
    <div class="xs muted" style="margin:4px 0 10px">${c.days ? `Depois dos treinos: ${(L.currentCycle(S)?.days || []).filter(d => c.days.includes(d.weekday)).map(d => shortLabel(d.label)).join(', ') || c.days.map(d => L.WD_SHORT[d].toLowerCase()).join(', ')}. ` : ''}${avg ? `Sua média de treino: ${avg} min.` : 'A média aparece depois de 3 treinos.'} No modo "quando sobrar tempo", o app sugere cardio nos treinos mais curtos que a média.</div>
    <select id="cdMode">${opt('spare', 'Quando sobrar tempo')}${opt('fixed', 'Fixo em todo treino')}${opt('off', 'Desligado')}</select>
    <div class="row gap" style="margin-top:8px"><label class="grow"><span class="xs muted">Minutos (fixo)</span><input id="cdMin" type="number" inputmode="numeric" value="${c.fixedMin}"></label>
      <label class="grow"><span class="xs muted">Tipo</span><input id="cdType" value="${esc(c.type)}"></label></div>
    ${c.mode === 'fixed' && cyc ? `<h3 style="margin-top:14px">Por treino</h3><div class="xs muted">0 minutos = sem cardio nesse treino.</div>
      ${cyc.days.map((d, i) => { const sp = cardioForWorkout(d.label) || { min: 0, type: c.type }; return `<div class="row gap" style="margin-top:8px;align-items:flex-end">
        <label style="flex:1.4;min-width:0"><span class="xs muted">${esc(d.label)}</span><input id="cdwT${i}" value="${esc(sp.type)}"></label>
        <label style="flex:.6;min-width:0"><span class="xs muted">min</span><input id="cdwM${i}" type="number" inputmode="numeric" value="${sp.min}"></label></div>`; }).join('')}` : ''}
    <button class="btn wide" style="margin-top:10px" data-act="save-cardio">Salvar cardio</button></div>`;
}

// Dias em que a pessoa vai à academia: os treinos do plano são distribuídos nesses dias, na ordem
let tdDraft = null;
function trainDaysCard() {
  const cycle = L.currentCycle(S);
  if (!cycle) return '';
  const saved = L.trainDaysFor(S);
  const planDays = [...new Set(cycle.days.filter(d => d.weekday != null).map(d => d.weekday))];
  const sel = tdDraft || saved || planDays;
  const order = [1, 2, 3, 4, 5, 6, 0];
  const sorted = order.filter(w => sel.includes(w));
  const prev = L.scheduledDays(S, cycle, sorted.length ? sorted : null);
  const n = cycle.days.length;
  const msg = sorted.length < n ? `${n} treinos para ${sorted.length} dias: os que não couberem saem na semana corrida.`
    : sorted.length > n ? `${sorted.length - n} dia(s) a mais que treinos: ficam livres.` : '';
  return `<div class="card"><h2>Dias de treino</h2>
    <div class="xs muted" style="margin:4px 0 10px">Marque os dias em que você vai à academia. O app coloca os treinos do plano nesses dias, na ordem, e o cardio acompanha o treino.${saved ? '' : ' Agora: os dias da planilha.'}</div>
    <div class="seg">${order.map(w => `<button class="${sel.includes(w) ? 'on' : ''}" data-act="td-toggle" data-v="${w}">${L.WD_SHORT[w]}</button>`).join('')}</div>
    <ul class="list" style="margin-top:8px">${prev.filter(d => d.weekday != null).map(d => `<li style="padding:6px 0"><div class="main small">${esc(d.label)}</div><div class="side small">${L.WD_SHORT[d.weekday].toLowerCase()}</div></li>`).join('')}</ul>
    ${msg ? `<div class="xs muted" style="margin-top:6px">${msg}</div>` : ''}
    <div class="row gap" style="margin-top:10px"><button class="btn grow" data-act="save-days"${tdDraft ? '' : ' disabled'}>Salvar dias</button>${saved ? '<button class="btn ghost" data-act="reset-days">Usar os da planilha</button>' : ''}</div></div>`;
}

// Lembrete de treino pela agenda do celular (funciona com o app fechado e sem servidor de push).
// Um evento semanal por dia de treino, com alarme, até o fim do ciclo.
const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
function reminderPlan() {
  const cycle = L.currentCycle(S);
  if (!cycle) return null;
  const r = { time: '18:00', before: 15, ...(S.settings.reminder || {}) };
  const days = L.scheduledDays(S, cycle).filter(d => d.weekday != null);
  const end = isoAdd(cycle.start, cycle.weeks * 7 - 1);
  const from = L.todayISO() > cycle.start ? L.todayISO() : cycle.start;
  const first = (wd) => { for (let i = 0; i < 7; i++) { const d = isoAdd(from, i); if (new Date(d + 'T12:00:00').getDay() === wd) return d; } };
  return { cycle, r, days, end, first };
}
function icsText() {
  const p = reminderPlan();
  const e = (s) => String(s).replace(/\\/g, '\\\\').replace(/[,;]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
  const hm = p.r.time.replace(':', '') + '00';
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const ev = p.days.map(d => {
    const start = p.first(d.weekday);
    if (!start || start > p.end) return '';
    const endT = String(Math.min(23, +p.r.time.slice(0, 2) + 1)).padStart(2, '0') + p.r.time.slice(3, 5) + '00';
    return ['BEGIN:VEVENT', `UID:treino-${p.cycle.id}-${d.weekday}@treino-app`, `DTSTAMP:${stamp}`,
      `DTSTART:${start.replace(/-/g, '')}T${hm}`, `DTEND:${start.replace(/-/g, '')}T${endT}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${BYDAY[d.weekday]};UNTIL=${p.end.replace(/-/g, '')}T235959`,
      `SUMMARY:${e('Treino: ' + d.label)}`, `DESCRIPTION:${e(d.items.length + ' exercícios. Abra o app Treino.')}`,
      `URL:${location.origin + location.pathname}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${e('Treino: ' + d.label)}`, `TRIGGER:-PT${p.r.before}M`, 'END:VALARM', 'END:VEVENT'].join('\r\n');
  }).filter(Boolean);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Treino//PT', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n') + '\r\n';
}
function googleCalUrl() {
  const p = reminderPlan();
  const ds = p.days.map(d => p.first(d.weekday)).filter(Boolean).sort();
  const hm = p.r.time.replace(':', '') + '00';
  const endH = String(Math.min(23, +p.r.time.slice(0, 2) + 1)).padStart(2, '0') + p.r.time.slice(3, 5) + '00';
  const q = new URLSearchParams({ action: 'TEMPLATE', text: 'Treino',
    dates: `${ds[0].replace(/-/g, '')}T${hm}/${ds[0].replace(/-/g, '')}T${endH}`,
    recur: `RRULE:FREQ=WEEKLY;BYDAY=${[...new Set(p.days.map(d => BYDAY[d.weekday]))].join(',')};UNTIL=${p.end.replace(/-/g, '')}T235959`,
    details: p.days.map(d => `${L.WD_SHORT[d.weekday]}: ${d.label}`).join('\n') + '\n\nAbra o app Treino.' });
  return 'https://calendar.google.com/calendar/render?' + q.toString();
}
function reminderCard() {
  const p = reminderPlan();
  if (!p || !p.days.length) return '';
  const opt = (v, t) => `<option value="${v}"${+p.r.before === v ? ' selected' : ''}>${t}</option>`;
  return `<div class="card"><h2>Lembrete de treino</h2>
    <div class="xs muted" style="margin:4px 0 10px">Cria lembretes na agenda do celular nos seus dias de treino (${p.days.map(d => L.WD_SHORT[d.weekday].toLowerCase()).join(', ')}) até o fim do ciclo, em ${L.fmtDateBR(p.end)}. Funciona com o app fechado. Mudou os dias ou o horário? Apague os antigos na agenda e crie de novo.</div>
    <div class="row gap"><label class="grow"><span class="xs muted">Horário do treino</span><input id="rmTime" type="time" value="${esc(p.r.time)}"></label>
      <label class="grow"><span class="xs muted">Avisar</span><select id="rmBefore">${opt(0, 'Na hora')}${opt(15, '15 min antes')}${opt(30, '30 min antes')}${opt(60, '1 h antes')}</select></label></div>
    <button class="btn wide primary" style="margin-top:10px" data-act="rem-ics">Adicionar à agenda (iPhone)</button>
    <button class="btn wide" style="margin-top:8px" data-act="rem-google">Adicionar ao Google Agenda (Android)</button></div>`;
}

// testes em casa: a sugestão vai direto para quem desenvolve (folha de compartilhar do iPhone)
function feedbackCard() {
  return `<div class="card"><h2>Sugestões e problemas</h2>
    <div class="xs muted" style="margin:4px 0 10px">Achou algo estranho ou teve uma ideia? Escreva aqui e envie pelo WhatsApp ou e-mail.</div>
    <textarea id="fbText" rows="3" placeholder="Ex.: na tela de descanso, queria ver o peso da próxima série"></textarea>
    <button class="btn wide" style="margin-top:10px" data-act="send-feedback">Enviar sugestão</button></div>`;
}

function renderSettings() {
  const st = S.settings;
  const cycles = S.plan.cycles;
  const cycle = L.currentCycle(S);
  const keys = cycle ? [...new Set(cycle.days.flatMap(d => d.items.map(i => fixedFor(cycle.id)[i.key] || i.key)))] : [];
  const pend = S.dirty.sessions.length + S.dirty.weights.length;
  return `<h1>Ajustes</h1>
  <div class="card"><div class="row between"><h2>Planilha</h2><span class="tag ${st.syncUrl ? '' : ''}">${st.syncUrl ? (pend ? `${pend} pendente(s)` : 'sincronizada') : 'não conectada'}</span></div>
    <div class="xs muted" style="margin-top:6px">Último envio: ${st.lastSync ? new Date(st.lastSync).toLocaleString('pt-BR') : 'nunca'} · Última importação: ${st.lastPull ? new Date(st.lastPull).toLocaleString('pt-BR') : 'nunca'}</div>
    <div class="row gap wrap" style="margin-top:12px"><button class="btn" data-act="pull">Importar agora</button><button class="btn" data-act="push">Enviar agora</button><button class="btn ghost" data-act="paste-cfg">Colar link</button></div>
    <details style="margin-top:8px"><summary class="xs muted" style="cursor:pointer">Configuração manual</summary>
      <label>URL do Apps Script<input id="sUrl" type="url" value="${esc(st.syncUrl)}" placeholder="https://script.google.com/macros/s/.../exec"></label>
      <label>Token<div class="row gap"><input id="sTok" value="${esc(st.token)}" placeholder="gere e cole no Apps Script"><button class="btn" data-act="gen-token">Gerar</button><button class="btn" data-act="copy-token">Copiar</button></div></label>
      <button class="btn primary" data-act="save-sync">Salvar</button></details>
  </div>
  ${trainDaysCard()}
  ${reminderCard()}
  ${cardioCard()}
  ${feedbackCard()}
  ${cycles.length ? `<div class="card"><h2>Ciclo</h2>
    <select data-act="cycle-sel" style="margin-top:10px">${[{ id: '', name: 'Automático (pela data)' }, ...cycles].map(c => `<option value="${c.id}" ${(st.cycleId || '') === c.id ? 'selected' : ''}>${esc(c.name)}${c.start ? ' · início ' + L.fmtDateBR(c.start) : ''}</option>`).join('')}</select>
    <div class="xs muted" style="margin-top:8px">Semana atual: ${L.cycleWeek(S, cycle)} (ajuste ${L.weekOffsetFor(S, cycle) > 0 ? '+' : ''}${L.weekOffsetFor(S, cycle)}). O app alinha a semana com os treinos já feitos.</div></div>` : ''}
  ${keys.length ? `<div class="card"><h2>Exercícios</h2><div class="xs muted" style="margin-top:4px">Incremento de carga, ajuste do aparelho e vídeo.</div>
    <ul class="list" style="margin-top:6px">${keys.map(k => `<li class="tap" data-act="ex-info" data-v="${esc(k)}">${exImg(k, 'thumb')}<div class="main"><b style="font-size:14px">${esc(exInfo(k).name)}</b><small>+${L.fmtKg(L.incFor(S, k))} kg por vez</small></div>${ic('chevR', 'sm dim')}</li>`).join('')}</ul></div>` : ''}
  <div class="card"><h2>Dados</h2><div class="row gap wrap" style="margin-top:10px"><button class="btn" data-act="export">Exportar cópia</button><label class="btn" style="margin:0">Importar cópia<input type="file" accept="application/json" id="impFile" hidden></label><button class="btn danger" data-act="reset">Apagar tudo</button></div></div>
  <p class="xs muted center">Imagens de execução: free-exercise-db (domínio público).</p>`;
}

// ---------------------------------------------------------------- modais
function exInfoModal(key, dayLabel, itemKey) {
  const info = exInfo(key);
  const es = S.exSettings[key] || {};
  const hist = L.exerciseHistory(S, key).slice(0, 5);
  const yt = `https://www.youtube.com/results?search_query=${encodeURIComponent(info.name + ' execução')}`;
  openModal(`<h2>${esc(info.name)}</h2><div class="xs muted" style="margin:2px 0 12px">${esc(info.group || '')}</div>${exImg(key, 'eximg anim')}
    <div class="row gap wrap" style="margin-top:12px">${es.video ? `<a class="btn primary" href="${esc(es.video)}" target="_blank" rel="noopener">Meu vídeo</a>` : ''}<a class="btn" href="${yt}" target="_blank" rel="noopener">Vídeo no YouTube</a></div>
    <label>Ajuste do aparelho<input id="exSetup" value="${esc(es.setup || '')}" placeholder="banco 4, pegada neutra"></label>
    <label>Link do vídeo<input id="exVideo" type="url" value="${esc(es.video || '')}" placeholder="https://"></label>
    <label>Incremento de carga (kg)<input id="exInc" type="number" inputmode="decimal" step="0.25" value="${L.incFor(S, key)}"></label>
    <button class="btn primary big" data-act="save-ex" data-v="${esc(key)}">Salvar</button>
    ${dayLabel && itemKey && !S.active ? `<h3>No meu plano</h3><div class="xs muted">Vale só para você e para este ciclo. A planilha não muda.</div>
      <div class="row gap wrap" style="margin-top:8px"><button class="btn" data-act="plan-swap" data-d="${esc(dayLabel)}" data-i="${esc(itemKey)}">Trocar de vez</button>
      <button class="btn ghost" data-act="plan-hide" data-d="${esc(dayLabel)}" data-i="${esc(itemKey)}">Tirar do ${esc(dayLabel)}</button></div>` : ''}
    ${hist.length ? `<h3>Últimas vezes</h3><ul class="list">${hist.map(h => `<li><div class="main"><b style="font-size:14px">${L.fmtDateBR(h.session.date)}</b></div><div class="side small">${h.sets.map(s => s.secs != null ? s.secs + 's' : `${s.load != null ? L.fmtKg(s.load) : 'pc'}×${s.reps}`).join(' · ')}</div></li>`).join('')}</ul>` : ''}`);
}

function swapModal() {
  const { A, day, cycle, session } = ctx();
  const item = day.items[A.cur];
  const cur = itemKey(A, day, A.cur);
  const alts = (item.alts || []).map(x => x.key);
  const subs = [...new Set([item.key, ...alts, ...(CATALOG[item.key]?.subs || []), ...(CATALOG[cur]?.subs || [])])].filter(k => k !== cur);
  const group = CATALOG[item.key]?.group;
  const others = Object.keys(CATALOG).filter(k => !subs.includes(k) && k !== cur && CATALOG[k].group === group);
  const row = (k) => {
    const s = L.suggest(S, item, k, cycle, session.week, session.id);
    const h = s.last ? `${s.last.sets[0].load != null ? L.fmtKg(L.workingLoad(s.last.sets)) + ' kg · ' : ''}${L.fmtDateBR(s.last.session.date)}` : 'sem histórico';
    return `<li class="tap" data-act="swap-to" data-v="${k}">${exImg(k, 'thumb')}<div class="main"><b>${esc(exInfo(k, (item.alts || []).find(x => x.key === k)?.name).name)}${k === item.key ? ' (original)' : alts.includes(k) ? ' · variação do plano' : ''}</b><small>${esc(h)}</small></div>${ic('chevR', 'sm dim')}</li>`;
  };
  openModal(`<h2>Trocar ${esc(exInfo(cur, item.name).name)}</h2><p class="small muted">Do mais parecido ao menos parecido. Vale só para hoje e fica registrado.</p>
    <ul class="list">${subs.map(row).join('')}</ul>
    ${others.length ? `<h3>Outros de ${esc(group)}</h3><ul class="list">${others.map(row).join('')}</ul>` : ''}`);
}

// Troca permanente escolhida pela aba Plano (mesma "troca fixa" do treino)
function planSwapModal(dayLabel, itemKey) {
  const cycle = L.currentCycle(S);
  const day = cycle.days.find(d => d.label === dayLabel);
  const item = day?.items.find(it => it.key === itemKey);
  if (!item) return;
  const cur = fixedFor(cycle.id)[itemKey] || itemKey;
  const alts = (item.alts || []).map(x => x.key);
  const subs = [...new Set([itemKey, ...alts, ...(CATALOG[itemKey]?.subs || [])])].filter(k => k !== cur);
  const group = CATALOG[itemKey]?.group;
  const others = Object.keys(CATALOG).filter(k => !subs.includes(k) && k !== cur && CATALOG[k].group === group);
  const row = (k) => `<li class="tap" data-act="plan-fix" data-v="${k}" data-i="${esc(itemKey)}">${exImg(k, 'thumb')}<div class="main"><b>${esc(exInfo(k, (item.alts || []).find(x => x.key === k)?.name).name)}${k === itemKey ? ' (original)' : alts.includes(k) ? ' · variação do plano' : ''}</b></div>${ic('chevR', 'sm dim')}</li>`;
  openModal(`<h2>Trocar de vez: ${esc(exInfo(cur, item.name).name)}</h2><p class="small muted">Vale para todos os treinos deste ciclo em que ele aparece. Desfaça na aba Plano.</p>
    <ul class="list">${subs.map(row).join('')}</ul>
    ${others.length ? `<h3>Outros de ${esc(group)}</h3><ul class="list">${others.map(row).join('')}</ul>` : ''}`);
}

function sessionModal(id) {
  const s = S.sessions.find(x => x.id === id);
  if (!s) return;
  const byKey = new Map();
  for (const x of s.sets) { if (!byKey.has(x.key)) byKey.set(x.key, []); byKey.get(x.key).push(x); }
  const dur = s.start && s.end ? Math.round((s.end - s.start) / 60000) : null;
  const vol = s.sets.reduce((a, x) => a + (x.load || 0) * (x.reps || 0), 0);
  openModal(`<h2>${esc(s.dayLabel)}</h2><div class="small muted">${L.fmtDateBR(s.date)} · semana ${s.week ?? '–'}${s.start ? ` · ${L.fmtClock(s.start)}–${L.fmtClock(s.end)}` : ''}${s.manual ? ' · lançado depois' : ''}</div>
    <div class="stats"><div><b>${s.sets.length}</b><small>séries</small></div><div><b>${Math.round(vol)}</b><small>kg volume</small></div>${dur ? `<div><b>${dur}</b><small>min</small></div>` : ''}</div>
    ${[...byKey.entries()].map(([k, sets]) => `<h3>${esc(exInfo(k, sets[0].name).name)}${sets[0].plannedKey && sets[0].plannedKey !== k ? ' · troca' : ''}</h3>
      <div class="chips">${sets.map(x => `<span class="chip" style="padding-right:11px">${x.i} · <b>${x.secs != null ? x.secs + 's' : `${x.load != null ? L.fmtKg(x.load) + '×' : ''}${x.reps}`}</b><em>${x.effort != null ? L.EFFORTS[x.effort].label : ''}</em></span>`).join('')}</div>`).join('')}
    ${Object.keys(s.pain || {}).length ? `<p class="small muted">Dor no joelho: ${Object.entries(s.pain).map(([k, v]) => `${esc(exInfo(k).name)} ${v}/10`).join(', ')}</p>` : ''}
    ${!s.imported ? `<button class="btn danger wide" style="margin-top:16px" data-act="del-session" data-v="${esc(s.id)}">Apagar este treino</button>` : ''}`);
}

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
  S.active = { sessionId: id, order: day.items.map((_, i) => i), cur: 0, swaps, postponed: {}, finished: {}, inputs: {}, extra: {}, rest: null, restMin: false, eff: null, alert: null };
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
  const mem = groupOf(day, idx);
  if (mem) {
    const later = mem.slice(mem.indexOf(idx) + 1).find(m => !A.finished[m] && setsFor(session, m).length < n);
    if (later != null) {
      A.cur = later; A.rest = null; A.restMin = false; A.eff = null;
      persist(); render(); window.scrollTo(0, 0); return;
    }
    const first = mem.find(m => !A.finished[m]);
    if (first != null) A.cur = first;
  }
  const remaining = A.order.some(i => !A.finished[i]);
  A.rest = remaining || !A.finished[idx] ? { start: Date.now(), min: rmin, max: rmax } : null;
  A.restMin = false; A.eff = null;
  persist();
  render();
}

function cardioBox(session) {
  if (session.cardio) return `<div class="card outline" style="margin-top:12px"><div class="row gap">${ic('check', 'sm')}<span>Cardio: <b>${session.cardio.min} min</b> · ${esc(session.cardio.type)}</span><button class="link xs" data-act="cardio-undo" style="margin-left:auto">desfazer</button></div></div>`;
  const cs = cardioSuggest(session.start ? (Date.now() - session.start) / 60000 : null, session.dayLabel);
  if (!cs) return '';
  return `<div class="card outline" style="margin-top:12px"><div class="eyebrow">Cardio sugerido</div>
    <div style="font-weight:500;margin-top:2px">${cs.min} min · ${esc(cs.type)}</div><div class="xs muted">${esc(cs.why)}</div>
    <div class="row gap" style="margin-top:10px"><button class="btn small" data-act="cardio-done" data-v="${cs.min}" data-t="${esc(cs.type)}">Fiz ${cs.min} min</button><button class="btn small ghost" data-act="cardio-other" data-t="${esc(cs.type)}">Outro tempo</button></div></div>`;
}

function goto(i) {
  const c = ctx();
  c.A.cur = i;
  closeModal();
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
  openModal(`<h2>Treino concluído</h2><div class="small muted">${esc(session.dayLabel)} · ${L.fmtClock(session.start)}–${L.fmtClock(session.end)}</div>
    <div class="stats"><div><b>${dur}</b><small>min</small></div><div><b>${session.sets.length}</b><small>séries</small></div><div><b>${Math.round(vol)}</b><small>kg volume</small></div></div>
    ${prs.length ? `<h3>Recordes</h3><ul class="list">${prs.map(p => `<li><div class="main"><b style="font-size:14px">${esc(exInfo(p.key, p.name).name)}</b></div><div class="side">${L.fmtKg(p.load)} kg × ${p.reps}</div></li>`).join('')}</ul>` : ''}
    ${skipped.length ? `<p class="small muted">Ficou de fora: ${skipped.map(esc).join(', ')}</p>` : ''}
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
    case 'prog': progTab = v; render(); break;
    case 'queue': readInputs(); persist(); queueModal(); break;
    case 'eff': { readInputs(); c.A.eff = { idx: c.A.cur, n: setsFor(c.session, c.A.cur).length + 1, v: Number(v) }; persist(); render(); break; }
    case 'rest-min': c.A.restMin = true; persist(); render(); window.scrollTo(0, 0); break;
    case 'rest-max': readInputs(); c.A.restMin = false; persist(); render(); break;
    case 'close-modal': closeModal(); break;
    case 'week': L.addWeekOffset(S, L.currentCycle(S), Number(v)); persist(); render(); break;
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
      c.A.finished[c.A.cur] = true; closeModal(); persist(); render(); break;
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
    case 'cardio-done': c.session.cardio = { min: Number(v), type: t.dataset.t || cardioCfg().type }; persist(); render(); break;
    case 'cardio-other': { const m = parseInt(prompt('Quantos minutos de cardio?', '15'), 10); if (m > 0) { c.session.cardio = { min: m, type: t.dataset.t || cardioCfg().type }; persist(); render(); } break; }
    case 'cardio-undo': delete c.session.cardio; persist(); render(); break;
    case 'rem-ics': case 'rem-google': {
      S.settings.reminder = { time: document.getElementById('rmTime').value || '18:00', before: +document.getElementById('rmBefore').value };
      persist();
      if (act === 'rem-google') { window.open(googleCalUrl(), '_blank', 'noopener'); break; }
      const blob = new Blob([icsText()], { type: 'text/calendar;charset=utf-8' });
      const file = new File([blob], 'lembrete-treino.ics', { type: 'text/calendar' });
      if (/iPhone|iPad/.test(navigator.userAgent)) {
        // iPhone: o Safari abre o arquivo da agenda e mostra "Adicionar todos"; se não abrir, folha de compartilhar
        const w = window.open('data:text/calendar;charset=utf-8,' + encodeURIComponent(icsText()), '_blank');
        if (!w && navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file], title: 'Lembrete de treino' }).catch(() => {});
      } else {
        const u = URL.createObjectURL(blob), link = document.createElement('a');
        link.href = u; link.download = 'lembrete-treino.ics'; document.body.appendChild(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(u), 10000);
      }
      toast('Abra o arquivo e toque em Adicionar');
      break;
    }
    case 'td-toggle': {
      const cyc = L.currentCycle(S), w = +v;
      const base = tdDraft || L.trainDaysFor(S) || [...new Set(cyc.days.filter(d => d.weekday != null).map(d => d.weekday))];
      tdDraft = base.includes(w) ? base.filter(x => x !== w) : [...base, w];
      render(); break;
    }
    case 'save-days':
      if (!tdDraft?.length) { toast('Escolha pelo menos um dia'); break; }
      S.settings.trainDays = tdDraft; tdDraft = null; persist(); toast('Dias de treino salvos'); render(); break;
    case 'reset-days': S.settings.trainDays = null; tdDraft = null; persist(); toast('Voltou para os dias da planilha'); render(); break;
    case 'save-cardio': {
      const planC = L.currentCycle(S)?.cardio, mode = document.getElementById('cdMode').value;
      const prevMode = cardioCfg().mode, cyc = L.currentCycle(S);
      S.settings.cardio = { mode, days: mode === 'fixed' && planC?.mode === 'fixed' ? planC.days : null, fixedMin: parseInt(document.getElementById('cdMin').value, 10) || 15, type: document.getElementById('cdType').value.trim() || 'Esteira inclinada' };
      // por treino: só grava se a lista estava na tela (modo fixo) e algo mudou em relação ao plano
      if (mode === 'fixed' && prevMode === 'fixed' && cyc && document.getElementById('cdwM0')) {
        const byWorkout = {};
        cyc.days.forEach((d, i) => { byWorkout[d.label] = { min: Math.max(0, parseInt(document.getElementById('cdwM' + i).value, 10) || 0), type: document.getElementById('cdwT' + i).value.trim() }; });
        S.settings.cardio.byWorkout = byWorkout;
      }
      persist(); toast('Cardio salvo'); render(); break;
    }
    case 'send-feedback': {
      const t = document.getElementById('fbText').value.trim();
      if (!t) { toast('Escreva a sugestão primeiro'); break; }
      const where = S.active ? 'durante o treino' : tab;
      const text = `Sugestão para o app de treino (${APP_VERSION}, ${where}, ${L.fmtDateBR(L.todayISO())}):\n${t}`;
      (navigator.share ? navigator.share({ text }) : navigator.clipboard.writeText(text).then(() => toast('Copiado: cole no WhatsApp')))
        .then(() => { document.getElementById('fbText').value = ''; }).catch(() => {});
      break;
    }
    case 'rest-skip': c.A.rest = null; c.A.restMin = false; persist(); render(); break;
    case 'reduce': { const inp = c.A.inputs[c.A.cur]; inp.load = c.A.alert.reduceTo; c.A.alert = null; persist(); render(); break; }
    case 'dismiss-alert': c.A.alert = null; persist(); render(); break;
    case 'finish': readInputs(); closeModal(); finishWorkout(); break;
    case 'ex-info': if (c) readInputs(); exInfoModal(v, t.dataset.d, t.dataset.i); break;
    case 'plan-hide': case 'plan-unhide': {
      if (S.active) { toast('Finalize o treino em andamento antes'); break; }
      const cy = L.currentCycle(S), id = `${t.dataset.d}|${t.dataset.i}`;
      const H = S.settings.hiddenEx || (S.settings.hiddenEx = {});
      const list = new Set(H[cy.id] || []);
      if (act === 'plan-hide') list.add(id); else list.delete(id);
      H[cy.id] = [...list];
      applyHidden(S); closeModal(); persist(); render();
      toast(act === 'plan-hide' ? `${exInfo(t.dataset.i).name} saiu do ${t.dataset.d}. Para voltar, toque em "voltar" na aba Plano` : 'Exercício de volta ao plano');
      break;
    }
    case 'plan-swap': planSwapModal(t.dataset.d, t.dataset.i); break;
    case 'plan-fix': {
      const cy = L.currentCycle(S), ik = t.dataset.i;
      if (v === ik) delete fixedFor(cy.id)[ik]; else fixedFor(cy.id)[ik] = v;
      closeModal(); persist(); render();
      toast(v === ik ? 'Voltou ao exercício original' : `${exInfo(v).name} no lugar de ${exInfo(ik).name} em todos os treinos do ciclo`);
      break;
    }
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
  if (t.dataset.act === 'cycle-sel') { S.settings.cycleId = t.value || null; persist(); render(); }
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
