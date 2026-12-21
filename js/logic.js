// Regras do plano: semana do ciclo, carga sugerida, alvo de esforço, treino do dia.
import { CATALOG, exInfo } from './catalog.js';

export const EFFORTS = [
  { label: 'Fácil', hint: '4+ sobrando' },
  { label: 'Ok', hint: '2–3 sobrando' },
  { label: 'Difícil', hint: '1 sobrando' },
  { label: 'Falha', hint: 'não sai mais' },
];

export const WD_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function todayISO(d = new Date()) {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
}

export function daysBetween(a, b) {
  return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);
}

export function mondayOf(iso) {
  const d = new Date(iso + 'T12:00:00');
  const wd = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - wd);
  return d.toISOString().slice(0, 10);
}

export function fmtKg(x) {
  if (x == null || isNaN(x)) return '–';
  return (Math.round(x * 100) / 100).toString().replace('.', ',');
}

export function fmtDateBR(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}`;
}

export function fmtClock(ts) {
  if (!ts) return '–';
  const d = new Date(ts);
  return d.toTimeString().slice(0, 5);
}

export function fmtDur(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

export function currentCycle(state, today = todayISO()) {
  const cs = [...(state.plan?.cycles || [])].sort((a, b) => a.start.localeCompare(b.start));
  if (!cs.length) return null;
  if (state.settings.cycleId) {
    const c = cs.find(x => x.id === state.settings.cycleId);
    if (c) return c;
  }
  const started = cs.filter(c => c.start <= today);
  return started.length ? started[started.length - 1] : cs[0];
}

// Ajuste de semana (‹ ›) é por ciclo: o de um ciclo não vale para o seguinte.
// O valor antigo (weekOffset, global) pertence ao ciclo do último treino registrado.
export function weekOffsetFor(state, cycle) {
  const st = state.settings;
  if (!st.weekOffsets) {
    const last = [...state.sessions].filter(s => s.cycleId).sort((a, b) => (a.date < b.date ? -1 : 1)).pop();
    st.weekOffsets = st.weekOffset && last ? { [last.cycleId]: st.weekOffset } : {};
    st.weekOffset = 0;
  }
  return cycle ? st.weekOffsets[cycle.id] || 0 : 0;
}
export function addWeekOffset(state, cycle, n) {
  weekOffsetFor(state, cycle);
  state.settings.weekOffsets[cycle.id] = (state.settings.weekOffsets[cycle.id] || 0) + n;
}

export function cycleWeek(state, cycle, today = todayISO()) {
  if (!cycle) return 1;
  // semanas de segunda a domingo, contadas a partir da semana em que o ciclo começa
  const w = Math.floor(daysBetween(mondayOf(cycle.start), today) / 7) + 1 + weekOffsetFor(state, cycle);
  return Math.max(1, w);
}

// Se já há treinos nesta semana do calendário, a semana do ciclo é a deles (corrige o ajuste ‹ › sozinho).
export function alignWeekOffset(state, cycle, today = todayISO()) {
  if (!cycle) return false;
  const mon = mondayOf(today);
  const ws = state.sessions.filter(s => s.cycleId === cycle.id && s.date >= mon && s.date <= today && s.week && (s.end || s.imported)).map(s => s.week);
  if (!ws.length) return false;
  const want = Math.max(...ws), cur = cycleWeek(state, cycle, today);
  if (want === cur) return false;
  addWeekOffset(state, cycle, want - cur);
  return true;
}

// Semanas com percentual (ex.: 1 = 70%, 2 = 90%, 6 = 90%)
export function weekPct(cycle, week) {
  return cycle?.weekPct?.[week] ?? cycle?.weekPct?.[String(week)] ?? null;
}

export function isLightWeek(cycle, week) {
  return weekPct(cycle, week) != null;
}

function rpeMax(rpe) {
  const n = String(rpe || '').match(/\d+/g);
  return n ? Math.max(...n.map(Number)) : 8;
}

// Alvo de esforço na escala simples
export function targetEffort(item, cycle, week, setIdx) {
  if (isLightWeek(cycle, week) && week <= 2) return { idx: 0, text: `Fácil: pare com ${cycle.lightRir || '3–4'} reps sobrando` };
  if (isLightWeek(cycle, week)) return { idx: 1, text: 'Semana leve: Ok, 2–3 sobrando' };
  const r = rpeMax(item.rpe);
  const last = setIdx >= item.sets;
  if (r >= 10 && last) return { idx: 3, text: 'Última série: pode ir até a falha' };
  if (r >= 9 && last) return { idx: 2, text: 'Última série: Difícil, 1 sobrando' };
  if (r >= 9) return { idx: 1, text: 'Ok: 2 sobrando (a última vai mais perto)' };
  return { idx: 1, text: 'Ok: 2–3 sobrando' };
}

export function roundTo(x, inc) {
  if (x == null) return null;
  const v = Math.round(x / inc) * inc;
  return Math.round(v * 100) / 100;
}

// Reduz ~5%, garantindo pelo menos um incremento a menos
export function reduce5(load, inc) {
  if (load == null) return null;
  let v = roundTo(load * 0.95, inc);
  if (v >= load) v = roundTo(load - inc, inc);
  return Math.max(0, v);
}

export function incFor(state, key) {
  return state.exSettings?.[key]?.inc ?? exInfo(key).inc ?? 2.5;
}

function mode(arr) {
  const c = new Map();
  let best = null, bc = 0;
  for (const x of arr) { const n = (c.get(x) || 0) + 1; c.set(x, n); if (n > bc || (n === bc && x > best)) { bc = n; best = x; } }
  return best;
}

// Histórico de um exercício: [{session, sets}] do mais recente para o mais antigo
export function exerciseHistory(state, key, excludeId) {
  const out = [];
  for (const s of state.sessions) {
    if (s.id === excludeId) continue;
    const sets = s.sets.filter(x => x.key === key);
    if (sets.length) out.push({ session: s, sets: sets.sort((a, b) => a.i - b.i) });
  }
  out.sort((a, b) => (b.session.date + (b.session.start || 0)).localeCompare(a.session.date + (a.session.start || 0)));
  return out;
}

export function workingLoad(sets) {
  const loads = sets.map(s => s.load).filter(x => x != null);
  return loads.length ? mode(loads) : null;
}

export function e1rm(load, reps) {
  if (!load || !reps) return null;
  return load * (1 + reps / 30);
}

export function setsText(sets) {
  return sets.map(s => s.secs != null ? `${s.secs}s` : `${s.reps ?? '?'}`).join('/');
}

function maxDrop(sets) {
  let d = 0;
  for (let i = 1; i < sets.length; i++) if (sets[i - 1].reps != null && sets[i].reps != null) d = Math.max(d, sets[i - 1].reps - sets[i].reps);
  return d;
}

// Sugestão de carga/reps para um exercício do plano
export function suggest(state, item, key, cycle, week, excludeId) {
  const inc = incFor(state, key);
  const hist = exerciseHistory(state, key, excludeId);
  const swapped = key !== item.key;
  const kind = swapped ? (CATALOG[key]?.kind || 'load') : item.kind;
  const res = { load: null, reps: item.repMax, secs: null, reason: '', warn: '', kind, last: hist[0] || null };

  if (kind === 'time') {
    const lastSecs = hist[0] ? Math.max(...hist[0].sets.map(s => s.secs || 0)) : 0;
    const top = item.repMax || 45;
    res.secs = lastSecs ? (lastSecs >= top ? top : Math.min(top, lastSecs + 5)) : (item.repMin || 30);
    res.reason = lastSecs ? `Última vez: ${setsText(hist[0].sets)}` : `Faixa do plano: ${item.repText}`;
    return res;
  }
  if (kind === 'bw') {
    const last = hist[0];
    res.reason = last ? `Última vez: ${setsText(last.sets)} reps` : `Faixa do plano: ${item.repText} reps`;
    return res;
  }

  const pct = weekPct(cycle, week);
  const cycleHist = hist.filter(h => h.session.cycleId === cycle?.id);
  const init = swapped ? null : item.initLoad;

  // Semanas leves do início do ciclo: % da carga inicial
  if (pct != null && week <= 2 && init) {
    res.load = roundTo(init * pct, inc);
    res.reason = `Semana ${week} (leve): ${Math.round(pct * 100)}% da carga inicial de ${fmtKg(init)}kg`;
    return res;
  }

  if (!hist.length) {
    if (init) { res.load = init; res.reason = 'Carga inicial do ciclo'; }
    else res.reason = swapped ? 'Sem histórico neste aparelho: comece leve, sobrando 2–3 reps' : 'Sem histórico: escolha uma carga em que sobrem 2–3 reps';
    return res;
  }

  // Semana leve no fim do ciclo (deload): % da última carga de trabalho
  if (pct != null) {
    const wl = workingLoad(hist[0].sets);
    res.load = roundTo(wl * pct, inc);
    res.reason = `Semana ${week} (leve): ${Math.round(pct * 100)}% da última carga (${fmtKg(wl)}kg)`;
    return res;
  }

  // Saída da fase leve: primeira vez na semana 3+ deste ciclo, começa na carga inicial
  const afterLight = cycleHist.length && cycleHist.every(h => (h.session.week || 0) <= 2 && isLightWeek(cycle, h.session.week));
  if (init && afterLight) {
    const wl = workingLoad(cycleHist[0].sets);
    if (wl == null || wl < init) {
      res.load = init;
      res.reason = `Fim das semanas leves: volte à carga inicial do ciclo (${fmtKg(init)}kg)`;
      return res;
    }
  }

  const { min, max } = { min: item.repMin, max: item.repMax };
  const last = hist[0];
  const lastWl = workingLoad(last.sets);
  const atWl = last.sets.filter(s => s.load === lastWl && s.reps != null);
  const reps = atWl.map(s => s.reps);
  const date = last.session.date ? ` (${fmtDateBR(last.session.date)})` : '';
  const lastTxt = `${fmtKg(lastWl)}kg × ${setsText(last.sets)}${date}`;
  const enoughSets = atWl.length >= Math.min(item.sets, last.sets.length);

  if (min != null && max != null && reps.length && enoughSets && reps.every(r => r >= max) && atWl.length >= item.sets) {
    res.load = roundTo(lastWl + inc, inc);
    res.reason = `Fechou ${max} em todas as séries com ${fmtKg(lastWl)}kg → suba para ${fmtKg(res.load)}kg`;
  } else if (min != null && reps.length && reps.every(r => r >= min)) {
    res.load = lastWl;
    res.reason = `Última vez: ${lastTxt}. Mantenha até fechar ${max} em todas`;
  } else if (min != null && reps.length >= 2 && reps.slice(0, -1).every(r => r >= min) && reps[reps.length - 1] >= min - 1) {
    // só a última série ficou 1 rep abaixo: mantém a carga
    res.load = lastWl;
    res.reason = `Última vez: ${lastTxt}. Só a última série ficou 1 abaixo: mantenha ${fmtKg(lastWl)}kg`;
  } else {
    // ficou abaixo da faixa: volta para a última carga com reps coerentes
    const coherent = hist.slice(1).find(h => {
      const wl = workingLoad(h.sets);
      return wl != null && h.sets.filter(s => s.load === wl && s.reps != null).every(s => s.reps >= min);
    });
    const cwl = coherent ? workingLoad(coherent.sets) : null;
    if (cwl != null && cwl < lastWl && cwl >= lastWl * 0.9) {
      res.load = cwl;
      res.reason = `Última vez ficou abaixo da faixa (${lastTxt}). Volte para ${fmtKg(cwl)}kg, a última carga com reps coerentes (${fmtDateBR(coherent.session.date)})`;
    } else {
      res.load = reduce5(lastWl, inc);
      res.reason = `Última vez ficou abaixo de ${min} reps (${lastTxt}). Reduza ~5% para ${fmtKg(res.load)}kg`;
    }
  }
  if (maxDrop(last.sets) > 3) res.warn = `Na última vez as reps caíram mais de 3 entre séries: use o descanso máximo (${item.restText}).`;
  return res;
}

// Dor no joelho registrada na última sessão deste exercício
export function lastPain(state, key) {
  const h = exerciseHistory(state, key)[0];
  return h ? (h.session.pain?.[key] ?? null) : null;
}

// Trocas repetidas de um exercício do plano: nas 2 últimas vezes seguidas, ou em 3 das 5 últimas.
// Olha as sessões passadas em que o exercício planejado apareceu (pela chave planejada).
// current: chave usada hoje (conta como a vez mais recente), se houver.
export function swapPattern(state, plannedKey, excludeId, current) {
  const hist = state.sessions
    .filter(s => s.id !== excludeId && (s.end || s.imported))
    .map(s => ({ s, sets: s.sets.filter(x => (x.plannedKey || x.key) === plannedKey) }))
    .filter(h => h.sets.length)
    .sort((a, b) => (b.s.date + (b.s.start || 0)).localeCompare(a.s.date + (a.s.start || 0)))
    .slice(0, 5);
  const subs = hist.map(h => (h.sets.find(x => x.key !== plannedKey) || {}).key || null);
  if (current !== undefined) { subs.unshift(current === plannedKey ? null : current); subs.length = Math.min(subs.length, 5); }
  const swapped = subs.filter(Boolean);
  const streak = subs[0] && subs[1] ? 2 : 0;
  if (!streak && swapped.length < 3) return null;
  const count = new Map();
  for (const k of swapped) count.set(k, (count.get(k) || 0) + 1);
  const sub = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
  return { sub, times: swapped.length, of: subs.length, streak: !!streak };
}

export function sessionsInWeek(state, cycle, week) {
  return state.sessions.filter(s => s.cycleId === cycle.id && s.week === week);
}

// Tipo do treino, para alternar membros superiores e inferiores
export function dayType(day) {
  if (/lower|inferior|perna|gl[uú]teo|quadr|posterior|adutor|coxa/i.test(day.label)) return 'L';
  return 'U'; // Upper e Pontos fracos (peito, ombro, braços)
}
const isWeak = (d) => /ponto|fraco/i.test(d.label);
const isLowerB = (d) => /lower b/i.test(d.label);
const isUpper = (d) => dayType(d) === 'U';
const wIdx = (wd) => (wd + 6) % 7; // seg=0 ... dom=6

// Dias de treino escolhidos pela pessoa (Ajustes). null = usa os dias da planilha.
export function trainDaysFor(state) {
  const t = state.settings.trainDays;
  return Array.isArray(t) && t.length ? [...new Set(t)].sort((a, b) => wIdx(a) - wIdx(b)) : null;
}
// Treinos na ordem do plano, com o dia da semana em que caem para esta pessoa.
// Com dias próprios, o 1º treino vai para o 1º dia escolhido, e assim por diante;
// treinos a mais que dias ficam sem dia fixo (entram onde der).
export function scheduledDays(state, cycle, td = trainDaysFor(state)) {
  const base = [...cycle.days].sort((a, b) => wIdx(a.weekday ?? 6) - wIdx(b.weekday ?? 6) || a.order - b.order);
  if (!td) return base;
  return base.map((d, i) => ({ ...d, planWeekday: d.weekday, weekday: td[i] ?? null }));
}

// Treino sugerido para hoje: segue a SEQUÊNCIA da semana, não o dia fixo.
// - Faltou um dia: o próximo treino pendente vem hoje (tudo anda um dia; o descanso de quarta absorve o atraso).
// - Semana apertada (mais treinos pendentes que dias até sábado): sai o de Pontos fracos, nunca o Lower B.
// - Evita repetir o mesmo tipo (Lower depois de Lower) em dias seguidos quando há outro pendente.
// - Pendências não passam para a semana seguinte: semana nova começa do Upper A.
export function suggestDay(state, cycle, week, today = todayISO()) {
  if (!cycle) return null;
  const wd = new Date(today + 'T12:00:00').getDay();
  const ti = wIdx(wd);
  const weekSessions = sessionsInWeek(state, cycle, week).filter(s => s.end || s.imported);
  const done = new Set(weekSessions.map(s => s.dayId));
  const td = trainDaysFor(state);
  const days = scheduledDays(state, cycle, td).sort((a, b) => (a.weekday == null ? 99 : wIdx(a.weekday)) - (b.weekday == null ? 99 : wIdx(b.weekday)) || a.order - b.order);
  const pending = days.filter(d => !done.has(d.id));
  const todays = days.find(d => d.weekday === wd) || null;
  const out = { day: null, reason: '', note: '', pending, done, days, dropped: [] };

  // ciclo ainda não começou: mostra o primeiro treino, sem cobrar atraso
  if (today < cycle.start) {
    const st = new Date(cycle.start + 'T12:00:00');
    out.day = days[0];
    out.preStart = true;
    out.reason = `Seu ciclo começa ${WD_SHORT[st.getDay()].toLowerCase()}, ${cycle.start.slice(8, 10)}/${cycle.start.slice(5, 7)}. Primeiro treino:`;
    return out;
  }

  const trainedToday = state.sessions.some(s => s.date === today && s.end && !s.imported);
  if (trainedToday) {
    out.reason = 'Treino de hoje já feito ✓';
    if (pending.length) out.note = `Próximo: ${pending[0].label}`;
    return out;
  }
  if (!pending.length) { out.reason = 'Todos os treinos da semana feitos 🎉'; return out; }

  // dias disponíveis até sábado (domingo fica de descanso; no domingo, só ele)
  // com dias próprios: os dias de treino que ainda faltam na semana (+ hoje, se for dia livre, para recuperar)
  const slots = td ? Math.max(1, td.filter(w => wIdx(w) >= ti).length + (td.includes(wd) ? 0 : 1)) : (ti === 6 ? 1 : 6 - ti);
  let kept = [...pending];
  while (kept.length > slots) {
    const weak = kept.find(isWeak);
    const victim = weak || [...kept].reverse().find(d => isUpper(d) && !isLowerB(d)) || [...kept].reverse().find(d => !isLowerB(d));
    if (!victim) break;
    kept = kept.filter(d => d !== victim);
    out.dropped.push(victim);
  }

  const late = kept.filter(d => d.weekday != null && wIdx(d.weekday) < ti);
  const isRestDay = !todays;
  if (isRestDay && !late.length) {
    out.reason = `Descanso no plano. Próximo: ${kept[0].label}`;
    out.later = kept[0];
    return out;
  }

  let pick = kept[0];
  // alternância: se ontem foi do mesmo tipo, prefere outro tipo pendente
  const y = new Date(new Date(today + 'T12:00:00').getTime() - 86400000).toISOString().slice(0, 10);
  const yest = state.sessions.filter(s => s.date === y && (s.end || s.imported)).map(s => cycle.days.find(d => d.id === s.dayId)).find(Boolean);
  let swappedType = false;
  if (yest && dayType(yest) === dayType(pick)) {
    const alt = kept.find(d => dayType(d) !== dayType(yest));
    if (alt) { pick = alt; swappedType = true; }
  }
  out.day = pick;

  const dname = (d) => d.weekday != null ? WD_SHORT[d.weekday].toLowerCase() : '';
  if (swappedType) out.reason = `Ontem foi ${yest.label}: hoje ${pick.label} para alternar e recuperar`;
  else if (todays && pick.id === todays.id) out.reason = `Treino de ${dname(pick)}, ${td ? 'nos seus dias' : 'como no plano'}`;
  else if (pick.weekday != null && wIdx(pick.weekday) < ti) out.reason = `O de ${dname(pick)} ficou para trás: a sequência anda um dia`;
  else out.reason = `Próximo da sequência (você está adiantado)`;
  if (isRestDay) out.reason += ' · hoje era descanso, mas dá para recuperar o atraso';
  if (out.dropped.length) out.note = `Semana apertada: ${out.dropped.map(d => d.label).join(', ')} sai desta semana (treino de perna não sai).`;
  return out;
}

export function weightStats(state, cycle) {
  const ws = [...state.weights].sort((a, b) => a.date.localeCompare(b.date));
  const last = ws[ws.length - 1] || null;
  const since = last ? new Date(new Date(last.date + 'T12:00:00').getTime() - 7 * 86400000).toISOString().slice(0, 10) : null;
  const recent = last ? ws.filter(w => w.date > since) : [];
  const avg7 = recent.length ? recent.reduce((a, w) => a + w.kg, 0) / recent.length : null;
  let status = null;
  if (avg7 != null && cycle?.weightMin != null) {
    if (avg7 > cycle.weightMax) status = 'acima';
    else if (avg7 < cycle.weightMin) status = 'abaixo';
    else status = 'na faixa';
  }
  return { ws, last, avg7, status };
}

// Recordes: maior 1RM estimado de cada exercício antes desta sessão
export function prsInSession(state, session) {
  const prs = [];
  const keys = [...new Set(session.sets.map(s => s.key))];
  for (const key of keys) {
    const before = state.sessions.filter(s => s.id !== session.id && s.date <= session.date)
      .flatMap(s => s.sets.filter(x => x.key === key)).map(x => e1rm(x.load, x.reps)).filter(Boolean);
    const now = session.sets.filter(x => x.key === key).map(x => ({ v: e1rm(x.load, x.reps), x })).filter(o => o.v);
    if (!now.length || !before.length) continue;
    const best = now.reduce((a, b) => (b.v > a.v ? b : a));
    if (best.v > Math.max(...before) + 0.01) prs.push({ key, name: best.x.name, load: best.x.load, reps: best.x.reps });
  }
  return prs;
}
