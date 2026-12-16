/**
 * Painel CASA · Script do Excel "LerRelatorio"
 * Lê o relatório gerencial de indicadores (Admissão ou Serviços, um mês por arquivo) do jeito que chega
 * e devolve os indicadores e os valores de cada consultor em JSON. Mesmas regras do painel (assets/desempenho.js):
 * acha a aba com MATRÍCULA + CONSULTOR, reconhece os blocos (Chamadas, TMA, Aceite, Matrícula, Retenção…) e os tipos.
 * pasta = caminho da pasta do arquivo (diz se é Admissão ou Serviços).
 */
type Celula = string | number | boolean;
interface Metrica { coluna: number; grupo: string; sub: string; gOrig: string; sOrig: string; ref: string; tipo: string; sentido: number; rotulo: string; }
interface Linha { mat: string; id: string; nome: string; supervisor: string; ies: string; status: string; v: { [rotulo: string]: number | string }; }

// modelo conhecido do relatório (copiado de assets/desempenho.js): [grupo, título na base, [coluna, tipo, sentido]]
interface Seq { g: string; t: string; s: string; tipo: string; sentido: number; }
const MODELO_BASE: [string, string, [string, string, number][]][] = [["Geral", "VIEW GERAL", [["quartil geral", "quartil", -1]]], ["Chamadas", "CHAMADAS ATENDIDAS", [["total", "somar", 1], ["inbound", "somar", 1], ["ligacao manual", "somar", 1], ["botmaker", "somar", 1], ["outbound", "somar", 1], ["outbound finalizadas", "somar", 1], ["outbound n finalizadas", "somar", 0], ["efetividade", "pct", 1]]], ["Shortcall", "SHORTCALL", [["outbound", "pct", -1], ["inbound", "pct", -1]]], ["TMA", "TEMPO MÉDIO DE ATENDIMENTO - TMA", [["inbound", "tempoMedio", 0], ["ligacao manual", "tempoMedio", 0], ["botmaker", "tempoMedio", 0], ["outbound", "tempoMedio", 0], ["outbound finalizadas", "tempoMedio", 0], ["outbound n finalizadas", "tempoMedio", 0]]], ["Pós-chamada", "TEMPO DE TABULAÇÃO - PÓS CHAMADA", [["total", "tempoMedio", -1], ["inbound", "tempoMedio", -1], ["ligacao manual", "tempoMedio", -1], ["outbound", "tempoMedio", -1], ["outbound finalizadas", "tempoMedio", -1], ["outbound n finalizadas", "tempoMedio", -1]]], ["Carga horária", "CARGA HORÁRIA", [["media", "tempoMedio", 1], ["total", "tempo", 1], ["esperado", "tempo", 0], ["dias esperados", "somar", 0]]], ["Ponto", "FORPONTO", [["abs", "pct", -1], ["quartil", "quartil", -1]]], ["C-SAT", "PESQUISA DE SATISFAÇÃO", [["c-sat envio", "pct", 1], ["c-sat nota", "pct", 1], ["c-sat bot", "pct", 1], ["c-sat final", "pct", 1], ["quartil", "quartil", -1]]], ["Qualidade", "QUALIDADE", [["nota supervisor", "pct", 1], ["nota monitor", "pct", 1], ["quartil", "quartil", -1]]], ["Aceite", "ACEITE", [["total", "somar", 1], ["quartil", "quartil", -1], ["gp", "somar", 1], ["ead", "somar", 1], ["gsp", "somar", 1]]], ["Matrícula", "MATRÍCULA", [["total", "somar", 1], ["quartil", "quartil", -1], ["gp", "somar", 1], ["ead", "somar", 1], ["gsp", "somar", 1], ["pead", "somar", 1]]], ["Pausa", "PAUSA", [["tempo em pausa", "pct", -1], ["media almoco", "tempoMedio", 0], ["media banheiro", "tempoMedio", -1], ["media canais digitais", "tempoMedio", 0], ["media falha sistemica", "tempoMedio", -1], ["media feedback", "tempoMedio", 0], ["ginastica laboral", "tempoMedio", 0], ["media lanche", "tempoMedio", -1], ["media particular", "tempoMedio", -1], ["media descanso", "tempoMedio", -1], ["media treinamento", "tempoMedio", 0]]], ["HubSpot", "HUBSPOT", [["criacao de lead", "pct", 1]]], ["Medicina", "MEDICINA", [["inscricao medicina", "somar", 1], ["quartil", "quartil", -1], ["matricula medicina", "somar", 1], ["quartil", "quartil", -1]]], ["Aderência", "ADERÊNCIA", [["aderencia", "pct", 1], ["quartil", "quartil", -1]]], ["Reingresso", "REINGRESSO", [["matricula gp", "somar", 1], ["matricula ead|gsp", "somar", 1]]], ["Aceite reingresso", "ACEITES REINGRESSO", [["aceites reingresso - gp", "somar", 1], ["aceites reingresso - ead", "somar", 1], ["aceites reingresso - gsp", "somar", 1], ["aceites reingresso - total", "somar", 1], ["quartil", "quartil", -1]]], ["Matrícula reingresso", "MATRÍCULA REINGRESSO", [["matricula reingresso - gp", "somar", 1], ["matricula reingresso - ead", "somar", 1], ["matricula reingresso - gsp", "somar", 1], ["matricula reingresso - total", "somar", 1], ["quartil", "quartil", -1]]], ["Retenção", "RETENÇÃO", [["revertidos", "somar", 1], ["quartil", "quartil", -1], ["cancelados", "somar", -1], ["quartil", "quartil", -1]]]];
const SEQ: Seq[] = []; MODELO_BASE.forEach(b => b[2].forEach(x => SEQ.push({ g: b[0], t: b[1], s: x[0], tipo: x[1], sentido: x[2] })));
const GRUPOS: [string, string][] = [["view geral", "Geral"], ["tabulacao", "Pós-chamada"], ["pos chamada", "Pós-chamada"], ["tempo medio de atendimento", "TMA"], ["tma", "TMA"], ["chamadas", "Chamadas"], ["shortcall", "Shortcall"], ["short call", "Shortcall"], ["carga horaria", "Carga horária"], ["forponto", "Ponto"], ["ponto", "Ponto"], ["pesquisa", "C-SAT"], ["satisfacao", "C-SAT"], ["qualidade", "Qualidade"], ["aceite", "Aceite"], ["matricula", "Matrícula"], ["pausa", "Pausa"], ["hubspot", "HubSpot"], ["medicina", "Medicina"], ["aderencia", "Aderência"], ["reingresso", "Reingresso"]];
const ACR: string[] = ["GP", "EAD", "GSP", "PEAD", "ABS", "TMA", "C-SAT", "CSAT", "NPS", "ID", "IES", "UVA", "UJ", "EAD|GSP"];

