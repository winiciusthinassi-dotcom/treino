// Converte as abas da planilha (valores como texto) em plano de treino, histórico e pesos.
import { keyForName, norm } from './catalog.js';

const WEEKDAYS = { dom: 0, seg: 1, ter: 2, qua: 3, qui: 4, sex: 5, sab: 6 };
const WEEKDAY_OFFSET = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 0: 6 }; // dias após a segunda-feira

export function parseNum(s) {
  if (s == null) return null;
  const m = String(s).replace(',', '.').match(/-?\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
}

// "16/09/2026" -> "2026-09-16"
export function parseDateBR(s) {
  const m = String(s || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return null;
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

export function addDays(iso, n) {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

function titleCase(s) {
  return s.toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase());
}

// "UPPER A (SEG)" -> { label: 'Upper A', weekday: 1 }; "A1 (UPPER)" -> { label: 'A1 · Upper', weekday: null }
export function parseDayLabel(raw) {
  const s = String(raw).trim();
  const m = s.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
  if (!m) return { label: titleCase(s), weekday: null };
  const inner = norm(m[2]).slice(0, 3);
  if (inner in WEEKDAYS) return { label: titleCase(m[1]), weekday: WEEKDAYS[inner] };
  return { label: `${m[1].toUpperCase()} · ${titleCase(m[2])}`, weekday: null };
}

// "6-8" -> {min:6,max:8,kind}, "30-45 s" -> time, "15" -> 15/15
export function parseReps(s) {
  const t = String(s || '').trim();
  const nums = (t.match(/\d+/g) || []).map(Number);
  const isTime = /\d\s*s\b|seg/.test(norm(t));
  if (!nums.length) return { min: null, max: null, kind: isTime ? 'time' : 'load' };
  return { min: nums[0], max: nums[nums.length - 1], kind: isTime ? 'time' : 'load' };
}

// "2-3 min" -> 120/180, "90 seg" -> 90/90, "60-90 s" -> 60/90
export function parseRest(s) {
  const t = norm(s);
  const nums = (t.match(/\d+/g) || []).map(Number);
  if (!nums.length) return { min: 90, max: 90 };
  const mult = /min/.test(t) ? 60 : 1;
  return { min: nums[0] * mult, max: nums[nums.length - 1] * mult };
}

// Carga e reps de uma semana -> lista de séries. Devolve null se marcada como "X" (pulada) ou vazia.
export function parseSets(loadStr, repsStr) {
  const L = String(loadStr || '').trim();
  const R = String(repsStr || '').trim();
  if ((!L || /^x$/i.test(L)) && (!R || /^x$/i.test(R))) return null;
  const loads = L && !/^x$/i.test(L) ? L.split('/').map(x => x.trim()) : [];
  const reps = R && !/^x$/i.test(R) ? R.split('/').map(x => x.trim()) : [];
  const n = Math.max(loads.length, reps.length);
  const sets = [];
  let lastLoad = null;
  for (let i = 0; i < n; i++) {
    const lRaw = loads[i];
    const rRaw = reps[i];
    let load = lRaw ? parseNum(lRaw) : null;
    if (load == null && loads.length && i >= loads.length) load = lastLoad; // menos cargas que reps: repete a última
    if (load != null) lastLoad = load;
    if (!rRaw && !lRaw) continue;
    const isTime = rRaw && /\d\s*s$/i.test(rRaw);
    const r = rRaw ? parseNum(rRaw) : null;
    if (r == null) continue; // série sem reps anotadas não conta
    const flag = /\*/.test((lRaw || '') + (rRaw || ''));
    sets.push({ load, reps: isTime ? null : r, secs: isTime ? r : null, flag });
  }
  return sets.length ? sets : null;
}

function findHeader(rows) {
  for (let i = 0; i < rows.length; i++) {
    if (rows[i] && norm(rows[i][0]) === 'dia' && rows[i].some(c => norm(c) === 'exercicio')) return i;
  }
  return -1;
}

function parseRules(textRows) {
  const text = textRows.map(r => (r || []).join(' ')).join('\n');
  const weekPct = {};
  const re = /semana (\d+)[^%\n]*?(\d+)\s*%/gi;
  let m;
  while ((m = re.exec(norm(text)))) {
    if (!(m[1] in weekPct)) weekPct[m[1]] = parseInt(m[2], 10) / 100;
  }
  const rules = {};
  const start = text.match(/in[ií]cio\s+(\d{1,2}\/\d{1,2}\/\d{4})/i);
  if (start) rules.start = parseDateBR(start[1]);
  const weeks = text.match(/(\d+)\s+semanas/i);
  if (weeks) rules.weeks = parseInt(weeks[1], 10);
  const wr = text.match(/peso entre\s+([\d,.]+)\s+e\s+([\d,.]+)\s*kg/i);
  if (wr) { rules.weightMin = parseNum(wr[1]); rules.weightMax = parseNum(wr[2]); }
  const pr = text.match(/(\d+)\s+a\s+(\d+)\s*g de prote/i);
  if (pr) { rules.protMin = +pr[1]; rules.protMax = +pr[2]; }
  const rir = /3 a 4 reps na reserva/i.test(text);
  rules.lightRir = rir ? '3–4' : null;
  // texto das regras numeradas, para exibir no app
  rules.text = textRows.map(r => (r || []).filter(Boolean).join(' ').trim()).filter(t => /^\d+\./.test(t));
  rules.weekPct = weekPct;
  // "Cardio: fixo, 15 min (seg, qua, sex)" | "Cardio: quando sobrar tempo" | "Cardio: desligado" -> padrão da pessoa
  const cm = text.match(/cardio:\s*(fixo|quando sobrar tempo|desligado)([^\n]*)/i);
  if (cm) {
    const rest = cm[2];
    const days = (rest.match(/\b(seg|ter|qua|qui|sex|s[aá]b|dom)\b/gi) || []).map(d => WEEKDAYS[norm(d).slice(0, 3)]);
    const mins = rest.match(/(\d+)\s*min/);
    const type = rest.match(/tipo:\s*([^.;\n]+)/i);
    rules.cardio = { mode: { fixo: 'fixed', 'quando sobrar tempo': 'spare', desligado: 'off' }[norm(cm[1])],
      fixedMin: mins ? +mins[1] : 15, days: days.length ? days : null, type: type ? type[1].trim() : 'Esteira inclinada' };
    // Por dia: "Cardio: fixo, seg 20 min HIIT; qua 25 min bicicleta"
    if (rest.includes(';')) {
      const perDay = {};
      for (const seg of rest.split(';')) {
        const wd = seg.match(/\b(seg|ter|qua|qui|sex|s[aá]b|dom)\b/i), m = seg.match(/(\d+)\s*min/);
        if (!wd || !m) continue;
        const t = seg.replace(wd[0], '').replace(m[0], '').replace(/tipo:/i, '').split(/\.\s/)[0].replace(/^[\s,.:-]+|[\s,.:-]+$/g, '');
        perDay[WEEKDAYS[norm(wd[1]).slice(0, 3)]] = { min: +m[1], type: t || rules.cardio.type };
      }
      const ks = Object.keys(perDay).map(Number);
      if (ks.length) Object.assign(rules.cardio, { perDay, days: ks, fixedMin: perDay[ks[0]].min, type: perDay[ks[0]].type });
    }
  }
  return rules;
}

// Converte uma aba de ciclo em { cycle, sessions }
export function parseCycleTab(name, rows, cycleId, fallbackStart) {
  const h = findHeader(rows);
  if (h < 0) return null;
  const header = rows[h].map(norm);
  const col = (n) => header.indexOf(n);
  const cDay = col('dia'), cOrd = col('ordem'), cEx = col('exercicio'), cSer = col('series'), cReps = col('reps'),
    cRest = col('descanso'), cRpe = col('rpe'), cInit = col('carga inicial'), cObs = header.findIndex(x => x.startsWith('observ')),
    cAlt = header.findIndex(x => x.startsWith('varia') || x.startsWith('alternativ'));
  const weekCols = [];
  header.forEach((x, i) => {
    const m = x.match(/^sem (\d+) - carga$/);
    if (m) weekCols.push({ week: +m[1], load: i, reps: header.indexOf(`sem ${m[1]} - reps`) });
  });

  const rules = parseRules(rows.slice(0, h));
  const start = rules.start || fallbackStart;
  const cycle = {
    id: cycleId, name, start, weeks: rules.weeks || weekCols.length || 4,
    weekPct: rules.weekPct, weightMin: rules.weightMin ?? null, weightMax: rules.weightMax ?? null,
    protMin: rules.protMin ?? null, protMax: rules.protMax ?? null, lightRir: rules.lightRir, rules: rules.text, cardio: rules.cardio || null,
    days: [],
  };
  const byDay = new Map();
  const sessions = [];
  let dayIndex = 0;
  for (let r = h + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    if (!row[cDay] || !row[cEx]) continue;
    const { label, weekday } = parseDayLabel(row[cDay]);
    let day = byDay.get(label);
    if (!day) {
      day = { id: `${cycleId}:${label}`, label, weekday, items: [], order: dayIndex++ };
      byDay.set(label, day);
      cycle.days.push(day);
    }
    const exName = String(row[cEx]).trim();
    const key = keyForName(exName);
    const reps = parseReps(row[cReps]);
    const rest = parseRest(row[cRest]);
    const initRaw = cInit >= 0 ? String(row[cInit] || '').trim() : '';
    const bw = /corporal/i.test(initRaw);
    let kind = reps.kind;
    if (kind !== 'time' && (bw || key === 'abd_infra')) kind = 'bw';
    if (key === 'prancha') kind = 'time';
    // Ordem "6A"/"6B": exercícios do mesmo bi-set (uma série de cada, descanso só depois do par)
    const ordRaw = cOrd >= 0 ? String(row[cOrd] || '').trim() : '';
    const gm = ordRaw.match(/^(\d+)\s*([a-z])$/i);
    day.items.push({
      key, name: exName, group: gm ? gm[1] : null, ord: ordRaw, sets: parseInt(row[cSer], 10) || 3, repMin: reps.min, repMax: reps.max, repText: String(row[cReps] || ''),
      restMin: rest.min, restMax: rest.max, restText: String(row[cRest] || ''), rpe: String(row[cRpe] || ''),
      initLoad: /\d/.test(initRaw) ? parseNum(initRaw) : null, initText: initRaw, note: cObs >= 0 ? String(row[cObs] || '') : '',
      kind,
      // Variações sugeridas pela planilha ("Agachamento Sumô, Búlgaro"): aparecem primeiro em Trocar
      alts: cAlt >= 0 ? String(row[cAlt] || '').split(/\s*(?:[,;]|\bou\b)\s*/i).map(x => x.trim()).filter(Boolean)
        .map(n => ({ key: keyForName(n), name: n })).filter(a => a.key !== key) : [],
    });
    // histórico por semana
    for (const wc of weekCols) {
      const sets = parseSets(row[wc.load], row[wc.reps]);
      if (!sets) continue;
      const wd = weekday ?? [1, 2, 4, 5, 6][day.order] ?? 1;
      const date = addDays(start, (wc.week - 1) * 7 + WEEKDAY_OFFSET[wd]);
      const sid = `imp:${cycleId}:${label}:w${wc.week}`;
      let s = sessions.find(x => x.id === sid);
      if (!s) {
        s = { id: sid, cycleId, dayId: day.id, dayLabel: label, week: wc.week, date, start: null, end: null, imported: true, sets: [], pain: {} };
        sessions.push(s);
      }
      sets.forEach((st, i) => s.sets.push({ key, plannedKey: key, name: exName, i: i + 1, load: st.load, reps: st.reps, secs: st.secs, effort: null, flag: st.flag }));
    }
  }
  return { cycle, sessions };
}

export function parseWeights(rows) {
  const out = [];
  for (const r of rows || []) {
    const date = parseDateBR(r && r[0]);
    const kg = parseNum(r && r[1]);
    if (date && kg && kg > 30 && kg < 300) out.push({ date, kg });
  }
  return out;
}

// Abas gravadas pelo próprio app (para restaurar em outro aparelho)
export function parseAppTabs(treinos, series) {
  const sessions = new Map();
  const H = (rows) => (rows && rows[0] ? rows[0].map(norm) : []);
  const ht = H(treinos);
  const g = (row, h, name) => row[h.indexOf(name)];
  for (const row of (treinos || []).slice(1)) {
    const id = g(row, ht, 'id');
    if (!id) continue;
    sessions.set(id, {
      id, cycleId: g(row, ht, 'ciclo_id'), dayId: g(row, ht, 'treino_id'), dayLabel: g(row, ht, 'treino'),
      week: +g(row, ht, 'semana') || null, date: parseDateBR(g(row, ht, 'data')) || g(row, ht, 'data'),
      start: +g(row, ht, 'inicio_ts') || null, end: +g(row, ht, 'fim_ts') || null, imported: false, sets: [],
      pain: safeJson(g(row, ht, 'dor_json')) || {}, note: g(row, ht, 'notas') || '',
    });
    // "Cardio 15 min (Esteira)" gravado nas notas volta como campo próprio
    const s = sessions.get(id), cm = s.note.match(/(?:^| · )Cardio (\d+) min \(([^)]*)\)/);
    if (cm) { s.cardio = { min: +cm[1], type: cm[2] }; s.note = s.note.replace(cm[0], '').replace(/^ · /, ''); }
  }
  const hs = H(series);
  const effortMap = { facil: 0, ok: 1, dificil: 2, falha: 3 };
  for (const row of (series || []).slice(1)) {
    const s = sessions.get(g(row, hs, 'id_treino'));
    if (!s) continue;
    s.sets.push({
      key: g(row, hs, 'chave'), plannedKey: g(row, hs, 'chave_planejada') || g(row, hs, 'chave'), name: g(row, hs, 'exercicio'),
      i: +g(row, hs, 'serie'), load: parseNum(g(row, hs, 'carga_kg')), reps: parseNum(g(row, hs, 'reps')), secs: parseNum(g(row, hs, 'segundos')),
      effort: effortMap[norm(g(row, hs, 'esforco'))] ?? null, ts: +g(row, hs, 'horario_ts') || null,
    });
  }
  return [...sessions.values()];
}

function safeJson(s) { try { return s ? JSON.parse(s) : null; } catch { return null; } }

// Entrada: { nomeDaAba: valores[][] }. Saída: { cycles, sessions, weights }
export function parseWorkbook(tabs) {
  const names = Object.keys(tabs);
  const weights = parseWeights(tabs['Peso']);
  const firstWeight = weights.length ? weights.map(w => w.date).sort()[0] : null;
  const cycles = [];
  let sessions = [];
  // Ciclos: abas "Ciclo N" e a aba principal antiga (Ciclo 1), se tiver a tabela de treino
  const cycleTabs = [];
  for (const n of names) {
    const m = norm(n).match(/^ciclo (\d+)$/);
    if (m) cycleTabs.push({ n, num: +m[1] });
    else if (/^acompanhamento/i.test(n)) cycleTabs.push({ n, num: 1 });
  }
  cycleTabs.sort((a, b) => a.num - b.num);
  for (const { n, num } of cycleTabs) {
    if (cycleTabs.some(c => c.num === num && c.n !== n) && /^acompanhamento/i.test(n)) continue;
    const fallback = num === 1 ? (firstWeight || '2026-09-14') : null;
    const res = parseCycleTab(`Ciclo ${num}`, tabs[n], `c${num}`, fallback);
    if (!res || !res.cycle.start) continue;
    cycles.push(res.cycle);
    sessions = sessions.concat(res.sessions);
  }
  const appSessions = parseAppTabs(tabs['App_Treinos'], tabs['App_Series']);
  return { cycles, sessions: sessions.concat(appSessions), weights };
}
