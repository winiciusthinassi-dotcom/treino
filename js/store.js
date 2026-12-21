// Estado salvo no próprio iPhone (localStorage) + fila do que falta sincronizar.
const KEY = 'treino.v1';

export function defaultState() {
  return {
    version: 1,
    plan: { cycles: [] },
    sessions: [],
    weights: [],
    exSettings: {},
    fixedSwaps: {}, // { [cicloId]: { [chavePlanejada]: chaveSubstituta } }
    settings: { syncUrl: '', token: '', weekOffset: 0, cycleId: null, lastSync: null, lastPull: null },
    dirty: { sessions: [], weights: [] },
    active: null,
  };
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    const s = JSON.parse(raw);
    const d = defaultState();
    return { ...d, ...s, settings: { ...d.settings, ...s.settings }, dirty: { ...d.dirty, ...s.dirty } };
  } catch {
    return defaultState();
  }
}

// Devolve false se o aparelho recusou gravar (sem espaço). O app avisa e os dados seguem na memória.
export function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function markDirty(state, kind, id) {
  if (!state.dirty[kind].includes(id)) state.dirty[kind].push(id);
}

// Junta o que veio da planilha com o que já está no aparelho.
// Sessões feitas no app (não importadas) nunca são apagadas; peso do aparelho vence em caso de conflito não sincronizado.
// Exercícios que a pessoa tirou do próprio plano: saem de day.items e ficam em day.hidden
// (voltam na posição original). Chave: "Rótulo do dia|chave do exercício", por ciclo.
export function applyHidden(state) {
  const H = state.settings.hiddenEx || {};
  for (const c of state.plan.cycles) {
    const set = new Set(H[c.id] || []);
    for (const d of c.days) {
      const all = [...d.items, ...(d.hidden || [])];
      all.forEach((it, i) => { if (it._i == null) it._i = i; });
      all.sort((a, b) => a._i - b._i);
      d.items = all.filter(it => !set.has(`${d.label}|${it.key}`));
      d.hidden = all.filter(it => set.has(`${d.label}|${it.key}`));
    }
  }
}

export function mergeImport(state, wb) {
  state.plan.cycles = wb.cycles;
  applyHidden(state);
  const local = new Map(state.sessions.map(s => [s.id, s]));
  const out = new Map();
  for (const s of wb.sessions) out.set(s.id, s);
  for (const s of local.values()) {
    if (s.imported) continue; // importadas são substituídas pela versão nova da planilha
    if (!out.has(s.id) || state.dirty.sessions.includes(s.id)) out.set(s.id, s);
  }
  state.sessions = [...out.values()];
  const wmap = new Map(wb.weights.map(w => [w.date, w]));
  for (const w of state.weights) if (!wmap.has(w.date) || state.dirty.weights.includes(w.date)) wmap.set(w.date, w);
  state.weights = [...wmap.values()].sort((a, b) => a.date.localeCompare(b.date));
  if (state.settings.cycleId && !wb.cycles.some(c => c.id === state.settings.cycleId)) state.settings.cycleId = null;
}