const OF_ID = ['matricula', 'id', 'consultor', 'supervisor', 'ies', 'status'];

function main(workbook: ExcelScript.Workbook, nomeArquivo: string, pasta: string): string {
  const mes = mesDoArquivo(nomeArquivo);
  if (!mes) throw new Error(`O nome do arquivo "${nomeArquivo}" não tem o mês (ex.: "Relatorio Admissao Novembro 2026.xlsx").`);
  const opPasta = opDe(pasta) || opDe(nomeArquivo);
  // abas com o relatório (MATRÍCULA + CONSULTOR no cabeçalho)
  const achadas: { ws: ExcelScript.Worksheet; iCab: number; op: string }[] = [];
  for (const ws of workbook.getWorksheets()) {
    const r = ws.getUsedRange(true); if (!r) continue;
    const topo = r.getAbsoluteResizedRange(Math.min(25, r.getRowCount()), Math.min(r.getColumnCount(), 300)).getValues();
    const iCab = topo.findIndex(l => { const c = l.map(chaveCab); return c.includes('matricula') && c.includes('consultor') && c.filter(x => x).length >= 8; });
    if (iCab >= 0) achadas.push({ ws, iCab: iCab, op: opDe(ws.getName()) });
  }
  if (!achadas.length) throw new Error('Não achei a aba do relatório (cabeçalho com MATRÍCULA e CONSULTOR).');
  const op = opPasta || achadas.map(a => a.op).find(x => !!x) || '';
  if (!op) throw new Error('Não sei se o relatório é de Admissão ou de Serviços: coloque o arquivo na pasta Admissao ou Servicos.');
  let usar = achadas.filter(a => a.op === op); if (!usar.length) usar = achadas.filter(a => !a.op);
  if (!usar.length) throw new Error(`O arquivo não tem aba de ${op}.`);
  const a = usar[0], r = a.ws.getUsedRange(true);
  const n = r.getRowCount(), nc = Math.min(r.getColumnCount(), 300);
  const linhas = r.getAbsoluteResizedRange(n, nc).getValues();
  const fmts = r.getAbsoluteResizedRange(Math.min(n, a.iCab + 200), nc).getNumberFormats();
  const mets = lerCabecalho(linhas, fmts, a.iCab);
  const dados = lerLinhas(linhas, a.iCab, mets);
  return JSON.stringify({ arquivo: nomeArquivo, op, mes, aba: a.ws.getName(), lidoEm: new Date().toISOString(),
    indicadores: mets.map((m, i) => ({ r: m.rotulo, g: m.grupo, s: m.sub, t: m.tipo, d: m.sentido, o: i + 1 })), linhas: dados });
}

