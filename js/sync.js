// Sincronização com a planilha do Google via Apps Script (veja apps-script/Code.gs).
import { parseWorkbook } from './parse.js';
import { mergeImport, save } from './store.js';
import { EFFORTS, fmtClock } from './logic.js';

function ready(state) {
  return state.settings.syncUrl && state.settings.token;
}

export async function pull(state) {
  if (!ready(state)) throw new Error('Configure a URL e o token em Ajustes');
  const url = `${state.settings.syncUrl}?action=pull&token=${encodeURIComponent(state.settings.token)}`;
  const res = await fetch(url, { redirect: 'follow' });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error === 'token' ? 'Token não confere com o do Apps Script' : (data.error || 'Erro'));
  const wb = parseWorkbook(data.tabs);
  if (!wb.cycles.length) throw new Error('Não encontrei nenhuma aba de ciclo na planilha');
  mergeImport(state, wb);
  state.settings.lastPull = Date.now();
  save(state);
  return wb;
}

function brDate(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function sessionRows(s) {
  const dur = s.start && s.end ? Math.round((s.end - s.start) / 60000) : '';
  const vol = s.sets.reduce((a, x) => a + (x.load || 0) * (x.reps || 0), 0);
  const painVals = Object.values(s.pain || {});
  const treino = [s.id, brDate(s.date), s.dayLabel, s.week || '', s.start ? fmtClock(s.start) : '', s.start ? fmtClock(s.end) : '', dur, s.sets.length, Math.round(vol),
    painVals.length ? Math.max(...painVals) : '', [s.note, s.cardio ? `Cardio ${s.cardio.min} min (${s.cardio.type})` : ''].filter(Boolean).join(' · '), s.cycleId, s.dayId, s.start || '', s.end || '', JSON.stringify(s.pain || {})];
  const series = s.sets.map((x, n) => [s.id, brDate(s.date), s.dayLabel, x.name, x.key, x.plannedKey || x.key, x.i, x.load ?? '', x.reps ?? '',
    x.secs ?? '', x.effort != null ? EFFORTS[x.effort].label : '', fmtClock(x.ts), x.ts || '']);
  return { treino, series };
}

export async function push(state) {
  if (!ready(state)) return { skipped: true };
  const sessions = state.dirty.sessions.map(id => state.sessions.find(s => s.id === id)).filter(Boolean).filter(s => s.end);
  const weights = state.dirty.weights.map(d => state.weights.find(w => w.date === d)).filter(Boolean);
  if (!sessions.length && !weights.length) return { nothing: true };
  const body = {
    token: state.settings.token,
    sessions: sessions.map(sessionRows),
    weights: weights.map(w => [brDate(w.date), `${w.kg}kg`]),
  };
  const res = await fetch(state.settings.syncUrl, { method: 'POST', body: JSON.stringify(body) });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error === 'token' ? 'Token não confere' : (data.error || 'Erro ao enviar'));
  const sentS = new Set(sessions.map(s => s.id));
  const sentW = new Set(weights.map(w => w.date));
  state.dirty.sessions = state.dirty.sessions.filter(id => !sentS.has(id));
  state.dirty.weights = state.dirty.weights.filter(d => !sentW.has(d));
  state.settings.lastSync = Date.now();
  save(state);
  return { sent: sessions.length, weights: weights.length };
}
