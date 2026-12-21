/**
 * Sincronização do app de treino com esta planilha.
 *
 * Como instalar (uma vez só):
 * 1. Na planilha: Extensões > Apps Script. Apague o conteúdo e cole este arquivo.
 * 2. No app, em Ajustes, toque em "Gerar token", copie e cole entre as aspas abaixo.
 * 3. Implantar > Nova implantação > tipo "App da Web".
 *    Executar como: Eu. Quem pode acessar: Qualquer pessoa. Implantar e autorizar.
 * 4. Copie a URL que termina em /exec e cole no app, em Ajustes.
 *
 * O que ele faz:
 * - GET  ?action=pull&token=...  devolve o conteúdo de todas as abas (o app lê plano, histórico e peso)
 * - POST {token, sessions, weights}  grava treinos em App_Treinos e App_Series e o peso na aba Peso
 * Sem o token certo, não lê nem grava nada.
 */
const TOKEN = 'COLE_AQUI_O_TOKEN_DO_APP';

// Opcional: um script só para várias pessoas (testes em casa). Cada token abre a planilha de uma pessoa:
// { 'token-da-pessoa': 'ID da planilha (o trecho entre /d/ e /edit no endereço)' }
// Nesse modo o script pode ficar solto (script.google.com > Novo projeto), fora de qualquer planilha.
const USERS = {};

function book_(t) {
  if (Object.prototype.hasOwnProperty.call(USERS, t)) return SpreadsheetApp.openById(USERS[t]);
  return SpreadsheetApp.getActiveSpreadsheet();
}

const TREINOS_HEADER = ['id', 'data', 'treino', 'semana', 'inicio', 'fim', 'duracao_min', 'series', 'volume_kg',
  'dor_joelho_max', 'notas', 'ciclo_id', 'treino_id', 'inicio_ts', 'fim_ts', 'dor_json'];
const SERIES_HEADER = ['id_treino', 'data', 'treino', 'exercicio', 'chave', 'chave_planejada', 'serie', 'carga_kg', 'reps',
  'segundos', 'esforco', 'horario', 'horario_ts'];

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function okToken_(t) {
  if (t && Object.prototype.hasOwnProperty.call(USERS, t)) return true;
  return TOKEN && TOKEN !== 'COLE_AQUI_O_TOKEN_DO_APP' && t === TOKEN;
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (!okToken_(p.token)) return json_({ ok: false, error: 'token' });
  const ss = book_(p.token);
  const tabs = {};
  ss.getSheets().forEach(function (s) { tabs[s.getName()] = s.getDataRange().getDisplayValues(); });
  return json_({ ok: true, tabs: tabs });
}

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'json' }); }
  if (!okToken_(body.token)) return json_({ ok: false, error: 'token' });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = book_(body.token);
    const sessions = body.sessions || [];
    if (sessions.length) {
      upsertById_(sheet_(ss, 'App_Treinos', TREINOS_HEADER), sessions.map(function (s) { return s.treino; }));
      replaceSeries_(sheet_(ss, 'App_Series', SERIES_HEADER), sessions);
    }
    if ((body.weights || []).length) upsertWeights_(ss, body.weights);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function sheet_(ss, name, header) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function writeText_(sh, row, values) {
  const r = sh.getRange(row, 1, values.length, values[0].length);
  r.setNumberFormat('@');
  r.setValues(values.map(function (v) { return v.map(function (c) { return c === null || c === undefined ? '' : String(c); }); }));
}

function upsertById_(sh, rows) {
  const last = sh.getLastRow();
  const ids = last > 1 ? sh.getRange(2, 1, last - 1, 1).getDisplayValues().map(function (r) { return r[0]; }) : [];
  rows.forEach(function (row) {
    const idx = ids.indexOf(String(row[0]));
    if (idx >= 0) writeText_(sh, idx + 2, [row]);
    else { writeText_(sh, sh.getLastRow() + 1, [row]); ids.push(String(row[0])); }
  });
}

function replaceSeries_(sh, sessions) {
  const incoming = {};
  sessions.forEach(function (s) { incoming[String(s.treino[0])] = true; });
  const last = sh.getLastRow();
  const width = SERIES_HEADER.length;
  let keep = last > 1 ? sh.getRange(2, 1, last - 1, width).getDisplayValues() : [];
  keep = keep.filter(function (r) { return !incoming[r[0]]; });
  let add = [];
  sessions.forEach(function (s) { add = add.concat(s.series); });
  const all = keep.concat(add);
  if (last > 1) sh.getRange(2, 1, last - 1, width).clearContent();
  if (all.length) writeText_(sh, 2, all);
}

function upsertWeights_(ss, weights) {
  let sh = ss.getSheetByName('Peso');
  if (!sh) sh = ss.insertSheet('Peso');
  const last = sh.getLastRow();
  const dates = last ? sh.getRange(1, 1, last, 1).getDisplayValues().map(function (r) { return r[0]; }) : [];
  weights.forEach(function (w) {
    const idx = dates.indexOf(w[0]);
    if (idx >= 0) sh.getRange(idx + 1, 2).setValue(w[1]);
    else { writeText_(sh, sh.getLastRow() + 1, [[w[0], w[1]]]); dates.push(w[0]); }
  });
}