/* ---------- textos ---------- */
const norm = (t: Celula | null | undefined): string => String(t === null || t === undefined ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const limparCab = (t: Celula): string => String(t === null || t === undefined ? '' : t).replace(/\s+/g, ' ').trim().replace(/[_ .]\d+$/, '').replace(/([A-Za-zÀ-ú])\d+$/, '$1').trim();
const chaveCab = (t: Celula): string => norm(limparCab(t)).replace(/ñ/g, 'n').replace(/\s*\|\s*/g, '|').replace(/[^a-z0-9|% -]/g, ' ').replace(/\s+/g, ' ').trim();
const grupoNome = (g: string): string => { const n = norm(g); if (!n) return ''; const a = GRUPOS.find(x => n.includes(x[0])); return a ? a[1] : g.charAt(0).toUpperCase() + g.slice(1).toLowerCase(); };
const subNome = (s: string): string => String(s).replace(/\s+/g, ' ').trim().split(' ').map((w, i) => { const u = w.toUpperCase(); const keep = ACR.indexOf(u) >= 0 || /^[A-Z]{2,4}(\|[A-Z]{2,4})+$/.test(w); const t = keep ? u : w.toLowerCase(); return i === 0 && !keep ? t.charAt(0).toUpperCase() + t.slice(1) : t; }).join(' ');
const opDe = (t: string): string => { const x = ' ' + norm(t).replace(/[^a-z0-9]+/g, ' ') + ' '; return / adm |admiss|capta/.test(x) ? 'Admissão' : / serv |servic|perman/.test(x) ? 'Serviços' : ''; };
const num = (v: Celula | null): number | null => { if (v === null || v === undefined || v === '') return null; if (typeof v === 'number') return isFinite(v) ? v : null; const n = Number(String(v).replace(',', '.')); return isFinite(n) ? n : null; };
const ehTempo = (t: string): boolean => t === 'tempo' || t === 'tempoMedio';
const MESES_PT = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_C = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function mesDoArquivo(nome: string): string {
  const t = ' ' + norm(nome).replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, ' ') + ' ';
  let m = MESES_PT.findIndex(x => t.includes(' ' + x + ' ')); if (m < 0) m = MESES_C.findIndex(x => t.includes(' ' + x + ' '));
  const agora = new Date().toISOString().slice(0, 10); let ano = (t.match(/ (20\d\d) /) || [])[1];
  if (m < 0) { const x = t.match(/ (20\d\d) (\d{1,2}) | (\d{1,2}) (20\d\d) /); if (x) { ano = x[1] || x[4]; m = +(x[2] || x[3]) - 1; } }
  if (m < 0 || m > 11) return '';
  if (!ano) { ano = agora.slice(0, 4); if (`${ano}-${String(m + 1).padStart(2, '0')}` > agora.slice(0, 7)) ano = String(+ano - 1); }
  return `${ano}-${String(m + 1).padStart(2, '0')}`;
}

/* ---------- tipos e conversão ---------- */
function tipoDe(g: string, sk: string, valores: Celula[]): string {
  if (/^quartil/.test(sk)) return 'quartil';
  if (g === 'TMA' || g === 'Pós-chamada') return 'tempoMedio';
  if (g === 'Carga horária') return /dias/.test(sk) ? 'somar' : /media/.test(sk) ? 'tempoMedio' : 'tempo';
  if (g === 'Pausa') return /tempo em pausa|%/.test(sk) ? 'pct' : 'tempoMedio';
  if (['Shortcall', 'Ponto', 'C-SAT', 'Qualidade', 'Aderência', 'HubSpot'].indexOf(g) >= 0) return 'pct';
  if (/efetividade|%|taxa|conversao|percentual/.test(sk)) return 'pct';
  const xs = valores.filter(v => v !== null && v !== undefined && String(v).trim() !== '');
  if (xs.some(v => typeof v === 'string' && /%$/.test(v.trim()))) return 'pct';
  if (xs.some(v => typeof v === 'string' && /^\d+:\d{2}(:\d{2})?$/.test(v.trim()))) return 'tempoMedio';
  if (xs.length && xs.every(v => typeof v === 'string' && num(v) === null)) return 'texto';
  return 'somar';
}
function converter(tipo: string, v: Celula): number | string | null {
  if (v === null || v === undefined || (typeof v === 'string' && !v.trim())) return null;
  if (tipo === 'quartil' || tipo === 'texto') { const t = String(v).trim(); return /^(na|n\/a|-|—)$/i.test(t) ? null : tipo === 'quartil' ? t.toUpperCase() : t; }
  if (ehTempo(tipo)) {
    if (typeof v === 'number') return Math.round(v * 86400);
    const m = String(v).trim().match(/^(\d+):(\d{1,2}):(\d{1,2})$/); if (m) return +m[1] * 3600 + +m[2] * 60 + +m[3];
    const n = num(v); return n === null ? null : Math.round(n * 86400);
  }
  if (tipo === 'pct') {
    if (typeof v === 'number') return +(Math.abs(v) > 1.5 ? v / 100 : v).toFixed(5);
    const s = String(v).trim(), n = num(s.replace('%', '')); if (n === null) return null;
    return +((/%/.test(s) || Math.abs(n) > 1.5) ? n / 100 : n).toFixed(5);
  }
  const n = typeof v === 'number' ? v : num(v); return n === null ? null : +n.toFixed(4);
}
const fmtTipo = (f: string): string => /%/.test(f) ? 'pct' : /(^|[^a-z])(h|\[h\])+:mm|mm:ss/i.test(f) ? 'tempo' : '';

/* ---------- cabeçalho: blocos (linha de cima) + colunas ---------- */
function lerCabecalho(linhas: Celula[][], fmts: string[][], iCab: number): Metrica[] {
  const cab = linhas[iCab] || [];
  let grp: Celula[] = [], melhor = 0;
  for (let k = 1; k <= 3 && iCab - k >= 0; k++) {
    const l = linhas[iCab - k] || [];
    const n = l.filter(c => c && GRUPOS.some(x => norm(String(c)).includes(x[0]))).length;
    if (n > melhor) { melhor = n; grp = l; }
  }
  const usarLinhaGrupo = melhor >= 3, n = Math.max(cab.length, grp.length);
  const mets: Metrica[] = [], usadasSeq: number[] = []; let g = '', ptr = 0, idsVistos = 0;
  const fmtCol = (j: number): string => { const c: { [k: string]: number } = {}; for (let r = iCab + 1; r < fmts.length; r++) { const t = fmtTipo(String((fmts[r] || [])[j] || '')); if (t) c[t] = (c[t] || 0) + 1; } let m = '', q = 0; Object.keys(c).forEach(k => { if (c[k] > q) { q = c[k]; m = k; } }); return m; };
  for (let j = 0; j < n; j++) {
    const sRaw = String(cab[j] === undefined ? '' : cab[j]).trim(), gRaw = usarLinhaGrupo ? String(grp[j] === undefined ? '' : grp[j]).trim() : '';
    if (gRaw) g = gRaw;
    if (!sRaw) continue;
    const sOrig = limparCab(sRaw), sk = chaveCab(sRaw);
    if (mets.length && !linhas.slice(iCab + 1).some(l => l[j] !== null && l[j] !== undefined && String(l[j]).trim() !== '')) continue;
    if (!mets.length && OF_ID.indexOf(sk) >= 0) { idsVistos++; continue; }
    let tpl: Seq | null = null;
    if (usarLinhaGrupo && g) { const gn = grupoNome(g); let i = SEQ.findIndex((x, i2) => i2 >= ptr && x.g === gn && x.s === sk); if (i < 0) i = SEQ.findIndex(x => x.g === gn && x.s === sk); if (i >= 0) { tpl = SEQ[i]; ptr = i + 1; } }
    else {
      let i = SEQ.findIndex((x, k) => k >= ptr && usadasSeq.indexOf(k) < 0 && x.s === sk);
      if (i < 0) i = SEQ.findIndex((x, k) => usadasSeq.indexOf(k) < 0 && x.s === sk);
      if (i >= 0) { tpl = SEQ[i]; usadasSeq.push(i); ptr = i + 1; }
    }
    const grupo = tpl ? tpl.g : (usarLinhaGrupo && g ? grupoNome(g) : 'Outros');
    const fm = fmtCol(j);
    let tipo = tpl ? tpl.tipo : /^quartil/.test(sk) ? 'quartil' : fm === 'pct' ? 'pct' : fm === 'tempo' ? 'tempoMedio' : tipoDe(grupo, sk, linhas.slice(iCab + 1, iCab + 400).map(l => l[j]));
    if (tpl && fm === 'pct' && tipo === 'somar') tipo = 'pct';
    if (tpl && fm === 'tempo' && tipo === 'somar') tipo = 'tempoMedio';
    const ant = mets.filter(m => m.grupo === grupo && m.tipo !== 'quartil').pop();
    mets.push({ coluna: j, grupo, sub: subNome(sOrig), gOrig: tpl ? tpl.t : (usarLinhaGrupo && g ? g : 'OUTROS'), sOrig: sOrig.toUpperCase(), ref: ant ? ant.sub : '', tipo, sentido: tpl ? tpl.sentido : (tipo === 'quartil' ? -1 : 0), rotulo: '' });
  }
  // Serviços: 2º bloco de aceites/matrículas reingresso = calouros; quartil depois de revertidos/cancelados = retenção; 2º par = taxas
  const vistoS: { [k: string]: boolean } = {};
  mets.forEach((m, i) => {
    const sk = chaveCab(m.sOrig), ant = mets[i - 1];
    const blocoR = sk.match(/^(aceites|matricula) reingresso/);
    if (blocoR) { const base = blocoR[1] === 'aceites' ? 'Aceite' : 'Matrícula', k = base + '|' + sk;
      if (vistoS[k]) { m.grupo = base + ' calouros'; m.gOrig = (base === 'Aceite' ? 'ACEITES' : 'MATRÍCULA') + ' CALOUROS'; m.sub = m.sub.replace(/reingresso/i, 'calouros'); m.sOrig = m.sOrig.replace(/REINGRESSO/i, 'CALOUROS'); m.tipo = 'somar'; m.sentido = 1; } else vistoS[k] = true; }
    if (/^(revertidos|cancelados)$/.test(sk)) { const rev = sk === 'revertidos';
      if (vistoS['r|' + sk]) { m.grupo = 'Retenção'; m.gOrig = 'RETENÇÃO'; m.sub = rev ? 'Taxa de revertido' : 'Taxa de cancelamento'; m.sOrig = m.sub.toUpperCase(); m.tipo = 'pct'; m.sentido = rev ? 1 : -1; }
      else { vistoS['r|' + sk] = true; m.grupo = 'Retenção'; m.gOrig = 'RETENÇÃO'; m.sentido = rev ? 1 : -1; } }
    if (m.tipo === 'quartil' && ant && ant.tipo !== 'quartil' && (/calouros/.test(ant.grupo) || ant.grupo === 'Retenção')) m.grupo = ant.grupo;
    if (m.tipo === 'quartil' && ant && ant.tipo !== 'quartil') m.ref = ant.grupo === m.grupo ? ant.sub : m.ref;
  });
  const qPorGrupo: { [g: string]: number } = {}; mets.forEach(m => { if (m.tipo === 'quartil') qPorGrupo[m.grupo] = (qPorGrupo[m.grupo] || 0) + 1; });
  const usados: string[] = [];
  mets.forEach(m => {
    let r = m.grupo === 'Geral' ? m.sub : `${m.grupo} · ${m.tipo === 'quartil' && qPorGrupo[m.grupo] > 1 && m.ref ? 'Quartil ' + m.ref.toLowerCase() : m.sub}`;
    if (usados.indexOf(r) >= 0) { let k = 2; while (usados.indexOf(r + ' ' + k) >= 0) k++; r = r + ' ' + k; }
    usados.push(r); m.rotulo = r;
  });
  return mets;
}

/* ---------- linhas: um registro por consultor (junta linhas repetidas) ---------- */
function lerLinhas(linhas: Celula[][], iCab: number, mets: Metrica[]): Linha[] {
  const cab = (linhas[iCab] || []).map(chaveCab), ix: { [k: string]: number } = {};
  // colunas de identificação: as que vêm antes do primeiro indicador
  const primeiro = mets.length ? mets[0].coluna : cab.length;
  OF_ID.forEach(k => { const i = cab.indexOf(k); if (i >= 0 && i < primeiro) ix[k] = i; });
  const cel = (l: Celula[], k: string): string => ix[k] === undefined ? '' : String(l[ix[k]] === null || l[ix[k]] === undefined ? '' : l[ix[k]]).trim();
  const out: Linha[] = [], porChave: { [k: string]: Linha } = {};
  for (const l of linhas.slice(iCab + 1)) {
    const mat = cel(l, 'matricula'), nome = cel(l, 'consultor');
    if (!nome && !mat) continue;
    if (/^(total|geral)/i.test(nome || mat)) continue;
    const k = mat || norm(nome);
    let alvo = porChave[k];
    if (!alvo) { alvo = { mat, id: cel(l, 'id'), nome: nome.toUpperCase(), supervisor: cel(l, 'supervisor').toUpperCase(), ies: cel(l, 'ies'), status: cel(l, 'status'), v: {} }; porChave[k] = alvo; out.push(alvo); }
    mets.forEach(mt => { let v = converter(mt.tipo, l[mt.coluna]); if (typeof v === 'number' && isFinite(v)) v = +v.toPrecision(7); if (v !== null && alvo.v[mt.rotulo] === undefined) alvo.v[mt.rotulo] = v; });
  }
  return out;
}
