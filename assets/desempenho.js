/* =========================================================
   Painel de Controle · Desempenho
   Importa qualquer relatório (Olos, HubSpot, ponto…) em planilha ou CSV,
   com um assistente que pergunta qual coluna identifica o consultor e o
   que somar/contar. Guarda só o total por consultor e mês (sem as linhas).
   ========================================================= */
(function () {
'use strict';
const A = window.APP;
const { $, $$, norm, num, fmt, esc, hoje, dataBR, cmpTxt, toast, ler, gravar } = A;
const KEY = 'inovacao_treinamento_desempenho_v1', KEY_Q = 'inovacao_treinamento_quadro_v1', KEY_OC = 'inovacao_treinamento_ocorrencias_v1', KEY_MON = 'inovacao_treinamento_monitorias_v1', KEY_AT = 'inovacao_treinamento_ativos_v1';
const vazio = () => ({ modelos: {}, dados: [], metas: {}, importacoes: [], grupos: {} });
// hora de importação de cada relatório · mês · operação (a sincronização usa para não perder nada)
const grupoDe = d => d.fonte + '|' + d.mes + '|' + (d.op || '');
function marcarGrupos(removidos, novos) { const t = new Date().toISOString(); D.grupos = D.grupos || {}; removidos.concat(novos).forEach(d => { D.grupos[grupoDe(d)] = t; }); }
let D = Object.assign(vazio(), ler(KEY, {}) || {});
// cópia de segurança no navegador (não é apagada ao sincronizar): se o servidor devolver menos do que foi importado, o site junta de volta
const KEY_COPIA = 'inovacao_treinamento_zcopia_desempenho';
// registro do que acontece com os relatórios (para diagnóstico; fica só neste navegador)
const KEY_LOG = 'inovacao_treinamento_zlog_desempenho';
function logDes(ev, extra) { try { const l = JSON.parse(localStorage.getItem(KEY_LOG) || '[]'); const d0 = ler(KEY, {}) || {}; const g = {}; (d0.dados || []).forEach(d => { const k = d.mes + '·' + (d.op || 'sem op'); g[k] = (g[k] || 0) + 1; }); l.push({ t: new Date().toLocaleString('pt-BR'), ev, extra: extra || null, grupos: g }); localStorage.setItem(KEY_LOG, JSON.stringify(l.slice(-60))); } catch (e) { /* segue */ } }
A.logDesempenho = logDes;
const salvar = () => { gravar(KEY, D); try { localStorage.setItem(KEY_COPIA, JSON.stringify(D)); } catch (e) { /* segue */ } };
/* linhas antigas (importadas antes de existir Admissão/Serviços, sem operação e com colunas em OUTROS) voltavam do servidor
   e se misturavam às novas. Quando o mês já tem a importação nova da operação, as antigas dessa operação saem (e não voltam). */
function limparAntigas() {
  const d0 = ler(KEY, {}) || {}; if (!Array.isArray(d0.dados) || !d0.dados.length) return;
  // a importação antiga pode ter ficado com outro "nome de relatório": compara só mês e operação
  const novas = new Set(d0.dados.filter(d => d.op).map(d => d.mes + '|' + d.op));
  const sai = d => !d.op && novas.has(d.mes + '|' + opDaLinha(d));
  const tirar = d0.dados.filter(sai); if (!tirar.length) return;
  const t = new Date().toISOString(); d0.grupos = d0.grupos || {};
  tirar.forEach(d => { d0.grupos[d.fonte + '|' + d.mes + '|'] = t; });
  d0.dados = d0.dados.filter(d => !sai(d));
  // relatório consolidado que ficou sem nenhuma linha (só o antigo) sai da lista
  Object.keys(d0.modelos || {}).forEach(f => { if (d0.modelos[f].consolidado && !d0.dados.some(d => d.fonte === f) && Object.keys(d0.modelos).length > 1) delete d0.modelos[f]; });
  gravar(KEY, d0); try { localStorage.setItem(KEY_COPIA, JSON.stringify(d0)); } catch (e) { /* segue */ }
  logDes('linhas antigas retiradas', tirar.length);
}
function restaurarDaCopia() {
  let c = null; try { c = JSON.parse(localStorage.getItem(KEY_COPIA) || 'null'); } catch (e) { return; }
  if (!c || !Array.isArray(c.dados) || !c.dados.length || !window.mesclarDes) return;
  const atual = ler(KEY, {}) || {};
  const kOf = d => d.fonte + '|' + d.mes + '|' + (d.op || ''), ga = atual.grupos || {}, gc = c.grupos || {};
  const tem = new Set((atual.dados || []).map(kOf));
  // relatório (mês · operação) que a cópia tem e o navegador perdeu, sem uma importação MAIS NOVA que o tenha apagado de propósito
  const falta = [...new Set(c.dados.map(kOf))].filter(k => !tem.has(k) && !(ga[k] && gc[k] && ga[k] > gc[k]));
  if (!falta.length) return;
  const t = new Date().toISOString(), c2 = { ...c, grupos: { ...gc } }; falta.forEach(k => { c2.grupos[k] = t; });
  const junto = mesclarDes(Object.assign(vazio(), atual), c2);
  gravar(KEY, junto); logDes('restaurado da cópia', falta);
  toast(`${falta.length} relatório(s) de desempenho recuperado(s) da cópia deste navegador; enviando ao servidor…`);
}
const pode = x => !window.NUVEM || !NUVEM.pode || NUVEM.pode(x);
const MESES = COMUM.MESES_CURTOS;
const mesTxt = m => COMUM.mes(m, 'curto');
const TIPOS = [['contar', 'Contar linhas'], ['contarSe', 'Contar linhas com valor…'], ['somar', 'Somar números'], ['media', 'Média dos números'], ['tempo', 'Somar tempo (hh:mm:ss)'], ['tempoMedio', 'Tempo médio (hh:mm:ss)'], ['pct', 'Percentual (linhas com valor ÷ total)']];

/* ---------------- consultores (BD) e identificação ---------------- */
function consultores() {
  const q = ler(KEY_Q, { itens: [] }) || { itens: [] };
  return (q.itens || []).concat(q.saidas || []);
}
function indice() {
  const m = new Map(), add = (k, c) => { if (k && !m.has(k)) m.set(k, c); };
  consultores().forEach(c => {
    add('m:' + String(c.mat || '').trim(), c); add('o:' + String(c.idOlos || '').trim(), c); add('h:' + String(c.hubspot || '').trim(), c);
    if (c.login) add('l:' + norm(c.login), c);
    if (c.email) { add('e:' + norm(c.email), c); add('l:' + norm(c.email.split('@')[0]), c); }
    add('n:' + norm(c.nome), c);
    const p = norm(c.nome).split(' ').filter(Boolean); if (p.length > 1) add('pu:' + p[0] + ' ' + p[p.length - 1], c);
  });
  m.delete('m:'); m.delete('o:'); m.delete('h:');
  return m;
}
// cadastro único (pessoas.js): matrícula, ligações manuais, nome e variações; o índice antigo fica de reserva
function identificar(v, idx) { const c = window.PESSOAS ? PESSOAS.achar(v) : null; return c || identificarAntigo(v, idx); }
function identificarAntigo(v, idx) {
  if (v === null || v === undefined) return null;
  const t = String(v).trim(); if (!t) return null;
  const n = norm(t);
  if (/@/.test(t)) return idx.get('e:' + n) || idx.get('l:' + norm(t.split('@')[0])) || null;
  if (/^\d+$/.test(t)) return idx.get('m:' + t) || idx.get('o:' + t) || idx.get('h:' + t) || null;
  const p = n.split(' ').filter(Boolean);
  return idx.get('n:' + n) || idx.get('l:' + n) || idx.get('l:' + n.replace(/\s+/g, '.')) || (p.length > 1 ? idx.get('pu:' + p[0] + ' ' + p[p.length - 1]) : null) || null;
}
A.consultoresBD = consultores;
// índice do BD em cache (refeito só quando o BD muda): importar milhares de linhas não trava
let idxCache = null, idxChave = '';
const indiceCache = () => { const t = localStorage.getItem(KEY_Q) || ''; const k = t.length + '|' + t.slice(0, 120) + t.slice(-120); if (!idxCache || k !== idxChave) { idxCache = indice(); idxChave = k; } return idxCache; };
A.identificarConsultor = v => identificar(v, indiceCache());
A.indiceConsultores = indiceCache; A.identificarCom = identificar;
/* operação (Admissão = Captação · Serviços = Permanência): do relatório importado ou do BD */
const opNorm = t => { const x = norm(t || ''); return /capta|admiss/.test(x) ? 'Admissão' : /perman|servic/.test(x) ? 'Serviços' : ''; };
// sem operação no relatório nem no BD: os relatórios antigos eram os de Admissão
const opDaLinha = d => d.op || (() => { const c = identificar(d.mat, indiceCache()) || identificar(d.nome, indiceCache()); return c ? opNorm(c.operacao || c.grupo) : ''; })() || 'Admissão';
const opCurta = o => o === 'Admissão' ? 'Adm.' : o === 'Serviços' ? 'Serv.' : '';
A.opDesempenho = opDaLinha;

/* ---------------- leitura de arquivos ---------------- */
async function lerArquivo(f, progresso) {
  if (/\.csv$|\.txt$/i.test(f.name)) return [{ nome: f.name, linhas: A.parseCSV(await f.text()) }];
  // se uma aba for o relatório de indicadores, lê só ela
  return XLSXLeitor.lerPlanilha(await f.arrayBuffer(), { progresso, escolher: previas => { const ds = acharConsolidados(previas); if (ds.length) return ds.map(d => previas[d.ia].nome); const d = null; return d ? [previas[d.ia].nome] : previas.map(a => a.nome); } });
}
function cabecalhoDe(linhas) {
  for (let i = 0; i < Math.min(30, linhas.length); i++) {
    const l = linhas[i] || []; const txt = l.filter(c => c !== null && c !== undefined && String(c).trim() !== '' && isNaN(+c));
    if (txt.length >= 2) return i;
  }
  return 0;
}
const segundos = v => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return v < 1 ? Math.round(v * 86400) : v; // fração de dia do Excel ou segundos
  const m = String(v).trim().match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/); if (!m) return num(v);
  return m[3] !== undefined ? +m[1] * 3600 + +m[2] * 60 + +m[3] : +m[1] * 60 + +m[2];
};
const hms = s => { if (s === null || s === undefined || !isFinite(s)) return '—'; s = Math.round(s); return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const mesDe = v => { const d = XLSXLeitor.dataExcel(v) || (typeof v === 'string' && (v.match(/^(\d{4}-\d{2})/) || [])[1] ? v.slice(0, 10) : ''); return d ? d.slice(0, 7) : ''; };
const ehTempo = t => t === 'tempo' || t === 'tempoMedio';
const valorTxt = (met, v) => v === null || v === undefined ? '—' : ehTempo(met.tipo) ? hms(v) : met.tipo === 'pct' ? fmt(v * 100, 1) + '%' : met.tipo === 'media' ? fmt(v, 2) : fmt(v, 0);

/* agrega as linhas do relatório por consultor e mês */
function processar(linhas, iCab, modelo, mesPadrao) {
  const cab = (linhas[iCab] || []).map(c => String(c ?? '').trim());
  const ix = nome => cab.indexOf(nome);
  const iC = ix(modelo.colConsultor), iD = modelo.colData ? ix(modelo.colData) : -1;
  const idx = indice(), grupos = new Map(), naoAchados = new Map(); let total = 0;
  for (const l of linhas.slice(iCab + 1)) {
    if (!l || !l.some(c => c !== null && c !== undefined && String(c).trim() !== '')) continue;
    const bruto = l[iC]; if (bruto === null || bruto === undefined || String(bruto).trim() === '') continue;
    total++;
    const c = identificar(bruto, idx);
    if (!c) { if (!(window.PESSOAS && PESSOAS.ignorado(bruto))) naoAchados.set(String(bruto).trim(), (naoAchados.get(String(bruto).trim()) || 0) + 1); continue; }
    const mes = (iD >= 0 && mesDe(l[iD])) || mesPadrao;
    const k = (c.mat || norm(c.nome)) + '|' + mes;
    if (!grupos.has(k)) grupos.set(k, { c, mes, linhas: [] });
    grupos.get(k).linhas.push(l);
  }
  const dados = [...grupos.values()].map(({ c, mes, linhas: ls }) => {
    const m = {};
    modelo.metricas.forEach(met => {
      const i = ix(met.coluna), vals = met.valores || [];
      const bate = l => vals.map(norm).includes(norm(l[i]));
      if (met.tipo === 'contar') m[met.rotulo] = ls.length;
      else if (met.tipo === 'contarSe') m[met.rotulo] = i < 0 ? 0 : ls.filter(bate).length;
      else if (met.tipo === 'pct') m[met.rotulo] = i < 0 || !ls.length ? null : ls.filter(bate).length / ls.length;
      else if (ehTempo(met.tipo)) { const xs = ls.map(l => segundos(l[i])).filter(v => v !== null && isFinite(v)); m[met.rotulo] = !xs.length ? null : met.tipo === 'tempo' ? xs.reduce((a, b) => a + b, 0) : xs.reduce((a, b) => a + b, 0) / xs.length; }
      else { const xs = ls.map(l => num(l[i])).filter(v => v !== null && isFinite(v)); m[met.rotulo] = !xs.length ? null : met.tipo === 'somar' ? xs.reduce((a, b) => a + b, 0) : xs.reduce((a, b) => a + b, 0) / xs.length; }
    });
    return { mat: c.mat || '', nome: c.nome, supervisor: c.supervisor || '', mes, fonte: modelo.fonte, m };
  });
  return { dados, total, naoAchados: [...naoAchados.entries()].sort((a, b) => b[1] - a[1]) };
}

/* ---------------- relatório consolidado de indicadores ----------------
   Uma linha por consultor, cabeçalho em dois níveis (grupo em cima, coluna
   embaixo): MATRÍCULA · ID · CONSULTOR · SUPERVISOR · IES · STATUS e depois os
   blocos (Chamadas, Shortcall, TMA, Pós-chamada, Carga horária, Ponto, C-SAT,
   Qualidade, Aceite, Matrícula, Pausa, HubSpot, Medicina, Aderência, Reingresso).
   Os valores já vêm calculados (Power Pivot): o site só guarda e cruza. */
const FONTE_PADRAO = 'Indicadores da operação';
const ID_COLS = ['matricula', 'id', 'consultor', 'supervisor', 'ies', 'status'];
const GRUPOS = [['view geral', 'Geral'], ['tabulacao', 'Pós-chamada'], ['pos chamada', 'Pós-chamada'], ['tempo medio de atendimento', 'TMA'], ['tma', 'TMA'], ['chamadas', 'Chamadas'], ['shortcall', 'Shortcall'], ['short call', 'Shortcall'], ['carga horaria', 'Carga horária'], ['forponto', 'Ponto'], ['ponto', 'Ponto'], ['pesquisa', 'C-SAT'], ['satisfacao', 'C-SAT'], ['qualidade', 'Qualidade'], ['aceite', 'Aceite'], ['matricula', 'Matrícula'], ['pausa', 'Pausa'], ['hubspot', 'HubSpot'], ['medicina', 'Medicina'], ['aderencia', 'Aderência'], ['reingresso', 'Reingresso']];
const ACR = new Set(['GP', 'EAD', 'GSP', 'PEAD', 'ABS', 'TMA', 'C-SAT', 'CSAT', 'NPS', 'ID', 'IES', 'UVA', 'UJ', 'EAD|GSP']);
const grupoNome = g => { const n = norm(g); if (!n) return ''; const a = GRUPOS.find(([k]) => n.includes(k)); return a ? a[1] : g.charAt(0).toUpperCase() + g.slice(1).toLowerCase(); };
/* nome curto para mostrar (sem "Grupo · Indicador"): Ponto · ABS → ABS; C-SAT · C-SAT final → C-SAT final; Aceite · Total → Aceite */
const SO_SUB = new Set(['Ponto', 'Qualidade', 'Retenção', 'Pausa', 'HubSpot', 'C-SAT', 'Aderência', 'Medicina', 'Pós-chamada', 'Carga horária', 'Reingresso']);
function rotCurto(m) {
  if (!m) return ''; const g = m.grupo || '', sub = String(m.sub || '').trim(), ns = norm(sub), ng = norm(g);
  if (g === 'Geral' || g === 'Outros') return sub || m.rotulo;
  if (m.tipo === 'quartil') return 'Quartil ' + (m.ref ? m.ref : g).replace(/^(.)/, c => c.toLowerCase()).replace(/^abs$/i, 'ABS');
  if (!sub || /^(total|media|qtd|quantidade|volume)$/.test(ns)) return g;
  if (ns.includes(ng) || ng.includes(ns) || SO_SUB.has(g)) return sub;
  return g + ' ' + (/^[A-Z0-9-]{2,}$/.test(sub) ? sub : sub.charAt(0).toLowerCase() + sub.slice(1));
}
const subNome = s => String(s).replace(/\s+/g, ' ').trim().split(' ').map((w, i) => { const u = w.toUpperCase(); const keep = ACR.has(u) || /^[A-Z]{2,4}(\|[A-Z]{2,4})+$/.test(w); const t = keep ? u : w.toLowerCase(); return i === 0 && !keep ? t.charAt(0).toUpperCase() + t.slice(1) : t; }).join(' ');
function acharConsolidados(abas) { const out = []; abas.forEach((a, ia) => { const d = acharConsolidado([a]); if (d) out.push({ ia, iCab: d.iCab }); }); return out; }
// aba "Performance Agentes - ADM OUT" → Admissão / outubro; "… SERV OUT" → Serviços
const opDaAba = t => { const x = ' ' + norm(t).replace(/[^a-z0-9]+/g, ' ') + ' '; return / adm |admiss|capta/.test(x) ? 'Admissão' : / serv |servic|perman/.test(x) ? 'Serviços' : ''; };
function acharConsolidado(abas) {
  for (let ia = 0; ia < abas.length; ia++) {
    const ls = abas[ia].linhas;
    for (let i = 0; i < Math.min(25, ls.length); i++) {
      const l = (ls[i] || []).map(c => chaveCab(c));
      if (l.includes('matricula') && l.includes('consultor') && l.filter(Boolean).length >= 8) return { ia, iCab: i };
    }
  }
  return null;
}
function tipoDe(g, sk, valores) {
  if (/^quartil/.test(sk)) return 'quartil';
  if (g === 'TMA' || g === 'Pós-chamada') return 'tempoMedio';
  if (g === 'Carga horária') return /dias/.test(sk) ? 'somar' : /media/.test(sk) ? 'tempoMedio' : 'tempo';
  if (g === 'Pausa') return /tempo em pausa|%/.test(sk) ? 'pct' : 'tempoMedio';
  if (['Shortcall', 'Ponto', 'C-SAT', 'Qualidade', 'Aderência', 'HubSpot'].includes(g)) return 'pct';
  if (/efetividade|%|taxa|conversao|percentual/.test(sk)) return 'pct';
  const xs = valores.filter(v => v !== null && v !== undefined && String(v).trim() !== '');
  if (xs.some(v => typeof v === 'string' && /%$/.test(v.trim()))) return 'pct';
  if (xs.some(v => typeof v === 'string' && /^\d+:\d{2}(:\d{2})?$/.test(v.trim()))) return 'tempoMedio';
  if (xs.length && xs.every(v => typeof v === 'string' && isNaN(num(v)))) return 'texto';
  return 'somar';
}
function converter(tipo, v) {
  if (v === null || v === undefined || (typeof v === 'string' && !v.trim())) return null;
  if (tipo === 'quartil' || tipo === 'texto') { const t = String(v).trim(); return /^(na|n\/a|-|—)$/i.test(t) ? null : tipo === 'quartil' ? t.toUpperCase() : t; }
  if (ehTempo(tipo)) {
    if (typeof v === 'number') return Math.round(v * 86400); // fração de dia do Excel
    const m = String(v).trim().match(/^(\d+):(\d{1,2}):(\d{1,2})$/); if (m) return +m[1] * 3600 + +m[2] * 60 + +m[3];
    const n = num(v); return n === null || !isFinite(n) ? null : Math.round(n * 86400);
  }
  if (tipo === 'pct') {
    if (typeof v === 'number') return +(Math.abs(v) > 1.5 ? v / 100 : v).toFixed(5);
    const s = String(v).trim(), n = num(s.replace('%', '')); if (n === null || !isFinite(n)) return null;
    return +((/%/.test(s) || Math.abs(n) > 1.5) ? n / 100 : n).toFixed(5);
  }
  const n = typeof v === 'number' ? v : num(v); return n === null || !isFinite(n) ? null : +n.toFixed(4);
}
/* modelo conhecido da base de indicadores: [grupo, título na base, [coluna, tipo, sentido]]
   sentido: 1 = quanto maior melhor · -1 = quanto menor melhor · 0 = neutro */
const OF = ['inbound', 'ligacao manual', 'botmaker', 'outbound', 'outbound finalizadas', 'outbound n finalizadas'];
const MODELO_BASE = [
  ['Geral', 'VIEW GERAL', [['quartil geral', 'quartil', -1]]],
  ['Chamadas', 'CHAMADAS ATENDIDAS', [['total', 'somar', 1], ...OF.map(x => [x, 'somar', x === 'outbound n finalizadas' ? 0 : 1]), ['efetividade', 'pct', 1]]],
  ['Shortcall', 'SHORTCALL', [['outbound', 'pct', -1], ['inbound', 'pct', -1]]],
  ['TMA', 'TEMPO MÉDIO DE ATENDIMENTO - TMA', OF.map(x => [x, 'tempoMedio', 0])],
  ['Pós-chamada', 'TEMPO DE TABULAÇÃO - PÓS CHAMADA', [['total', 'tempoMedio', -1], ...OF.filter(x => x !== 'botmaker').map(x => [x, 'tempoMedio', -1])]],
  ['Carga horária', 'CARGA HORÁRIA', [['media', 'tempoMedio', 1], ['total', 'tempo', 1], ['esperado', 'tempo', 0], ['dias esperados', 'somar', 0]]],
  ['Ponto', 'FORPONTO', [['abs', 'pct', -1], ['quartil', 'quartil', -1]]],
  ['C-SAT', 'PESQUISA DE SATISFAÇÃO', [['c-sat envio', 'pct', 1], ['c-sat nota', 'pct', 1], ['c-sat bot', 'pct', 1], ['c-sat final', 'pct', 1], ['quartil', 'quartil', -1]]],
  ['Qualidade', 'QUALIDADE', [['nota supervisor', 'pct', 1], ['nota monitor', 'pct', 1], ['quartil', 'quartil', -1]]],
  ['Aceite', 'ACEITE', [['total', 'somar', 1], ['quartil', 'quartil', -1], ['gp', 'somar', 1], ['ead', 'somar', 1], ['gsp', 'somar', 1]]],
  ['Matrícula', 'MATRÍCULA', [['total', 'somar', 1], ['quartil', 'quartil', -1], ['gp', 'somar', 1], ['ead', 'somar', 1], ['gsp', 'somar', 1], ['pead', 'somar', 1]]],
  ['Pausa', 'PAUSA', [['tempo em pausa', 'pct', -1], ['media almoco', 'tempoMedio', 0], ['media banheiro', 'tempoMedio', -1], ['media canais digitais', 'tempoMedio', 0], ['media falha sistemica', 'tempoMedio', -1], ['media feedback', 'tempoMedio', 0], ['ginastica laboral', 'tempoMedio', 0], ['media lanche', 'tempoMedio', -1], ['media particular', 'tempoMedio', -1], ['media descanso', 'tempoMedio', -1], ['media treinamento', 'tempoMedio', 0]]],
  ['HubSpot', 'HUBSPOT', [['criacao de lead', 'pct', 1]]],
  ['Medicina', 'MEDICINA', [['inscricao medicina', 'somar', 1], ['quartil', 'quartil', -1], ['matricula medicina', 'somar', 1], ['quartil', 'quartil', -1]]],
  ['Aderência', 'ADERÊNCIA', [['aderencia', 'pct', 1], ['quartil', 'quartil', -1]]],
  ['Reingresso', 'REINGRESSO', [['matricula gp', 'somar', 1], ['matricula ead|gsp', 'somar', 1]]],
  // relatório de Serviços (Permanência)
  ['Aceite reingresso', 'ACEITES REINGRESSO', [['aceites reingresso - gp', 'somar', 1], ['aceites reingresso - ead', 'somar', 1], ['aceites reingresso - gsp', 'somar', 1], ['aceites reingresso - total', 'somar', 1], ['quartil', 'quartil', -1]]],
  ['Matrícula reingresso', 'MATRÍCULA REINGRESSO', [['matricula reingresso - gp', 'somar', 1], ['matricula reingresso - ead', 'somar', 1], ['matricula reingresso - gsp', 'somar', 1], ['matricula reingresso - total', 'somar', 1], ['quartil', 'quartil', -1]]],
  ['Retenção', 'RETENÇÃO', [['revertidos', 'somar', 1], ['quartil', 'quartil', -1], ['cancelados', 'somar', -1], ['quartil', 'quartil', -1]]]
];
const SEQ = []; MODELO_BASE.forEach(([g, t, cs]) => cs.forEach(([s, tipo, sentido]) => SEQ.push({ g, t, s, tipo, sentido })));
// nome da coluna sem o sufixo que o Excel/Power Pivot põe nas repetidas (BOTMAKER_5, QUARTIL_16, INBOUND2…)
const limparCab = t => String(t ?? '').replace(/\s+/g, ' ').trim().replace(/[_ .]\d+$/, '').replace(/(?<=[A-Za-zÀ-ú])\d+$/, '').trim();
const chaveCab = t => norm(limparCab(t)).replace(/ñ/g, 'n').replace(/\s*\|\s*/g, '|').replace(/[^a-z0-9|% -]/g, ' ').replace(/\s+/g, ' ').trim();
function lerConsolidado(aba, iCab) {
  const cab = aba.linhas[iCab] || [];
  // linha dos grupos: a de cima (ou até 3 acima) que mais cita os blocos conhecidos
  let grp = [], melhor = 0;
  for (let k = 1; k <= 3 && iCab - k >= 0; k++) {
    const l = aba.linhas[iCab - k] || [];
    const n = l.filter(c => c && GRUPOS.some(([x]) => norm(String(c)).includes(x))).length;
    if (n > melhor) { melhor = n; grp = l; }
  }
  const usarLinhaGrupo = melhor >= 3;
  const n = Math.max(cab.length, grp.length);
  const ixId = {}, mets = [], usadasSeq = new Set(); let g = '', ptr = 0;
  const fmtCol = j => { const c = {}; for (let r = iCab + 1; r < Math.min(aba.linhas.length, iCab + 400); r++) { const t = aba.formatos && aba.formatos[r] && aba.formatos[r][j]; if (t) c[t] = (c[t] || 0) + 1; } const e = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return e ? e[0] : ''; };
  for (let j = 0; j < n; j++) {
    const sRaw = String(cab[j] ?? '').trim(), gRaw = usarLinhaGrupo ? String(grp[j] ?? '').trim() : '';
    if (gRaw) g = gRaw;
    if (!sRaw) continue;
    const sOrig = limparCab(sRaw), sk = chaveCab(sRaw);
    // colunas sem nenhum valor (blocos repetidos vazios, "Column65"…) não viram indicador
    if (mets.length && !aba.linhas.slice(iCab + 1).some(l => l && l[j] !== null && l[j] !== undefined && String(l[j]).trim() !== '')) continue;
    if (!mets.length && ID_COLS.includes(sk) && ixId[sk] === undefined) { ixId[sk] = j; continue; }
    // acha a coluna no modelo conhecido (pelo grupo da planilha, se houver, ou pela ordem)
    let tpl = null;
    if (usarLinhaGrupo && g) { const gn = grupoNome(g); const i = SEQ.findIndex((x, i2) => i2 >= ptr && x.g === gn && x.s === sk); const i3 = i >= 0 ? i : SEQ.findIndex(x => x.g === gn && x.s === sk); if (i3 >= 0) { tpl = SEQ[i3]; ptr = i3 + 1; } }
    else {
      // pela ordem do modelo; se a coluna estiver fora de ordem, procura no modelo inteiro uma ainda não usada
      let i = SEQ.findIndex((x, k) => k >= ptr && !usadasSeq.has(k) && x.s === sk);
      if (i < 0) i = SEQ.findIndex((x, k) => !usadasSeq.has(k) && x.s === sk);
      if (i >= 0) { tpl = SEQ[i]; usadasSeq.add(i); ptr = i + 1; }
    }
    const grupo = tpl ? tpl.g : (usarLinhaGrupo && g ? grupoNome(g) : 'Outros');
    const fm = fmtCol(j);
    let tipo = tpl ? tpl.tipo : /^quartil/.test(sk) ? 'quartil' : fm === 'pct' ? 'pct' : fm === 'tempo' ? 'tempoMedio' : tipoDe(grupo, sk, aba.linhas.slice(iCab + 1, iCab + 400).map(l => l && l[j]));
    if (tpl && fm === 'pct' && tipo === 'somar') tipo = 'pct'; // o formato da célula manda
    if (tpl && fm === 'tempo' && tipo === 'somar') tipo = 'tempoMedio';
    const ant = mets.filter(m => m.grupo === grupo && m.tipo !== 'quartil').pop();
    mets.push({ coluna: j, grupo, sub: subNome(sOrig), gOrig: tpl ? tpl.t : (usarLinhaGrupo && g ? g : 'OUTROS'), sOrig: sOrig.toUpperCase(), ref: ant ? ant.sub : '', tipo, sentido: tpl ? tpl.sentido : (tipo === 'quartil' ? -1 : 0) });
  }
  // Serviços: o 2º bloco de aceites/matrículas "reingresso" é o de calouros; o quartil logo depois de
  // revertidos/cancelados é da retenção; o 2º par revertidos/cancelados são as taxas (%)
  const vistoS = {};
  mets.forEach((m, i) => {
    const sk = chaveCab(m.sOrig), ant = mets[i - 1];
    const blocoR = sk.match(/^(aceites|matricula) reingresso/);
    if (blocoR) { const base = blocoR[1] === 'aceites' ? 'Aceite' : 'Matrícula', k = base + '|' + sk;
      if (vistoS[k]) { m.grupo = base + ' calouros'; m.gOrig = (base === 'Aceite' ? 'ACEITES' : 'MATRÍCULA') + ' CALOUROS'; m.sub = m.sub.replace(/reingresso/i, 'calouros'); m.sOrig = m.sOrig.replace(/REINGRESSO/i, 'CALOUROS'); m.tipo = 'somar'; m.sentido = 1; } else vistoS[k] = 1; }
    if (/^(revertidos|cancelados)$/.test(sk)) { const rev = sk === 'revertidos';
      if (vistoS['r|' + sk]) { m.grupo = 'Retenção'; m.gOrig = 'RETENÇÃO'; m.sub = rev ? 'Taxa de revertido' : 'Taxa de cancelamento'; m.sOrig = m.sub.toUpperCase(); m.tipo = 'pct'; m.sentido = rev ? 1 : -1; }
      else { vistoS['r|' + sk] = 1; m.grupo = 'Retenção'; m.gOrig = 'RETENÇÃO'; m.sentido = rev ? 1 : -1; } }
    if (m.tipo === 'quartil' && ant && ant.tipo !== 'quartil' && (/calouros/.test(ant.grupo) || ant.grupo === 'Retenção')) m.grupo = ant.grupo;
    if (m.tipo === 'quartil' && ant && ant.tipo !== 'quartil') m.ref = ant.grupo === m.grupo ? ant.sub : m.ref;
  });
  const qPorGrupo = {}; mets.forEach(m => { if (m.tipo === 'quartil') qPorGrupo[m.grupo] = (qPorGrupo[m.grupo] || 0) + 1; });
  const usados = new Set();
  mets.forEach(m => {
    let r = m.grupo === 'Geral' ? m.sub : `${m.grupo} · ${m.tipo === 'quartil' && qPorGrupo[m.grupo] > 1 && m.ref ? 'Quartil ' + m.ref.toLowerCase() : m.sub}`;
    if (m.tipo === 'quartil' && qPorGrupo[m.grupo] > 1 && m.ref) m.sOrig = 'QUARTIL ' + m.ref.toUpperCase();
    if (usados.has(r)) { let k = 2; while (usados.has(r + ' ' + k)) k++; r = r + ' ' + k; }
    usados.add(r); m.rotulo = r;
  });
  return { ixId, mets, reconhecidas: mets.filter(m => m.grupo !== 'Outros').length };
}
function processarConsolidado(aba, iCab, info, mes) {
  const idx = indice(), dados = [], fora = [], vistos = new Set(); let total = 0;
  const cel = (l, k) => info.ixId[k] === undefined ? null : l[info.ixId[k]];
  for (const l of aba.linhas.slice(iCab + 1)) {
    if (!l) continue;
    const mat = String(cel(l, 'matricula') ?? '').trim(), id = String(cel(l, 'id') ?? '').trim(), nome = String(cel(l, 'consultor') ?? '').trim();
    if (!nome && !mat) continue;
    if (/^(total|geral)/i.test(nome || mat)) continue;
    total++;
    const c = (window.PESSOAS && PESSOAS.achar({ mat, idOlos: id, nome })) || (mat && identificar(mat, idx)) || (id && idx.get('o:' + id)) || (nome && identificar(nome, idx)) || null;
    if (!c && window.PESSOAS && PESSOAS.ignorado(nome || mat)) { total--; continue; }
    const reg = { mat: (c && c.mat) || mat, nome: c ? c.nome : nome.toUpperCase(), supervisor: String(cel(l, 'supervisor') ?? '').trim().toUpperCase() || (c && c.supervisor) || '', ies: String(cel(l, 'ies') ?? '').trim(), status: String(cel(l, 'status') ?? '').trim(), mes, op: info.op || (c ? opNorm(c.operacao || c.grupo) : ''), v: {} };
    if (!c) reg.foraBD = true;
    const k = reg.mat || norm(reg.nome);
    // o mesmo consultor pode aparecer em mais de uma linha (ex.: Serviços traz a retenção num bloco à parte): junta os valores
    const alvo = vistos.has(k) ? dados.find(x => (x.mat || norm(x.nome)) === k) : reg;
    if (!vistos.has(k)) { vistos.add(k); if (!c) fora.push({ texto: nome || mat, mat: nome && mat ? mat : '' }); }
    info.mets.forEach(mt => { let v = converter(mt.tipo, l[mt.coluna]); if (typeof v === 'number' && isFinite(v)) v = +v.toPrecision(7); /* menos dígitos: o histórico ocupa menos espaço */ if (v !== null && (alvo.v[mt.rotulo] === undefined || alvo.v[mt.rotulo] === null)) alvo.v[mt.rotulo] = v; });
    if (alvo === reg) dados.push(reg);
  }
  return { dados, total, fora };
}
/* modelo do consolidado: a lista de indicadores só cresce (índices estáveis para os meses antigos) */
/* modelo do consolidado: as colunas do arquivo novo, na ordem dele, mais as antigas que ainda têm dados em outros meses.
   Os meses já guardados são regravados na nova ordem. */
function remontarModelo(fonte, mets, substitui) {
  if (typeof substitui === 'string') { const m0 = substitui; substitui = d => d.mes === m0; }
  const velho = D.modelos[fonte] && D.modelos[fonte].consolidado ? comIndice(D.modelos[fonte]) : [];
  const outros = D.dados.filter(d => d.fonte === fonte && !substitui(d));
  const obj = d => { const o = {}; velho.forEach(m => { const v = V(d, m); if (v !== null && v !== undefined) o[m.rotulo] = v; }); return o; };
  const antigos = outros.map(d => ({ d, o: obj(d) }));
  const novos = mets.map(m => ({ rotulo: m.rotulo, grupo: m.grupo, sub: m.sub, gOrig: m.gOrig, sOrig: m.sOrig, tipo: m.tipo, sentido: m.sentido }));
  velho.forEach(m => { if (!novos.some(x => x.rotulo === m.rotulo) && antigos.some(a => a.o[m.rotulo] !== undefined)) novos.push({ ...m }); });
  const md = { fonte, consolidado: true, metricas: novos }; comIndice(md);
  const cod = o => { const v = md.metricas.map(m => o[m.rotulo] ?? null); while (v.length && v[v.length - 1] === null) v.pop(); return v; };
  antigos.forEach(({ d, o }) => { d.v = cod(o); delete d.m; });
  return { md, cod };
}
function passoConsolidado(partes, op, avisos) {
  // importação por operação: tudo o que entra aqui é da operação escolhida (Admissão OU Serviços) e só ela é substituída
  const f = document.getElementById('desForm'), fonte = (partes[0] && partes[0].arq.fonte) || FONTE_PADRAO;
  const TT = { tempo: 'tempo', tempoMedio: 'tempo', pct: '%', quartil: 'quartil', texto: 'texto', somar: 'nº' };
  const lerUI = () => partes.forEach((p, i) => { const m = document.getElementById('dsMes' + i); if (m) p.mes = m.value; });
  const processar = () => partes.map(p => { p.info.op = op; const r = p.mes ? processarConsolidado(p.aba, p.det.iCab, p.info, p.mes) : { dados: [], fora: [], total: 0 }; return { ...p, r }; });
  let uiPes = null;
  const desenhar = () => {
    lerUI(); const rs = processar();
    rs.forEach((x, i) => { const el = document.getElementById('dsN' + i); if (el) el.textContent = x.mes ? x.r.dados.length : '—'; });
    const ok = rs.filter(x => x.mes && x.r.dados.length), tot = ok.reduce((a, x) => a + x.r.dados.length, 0), fora = ok.reduce((a, x) => a + x.r.fora.length, 0);
    const meses = [...new Set(ok.map(x => x.mes))].sort(), ja = meses.filter(m => D.dados.some(d => d.fonte === fonte && d.mes === m && opDaLinha(d) === op));
    document.getElementById('dsResumo').innerHTML = `<div class="an-chips"><span><small>Arquivos</small><b>${ok.length}</b></span><span><small>Meses</small><b>${meses.map(mesTxt).join(', ') || '—'}</b></span><span><small>Consultores</small><b>${tot}</b></span><span><small>Fora do BD</small><b>${fora}</b></span></div>
      ${ja.length ? `<p class="dica"><b>${op} já tem:</b> ${ja.map(mesTxt).join(', ')} — estes meses de ${op} serão substituídos. ${op === 'Admissão' ? 'Serviços' : 'Admissão'} não é alterado.</p>` : `<p class="dica">Entra só em ${op}. ${op === 'Admissão' ? 'Serviços' : 'Admissão'} não é alterado.</p>`}
      ${partes.some(p => !p.mes) ? '<p class="aviso-fluxo">Informe o mês dos arquivos sem mês no nome.</p>' : ''}
      ${fora ? `<div class="ps-box"><p class="aviso-fluxo">${G.ic('alert', '')} <b>${fora} consultor(es) do relatório não foram encontrados no BD.</b> Se quiser, escolha a pessoa de cada um (fica guardado para as próximas importações). Não é obrigatório para salvar.</p><div id="dsPessoas"></div></div>` : ''}`;
    G.icones(document.getElementById('dsResumo'));
    const itensF = []; const vf = new Set(); ok.forEach(x => x.r.fora.forEach(o => { const k = o.texto + '|' + o.mat; if (!vf.has(k)) { vf.add(k); itensF.push(o); } }));
    uiPes = itensF.length && window.PESSOAS ? PESSOAS.resolverUI(document.getElementById('dsPessoas'), itensF, falta => { const m_ = document.getElementById('dsMsg'); if (m_) { m_.textContent = falta ? `${falta} sem pessoa escolhida: entram como estão (dá para ligar depois em Configuração → Cadastro de pessoas).` : ''; m_.className = 'msg'; } }) : null;
    document.getElementById('dsSalvarC').disabled = !tot || partes.some(p => !p.mes);
    return ok;
  };
  const porGrupo = {}; partes.forEach(p => p.info.mets.forEach(m => { const g = porGrupo[m.grupo] = porGrupo[m.grupo] || new Map(); if (!g.has(m.rotulo)) g.set(m.rotulo, m); }));
  f.innerHTML = `<header class="cab-card"><span class="icb">${G.ic('check')}</span><div><h2>Importar ${esc(op)}</h2><p>${partes.length} arquivo(s) reconhecido(s) · o mês vem do nome de cada arquivo</p></div></header>
    ${avisos.length ? `<div class="aviso-fluxo">${avisos.map(esc).join('<br>')}</div>` : ''}
    <div class="tabela-wrap"><table class="tabela ds-abas"><thead><tr><th>Arquivo</th><th>Aba usada</th><th>Mês dos dados</th><th class="dir">Consultores</th></tr></thead><tbody>
      ${partes.map((p, i) => `<tr><td><b>${esc(p.arq.nome)}</b></td><td>${esc(p.aba.nome.trim())}</td><td><input type="month" id="dsMes${i}" value="${p.mes}"></td><td class="dir" id="dsN${i}"></td></tr>`).join('')}
    </tbody></table></div>
    <input type="hidden" id="dsFonteC" value="${esc(fonte)}">
    <div id="dsResumo"></div>
    <details class="ds-cols"><summary>Indicadores reconhecidos</summary><div class="ds-grupos">${Object.entries(porGrupo).map(([g, ms]) => { const l = [...ms.values()]; return `<div><b>${esc(l[0].gOrig || g)}</b><span>${l.map(m => `<small title="${esc(m.rotulo)}">${esc(m.sOrig || m.sub)} <i>${TT[m.tipo] || ''}</i></small>`).join('')}</span></div>`; }).join('')}</div></details>
    <div class="dlg-rod"><small class="msg" id="dsMsg"></small><span><button type="button" class="btn btn-sec" id="dsVoltar">Voltar</button> <button type="button" class="btn btn-pri" id="dsSalvarC">${G.ic('check')}Salvar em ${esc(op)}</button></span></div>`;
  G.icones(f);
  partes.forEach((_, i) => { document.getElementById('dsMes' + i).onchange = desenhar; });
  document.getElementById('dsVoltar').onclick = passo1;
  desenhar();
  document.getElementById('dsSalvarC').onclick = async () => {
    const nomeF = fonte, msg = document.getElementById('dsMsg');
    if (uiPes) { uiPes.gravar(); uiPes = null; }
    let rs = desenhar(); if (!rs.length) { msg.textContent = 'Nenhum arquivo com consultores para importar.'; msg.className = 'msg erro'; return; }
    const btS = document.getElementById('dsSalvarC'); btS.disabled = true;
    if (A.registrarImport) await A.registrarImport('desempenho', rs.map(x => x.arq.nome).join(', '), [], [...new Set(rs.map(x => x.mes))].sort(), rs.reduce((a, x) => a + x.r.total, 0), `${op} · ${[...new Set(rs.map(x => x.mes))].sort().map(mesTxt).join(', ')}`);
    btS.disabled = false; rs = desenhar();
    D = Object.assign(vazio(), ler(KEY, {}) || {});
    const uniao = [], vistos = new Set(); rs.forEach(x => x.info.mets.forEach(m => { if (!vistos.has(m.rotulo)) { vistos.add(m.rotulo); uniao.push(m); } }));
    const meses = [...new Set(rs.map(x => x.mes))].sort();
    // só esta operação, só estes meses
    const substitui = d => meses.includes(d.mes) && opDaLinha(d) === op;
    const { md, cod } = remontarModelo(nomeF, uniao, substitui);
    D.modelos[nomeF] = md;
    const pk = d => d.mes + '|' + (d.mat || norm(d.nome)), ja = new Set(), novos = [];
    rs.slice().reverse().forEach(x => x.r.dados.forEach(d => { const k = pk(d); if (ja.has(k)) return; ja.add(k); novos.push({ ...d, op, fonte: nomeF, v: cod(d.v) }); })); // o último arquivo do mesmo mês vale
    marcarGrupos(D.dados.filter(d => d.fonte === nomeF && substitui(d)), novos);
    D.dados = D.dados.filter(d => !(d.fonte === nomeF && substitui(d))).concat(novos);
    D.importacoes = [{ fonte: nomeF, op, arquivo: rs.map(x => x.arq.nome).join(', '), em: new Date().toISOString(), meses, linhas: rs.reduce((a, x) => a + x.r.total, 0), casados: novos.filter(d => !d.foraBD).length, naoAchados: novos.filter(d => d.foraBD).length }, ...(D.importacoes || [])].slice(0, 80);
    const tamD = JSON.stringify(D).length;
    if (tamD > 30000000) { msg.textContent = `O histórico ficaria grande demais (${fmt(tamD / 1048576, 1)} MB). Nada foi apagado.`; msg.className = 'msg erro'; D = Object.assign(vazio(), ler(KEY, {}) || {}); return; }
    salvar(); logDes('importado', { op, meses, linhas: novos.length }); dlg.close(); est.fonte = nomeF; est.opF = op; est.mes = meses[meses.length - 1]; est.grupo = 'Dashboard'; render();
    toast(`${op}: ${novos.length} consultor(es) · ${meses.map(mesTxt).join(', ')}`);
    if (window.NUVEM && NUVEM.ativo && NUVEM.ativo()) NUVEM.publicarAgora();
  };
}
/* mês pelo nome do arquivo (ex.: INDICADORES_OUTUBRO_2026.xlsx) */
const MESES_PT = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
function mesDoArquivo(nome) {
  const t = ' ' + norm(nome).replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, ' ') + ' ';
  let m = MESES_PT.findIndex(x => t.includes(' ' + x + ' ')); if (m < 0) m = MESES.findIndex(x => t.includes(' ' + x + ' '));
  const agora = hoje(); let ano = (t.match(/ (20\d\d) /) || [])[1];
  if (m < 0) { const x = t.match(/ (20\d\d) (\d{1,2}) | (\d{1,2}) (20\d\d) /); if (x) { ano = x[1] || x[4]; m = +(x[2] || x[3]) - 1; } }
  if (m < 0 || m > 11) return '';
  if (!ano) { ano = agora.slice(0, 4); if (`${ano}-${String(m + 1).padStart(2, '0')}` > agora.slice(0, 7)) ano = String(+ano - 1); }
  return `${ano}-${String(m + 1).padStart(2, '0')}`;
}

/* ---------------- leitura dos valores (formato novo e antigo) ---------------- */
const V = (d, mt) => !d.v ? (d.m ? d.m[mt.rotulo] ?? null : null) : Array.isArray(d.v) ? d.v[mt.i] ?? null : d.v[mt.rotulo] ?? null;
const comIndice = md => { const ms = (md && md.metricas) || []; ms.forEach((m, i) => { m.i = i; }); return ms; };
const RESUMO = [['Geral', 'quartil geral'], ['Chamadas', 'total'], ['Chamadas', 'efetividade'], ['TMA', 'outbound'], ['Pós-chamada', 'total'], ['Carga horária', 'total'], ['Ponto', 'abs'], ['C-SAT', 'c-sat final'], ['Qualidade', 'nota monitor'], ['Aceite', 'total'], ['Matrícula', 'total'], ['Aceite reingresso', 'aceites reingresso - total'], ['Matrícula reingresso', 'matricula reingresso - total'], ['Retenção', 'revertidos'], ['Retenção', 'cancelados'], ['Pausa', 'tempo em pausa'], ['HubSpot', 'criacao de lead'], ['Aderência', 'aderencia']];
const achar = (mets, g, s) => mets.find(m => m.grupo === g && norm(m.sub).startsWith(s) && m.tipo !== 'quartil');
// taxa de reversão/cancelamento calculada de revertidos e cancelados quando o relatório não traz a coluna
const TAXAS = new WeakMap();
const taxaCalc = (mets, g, s) => { if (g !== 'Retenção' || !/^taxa/.test(s) || !achar(mets, 'Retenção', 'revertidos') || !achar(mets, 'Retenção', 'cancelados')) return null;
  const rev = /revert/.test(s), c = TAXAS.get(mets) || {}; TAXAS.set(mets, c);
  return c[rev ? 'r' : 'c'] = c[rev ? 'r' : 'c'] || { rotulo: 'Retenção · ' + (rev ? 'Taxa de revertido' : 'Taxa de cancelamento'), grupo: 'Retenção', sub: rev ? 'Taxa de revertido' : 'Taxa de cancelamento', tipo: 'pct', sentido: rev ? 1 : -1, calc: true }; };
const acharT = (mets, g, s) => achar(mets, g, s) || taxaCalc(mets, g, s);
const resumoDe = mets => RESUMO.map(([g, s]) => g === 'Geral' ? mets.find(m => m.grupo === 'Geral' && norm(m.sub).startsWith(s)) : achar(mets, g, s)).filter(Boolean);
/* total da operação: soma para contagens; média ponderada para tempos médios e percentuais quando há base */
function pesoDe(mt, mets) {
  if (mt.grupo === 'TMA' || mt.grupo === 'Pós-chamada') return achar(mets, 'Chamadas', norm(mt.sub)) || null;
  if (mt.grupo === 'Ponto') return achar(mets, 'Carga horária', 'esperado') || null;
  if (mt.grupo === 'Chamadas' && /efetividade/.test(norm(mt.sub))) return achar(mets, 'Chamadas', 'outbound') || null;
  return null;
}
function agregar(mt, linhas, mets) {
  if (mt.tipo === 'quartil' || mt.tipo === 'texto') return null;
  // taxas da retenção: calculadas do total (revertidos ÷ pedidos), não pela média das taxas de cada um
  if (mt.grupo === 'Retenção' && /^taxa/.test(norm(mt.sub)) && mets) { const r = achar(mets, 'Retenção', 'revertidos'), c = achar(mets, 'Retenção', 'cancelados');
    if (r && c) { const sm = m => linhas.reduce((a, d) => { const v = V(d, m); return a + (typeof v === 'number' && isFinite(v) ? v : 0); }, 0); const R = sm(r), C = sm(c); return R + C ? (/revert/.test(norm(mt.sub)) ? R : C) / (R + C) : null; } }
  const xs = linhas.map(d => [V(d, mt), d]).filter(([v]) => v !== null && v !== undefined && isFinite(v));
  if (!xs.length) return null;
  if (['somar', 'tempo', 'contar', 'contarSe'].includes(mt.tipo)) return xs.reduce((a, [v]) => a + v, 0);
  const p = pesoDe(mt, mets || []);
  if (p) { let sw = 0, s = 0; xs.forEach(([v, d]) => { const w = V(d, p); if (w > 0) { sw += w; s += v * w; } }); if (sw) return s / sw; }
  return xs.reduce((a, [v]) => a + v, 0) / xs.length;
}
const tagQ = v => !v ? '<span class="zero">NA</span>' : `<span class="qt q${(String(v).match(/[1-4]/) || ['0'])[0]}">${esc(v)}</span>`;
const celula = (mt, v) => mt.tipo === 'quartil' ? tagQ(v) : mt.tipo === 'texto' ? esc(v ?? '—') : valorTxt(mt, v);

/* ---------------- dashboard do desempenho (guias de análise) ---------------- */
const fmtTipo = (mt, v) => v === null || v === undefined ? '—' : valorTxt(mt, v);
const curtoN = v => v >= 1e4 ? fmt(v / 1000, 0) + 'k' : v >= 1e3 ? fmt(v / 1000, 1) + 'k' : fmt(v, 0);
const GUIAS = [['geral', 'Visão geral', 'chart'], ['consultores', 'Consultores', 'users'], ['quartis', 'Quartis · Pit Stop', 'trophy'], ['supervisores', 'Supervisores', 'award'], ['organizacao', 'Organização', 'layers'], ['tempos', 'Tempos e pausas', 'clock'], ['evolucao', 'Evolução', 'activity'], ['analise', 'Análise completa', 'search'], ['tabela', 'Tabela', 'clipboard']];
// na seção Planejamento só ficam os painéis de gráficos (sem análise em texto e sem tabela)
const podePj = () => !A.secaoVisivel || A.secaoVisivel('planejamento');
const soGraficos = () => ['planejamento', 'supervisao'].includes(document.body.dataset.secao); // a supervisão vê o mesmo painel, só com a equipe dela
const guiasVis = () => soGraficos() ? GUIAS.filter(g => !['analise', 'tabela'].includes(g[0])) : GUIAS;
const mediaA = xs => { const v = xs.filter(x => x !== null && x !== undefined && isFinite(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const cardA = (ic, tit, sub, corpo, acoes = '') => `<article class="cartao"><header class="cab-card"><span class="icb">${G.ic(ic)}</span><div><h2>${tit}</h2><p>${sub}</p></div>${acoes ? `<div class="cab-acoes">${acoes}</div>` : ''}</header>${corpo}</article>`;
const tituloN = s => String(s || '').toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase()).replace(/\b(De|Da|Do|Dos|Das|E)\b/g, x => x.toLowerCase());
const curtoNome = n => { const p = tituloN(n).split(' '); return p.length > 1 ? p[0] + ' ' + p[p.length - 1][0] + '.' : p[0]; };
const mesesEntre = (a, b) => { if (!a) return null; const d1 = new Date(a), d2 = new Date(b); if (isNaN(d1)) return null; return Math.max(0, (d2.getFullYear() - d1.getFullYear()) * 12 + d2.getMonth() - d1.getMonth()); };

const iesDe = t => { const x = norm(t || ''); return x.includes('uva') ? 'UVA' : x.includes('unijorge') || /\buj\b/.test(x) ? 'UJ' : (String(t || '').trim().toUpperCase() || '—'); };
const ativoDes = d => !d.status || (/ativ/i.test(d.status) && !/inativ|deslig/i.test(d.status));
const quartilPos = (r, n) => r <= n / 4 ? 1 : r <= n / 2 ? 2 : r <= 3 * n / 4 ? 3 : 4;
const QMAP = new Map(); // quartis calculados (só em memória; não vão para o armazenamento)
const qChave = d => (d.mes || '') + '|' + (d.mat || norm(d.nome));
const GERAL_KS = ['abs', 'csat', 'qual', 'aceite', 'mat'];
function quartisDef(M) {
  return [['geral', 'Geral', null, 0, 'Geral'], ['qual', 'Qualidade', M('Qualidade', 'nota monitor'), 1, 'Qualidade'], ['abs', 'ABS', M('Ponto', 'abs'), -1, 'Ponto'], ['aceite', 'Aceite', M('Aceite', 'total') || M('Aceite reingresso', 'aceites reingresso - total'), 1, 'Aceite', false, M('Aceite reingresso', 'aceites reingresso - total')],
    ['csat', 'Pesquisa de satisfação', M('C-SAT', 'c-sat final'), 1, 'C-SAT', true], ['mat', 'Matrícula', M('Matrícula', 'total') || M('Matrícula reingresso', 'matricula reingresso - total'), 1, 'Matrícula', false, M('Matrícula reingresso', 'matricula reingresso - total')],
    ['insMed', 'Inscrição medicina', M('Medicina', 'inscricao medicina'), 1, 'Medicina', true], ['matMed', 'Matrícula medicina', M('Medicina', 'matricula medicina'), 1, 'Medicina', true],
    ['rev', 'Revertidos', M('Retenção', 'revertidos'), 1, 'Retenção'], ['canc', 'Cancelados', M('Retenção', 'cancelados'), -1, 'Retenção']]
    .filter(x => x[0] === 'geral' || x[2]).map(([k, rot, mt, dir, grupo, semZero, alt]) => ({ k, rot: mt && /reingresso/i.test(mt.grupo) ? rot + ' reingresso' : rot, mt, dir, grupo, semZero: !!semZero, alt: alt || null }))
    .filter((q, _, a) => q.k !== 'geral' || a.some(x => GERAL_KS.includes(x.k)));
}
const qkDe = m => { if (!m) return ''; if (m.qk) return m.qk; const g = m.grupo; if (g === 'Geral') return 'geral'; if (g === 'Ponto') return 'abs'; if (g === 'C-SAT') return 'csat'; if (g === 'Qualidade') return 'qual'; if (g === 'Aceite' || g === 'Aceite reingresso') return 'aceite'; if (g === 'Matrícula' || g === 'Matrícula reingresso') return 'mat'; if (g === 'Medicina') return /inscri/.test(norm(m.ref || m.rotulo)) ? 'insMed' : 'matMed'; if (g === 'Retenção') return /cancel/.test(norm(m.ref || m.rotulo)) ? 'canc' : 'rev'; return ''; };
function calcQuartis(dados, QDEF, iesTxt) {
  QMAP.clear(); dados.forEach(d => QMAP.set(qChave(d), { q: {}, r: {}, ies: iesDe(iesTxt(d)), op: opDaLinha(d) }));
  const porIes = {}; dados.filter(ativoDes).forEach(d => { const o = QMAP.get(qChave(d)), k = o.op + '|' + o.ies; // cada operação tem o seu ranking (como no relatório de cada uma)
 (porIes[k] = porIes[k] || []).push(d); });
  Object.entries(porIes).forEach(([gk, ls]) => { const serv = gk.startsWith('Serviços|');
    const posDe = (xs, asc) => { const ord = xs.map(x => x.v).sort((a, b) => asc ? a - b : b - a), pos = new Map(); ord.forEach((v, i) => { if (!pos.has(v)) pos.set(v, i + 1); }); return pos; };
    QDEF.filter(q => q.mt).forEach(q => {
      const mt = serv && q.alt ? q.alt : q.mt; // em Serviços, aceite e matrícula são os de reingresso
      const xs = ls.map(d => ({ d, v: V(d, mt) })).filter(x => x.v !== null && x.v !== undefined && isFinite(x.v) && (!q.semZero || x.v > 0));
      const pos = posDe(xs, q.dir < 0);
      xs.forEach(x => { const r = pos.get(x.v), o = QMAP.get(qChave(x.d)); o.r[q.k] = r; o.q[q.k] = quartilPos(r, xs.length); });
    });
    const ks = GERAL_KS.filter(k => QDEF.some(q => q.k === k)); if (!ks.length) return;
    const n = ls.length, xs = ls.map(d => ({ d, v: ks.reduce((a, k) => a + (QMAP.get(qChave(d)).r[k] || n), 0) })), pos = posDe(xs, true);
    xs.forEach(x => { QMAP.get(qChave(x.d)).q.geral = quartilPos(pos.get(x.v), n); });
  });
}
function dashboardDes(ctx) {
  const { todas, linhas, mesesAsc, mesAnt, base } = ctx;
  const opsN = (ctx.opsMes || []).length, separar = !est.opF && opsN > 1;
  // supervisor separado por operação (a mesma pessoa pode ter equipe em Admissão e em Serviços)
  const supK = d => (d.supervisor || '—') + (separar && opDaLinha(d) ? ' · ' + opDaLinha(d) : '');
  const supNome = (k, curto) => { const [n, o] = String(k).split(' · '); return (curto ? tituloN(n).split(' ')[0] : tituloN(n)) + (o ? (curto ? ' ' + opCurta(o) : ' · ' + o) : ''); };
  const M = (g, s) => achar(todas, g, s);
  const ag = (mt, ls) => mt ? agregar(mt, ls, todas) : null;
  const ant = mesAnt ? base(mesAnt) : [];
  const serie = mt => mesesAsc.map(m => ag(mt, base(m)));
  let qg = todas.find(m => m.tipo === 'quartil' && m.grupo === 'Geral');
  let qCols = todas.filter(m => m.tipo === 'quartil' && m.grupo !== 'Geral');
  // quartil da base; se a base não trouxer, o calculado pela regra do Relatório Ranking
  const qBase = todas.filter(m => m.tipo === 'quartil');
  const qn = (d, m) => { const k = String(V(d, m) || '').match(/[1-4]/); if (k) return +k[0]; const qk = qkDe(m);
    // Admissão e Serviços guardam o quartil de aceite/matrícula em colunas diferentes
    if (qk) for (const m2 of qBase) if (m2 !== m && qkDe(m2) === qk) { const k2 = String(V(d, m2) || '').match(/[1-4]/); if (k2) return +k2[0]; } const o = qk && QMAP.get(qChave(d)); return o ? o.q[qk] || 0 : 0; };
  const reA = M('Aceite reingresso', 'aceites reingresso - total'), reM = M('Matrícula reingresso', 'matricula reingresso - total');
  const soServ = est.opF === 'Serviços' || (!M('Aceite', 'total') && reA);
  const cTot = M('Chamadas', 'total'), aTot = (soServ && reA) || M('Aceite', 'total'), mTot = (soServ && reM) || M('Matrícula', 'total');
  const ader = M('Aderência', 'aderencia'), abs = M('Ponto', 'abs'), csat = M('C-SAT', 'c-sat final'), nmon = M('Qualidade', 'nota monitor'), efet = M('Chamadas', 'efetividade'), pausa = M('Pausa', 'tempo em pausa');
  // Serviços: quanto dos pedidos de cancelamento foi revertido
  const taxaRev = ls => { const r = ag(M('Retenção', 'revertidos'), ls), c = ag(M('Retenção', 'cancelados'), ls); return r === null && c === null ? null : (r || 0) + (c || 0) ? (r || 0) / ((r || 0) + (c || 0)) : null; };
  const conv = ls => { const a = ag(aTot, ls), m = ag(mTot, ls); return a ? m / a : null; };
  const mes = (linhas[0] || {}).mes || '';
  // cruzamento com as outras bases do site
  const q = ler(KEY_Q, {}) || {}, bd = new Map(); (q.itens || []).concat(q.saidas || []).forEach(c => { if (c.mat) bd.set('m:' + c.mat, c); bd.set('n:' + norm(c.nome), c); });
  const bdDe = d => bd.get('m:' + d.mat) || bd.get('n:' + norm(d.nome)) || {};
  const mons = (A.monitorias ? A.monitorias() : []).filter(m => (m.data || '').startsWith(mes));
  const monPor = {}; mons.forEach(m => { const k = norm(m.nome); (monPor[k] = monPor[k] || []).push(m.nota); });
  const ocs = ler(KEY_OC, []) || [], ini12 = (() => { const d = new Date(mes + '-01'); d.setMonth(d.getMonth() - 11); return d.toISOString().slice(0, 10); })();
  const ocPor = {}; ocs.forEach(o => { const k = norm(o.nome); const x = ocPor[k] = ocPor[k] || { faltas: 0, atest: 0, medidas: 0 }; if ((o.data || '').startsWith(mes)) { if (o.tipo === 'Falta') x.faltas++; if (o.tipo === 'Atestado') x.atest += o.dias || 1; } if (o.data >= ini12 && (o.tipo === 'Advertência' || o.tipo === 'Suspensão')) x.medidas++; });
  const fimMes = mes + '-28';
  /* Quartis (regra do Relatório Ranking - Gerencial): por IES, só ativos, RANK.EQ de cada indicador
     (ABS crescente; NPS/C-SAT, nota do monitor, aceite e matrícula decrescentes) e Q1 ≤ n/4, Q2 ≤ n/2, Q3 ≤ 3n/4, Q4.
     Quartil geral = posição da soma dos 5 ranks. */
  const QDEF = quartisDef(M);
  calcQuartis(D.dados.filter(d => d.fonte === est.fonte && d.mes === mes), QDEF, d => d.ies || (bdDe(d) || {}).ies || '');
  if (QDEF.length) {
    if (!qg) qg = { grupo: 'Geral', tipo: 'quartil', rotulo: 'Quartil geral', sub: 'Quartil geral', sOrig: 'QUARTIL GERAL', qk: 'geral', virtual: true };
    QDEF.forEach(q => { if (!qCols.some(m => qkDe(m) === q.k)) qCols.push({ grupo: q.grupo, tipo: 'quartil', rotulo: q.rot + ' · Quartil', sub: 'Quartil', sOrig: 'QUARTIL', gOrig: q.rot.toUpperCase(), qk: q.k, virtual: true }); });
  }
  const perfil = linhas.map(d => {
    const c = bdDe(d), o = ocPor[norm(d.nome)] || { faltas: 0, atest: 0, medidas: 0 }, nq = mediaA(monPor[norm(d.nome)] || []);
    const qs = qCols.map(m => qn(d, m)), q4 = qs.filter(x => x === 4).length, q1 = qs.filter(x => x === 1).length, qgv = qg ? qn(d, qg) : 0;
    const casa = mesesEntre(c.admissao, fimMes);
    const absV = abs ? V(d, abs) : null;
    let risco = 0; if (qgv === 4) risco += 30; else if (qgv === 3) risco += 15; risco += q4 * 6; risco += Math.min(20, (o.faltas + o.atest) * 5); risco += o.medidas * 10; if (nq !== null && nq < 85) risco += 10; if (absV !== null && absV > .1) risco += 10; if (casa !== null && casa < 3) risco += 5;
    return { d, c, o, nq, q4, q1, qgv, casa, turno: c.turno || '', ies: c.ies || d.ies || '', op: opDaLinha(d) || c.operacao || '', risco: Math.min(100, risco) };
  });
  const nivel = r => r >= 50 ? ['Alto', 'ruim'] : r >= 25 ? ['Médio', 'alerta'] : ['Baixo', 'bom'];
  if (!est.guia || !guiasVis().some(g => g[0] === est.guia)) est.guia = 'geral';
  const g = est.guia;
  let corpo = '', depois = () => {};
  const qDist = ls => [1, 2, 3, 4].map(n => qg ? ls.filter(d => qn(d, qg) === n).length : 0);
  const qBar = qs => `<div class="db-qbar">${qs.map((n, i) => n ? `<i class="q${i + 1}" style="flex:${n}" data-tip="Q${i + 1}: ${n}">${n}</i>` : '').join('')}</div>`;

  if (g === 'geral') {
    const q_ = qDist(linhas), qTot = q_.reduce((a, b) => a + b, 0);
    const grande = (rot, mt, ic, cor, custom) => {
      const v = custom ? custom.v : ag(mt, linhas), va = custom ? custom.va : ag(mt, ant), sp = custom ? custom.sp : serie(mt), tipo = custom ? custom.tipo : mt && mt.tipo;
      return `<div class="db-big" style="--c:${cor}"><span class="db-big-ic">${G.ic(ic)}</span><small>${esc(rot)}</small><b>${custom ? custom.txt(v) : fmtTipo(mt, v)}</b><div class="db-big-rod">${DB.delta(v, va, 1, tipo === 'pct' ? 'pct' : ehTempo(tipo) ? 'tempo' : 'n')}${DB.spark(sp, cor)}</div><em>${custom && custom.em ? custom.em : linhas.length && mt && mt.tipo === 'somar' ? fmt(v / linhas.length, 1) + ' por consultor' : '&nbsp;'}</em></div>`;
    };
    const GAUGES = [[ader, 'Aderência'], [csat, 'C-SAT final'], [nmon, 'Nota monitor'], [M('Qualidade', 'nota supervisor'), 'Nota supervisor'], [efet, 'Efetividade'], [M('HubSpot', 'criacao de lead'), 'Criação de lead'], [abs, 'Absenteísmo (ABS)'], [pausa, 'Tempo em pausa'], [M('Shortcall', 'outbound'), 'Shortcall outbound']];
    const gauges = GAUGES.filter(([mt]) => mt).map(([mt, rot]) => { const v = ag(mt, linhas); if (v === null) return ''; const meta = D.metas[mt.rotulo]; const mv = meta ? +meta.valor : null; const razao = mv ? (mt.sentido < 0 ? mv / (v || 1e-9) : v / mv) : null; return DB.medidor({ valor: v, texto: fmtTipo(mt, v), rotulo: rot, meta: mv, razao, cor: razao === null ? (mt.sentido < 0 ? '#eb6834' : '#2a78d6') : null, sub: `${DB.delta(v, ag(mt, ant), mt.sentido, 'pct')}${mv ? ` <span class="db-meta-t">meta ${fmt(mv * 100, 1)}%</span>` : ''}` }); }).join('');
    // destaques automáticos: maiores variações do mês
    const vari = todas.filter(m => m.tipo !== 'quartil' && m.tipo !== 'texto' && m.sentido).map(m => { const v = ag(m, linhas), va = ag(m, ant); if (v === null || va === null || !va) return null; const r = m.tipo === 'pct' ? (v - va) : (v - va) / Math.abs(va); return { m, v, va, r: r * m.sentido }; }).filter(Boolean).sort((a, b) => b.r - a.r);
    const insight = (x, bom) => `<li class="${bom ? 'bom' : 'ruim'}"><span>${bom ? '▲' : '▼'}</span><div><b>${esc(rotCurto(x.m))}</b><small>${fmtTipo(x.m, x.va)} → <b>${fmtTipo(x.m, x.v)}</b></small></div></li>`;
    const mix = (gr, subs) => subs.map((s, i) => { const mt = M(gr, s); return mt ? { rotulo: String(mt.sOrig || mt.sub).replace(/^.*REINGRESSO\s*-\s*/i, ''), valor: ag(mt, linhas) || 0, cor: DB.PAL[i] } : null; }).filter(Boolean);
    const riscoAlto = perfil.filter(p => p.risco >= 50).length;
    corpo = `
    <div class="db-hero">
      <div class="db-hero-q cartao">${DB.anel({ pct: qTot ? (q_[0] + q_[1]) / qTot : 0, titulo: 'Q1 + Q2', centro: qTot ? fmt((q_[0] + q_[1]) / qTot * 100, 0) + '%' : '—', sub: `${q_[0] + q_[1]} de ${qTot} consultores`, cor: '#1baf7a' })}
        <div class="db-qleg">${q_.map((n, i) => `<div><span class="qt q${i + 1}">Q${i + 1}</span><b>${n}</b><small>${qTot ? fmt(n / qTot * 100, 0) + '%' : ''}</small></div>`).join('')}<p>Quartil geral · ${riscoAlto} consultor(es) com risco alto</p></div></div>
      <div class="db-bigs">${cTot ? grande('Chamadas atendidas', cTot, 'headset', '#2a78d6') : ''}${M('Retenção', 'revertidos') ? grande('Revertidos', M('Retenção', 'revertidos'), 'check', '#0f9d58') : ''}${M('Retenção', 'cancelados') ? grande('Cancelados', M('Retenção', 'cancelados'), 'alert', '#d03b3b') : ''}${M('Retenção', 'revertidos') && M('Retenção', 'cancelados') ? grande('Taxa de reversão', null, 'target', '#1d4f91', { v: taxaRev(linhas), va: taxaRev(ant), sp: mesesAsc.map(m => taxaRev(base(m))), tipo: 'pct', txt: v => v === null ? '—' : fmt(v * 100, 1) + '%', em: 'revertidos ÷ (revertidos + cancelados)' }) : ''}${aTot ? grande(soServ ? 'Aceites reingresso' : 'Aceites', aTot, 'check', '#1baf7a') : ''}${mTot ? grande(soServ ? 'Matrículas reingresso' : 'Matrículas', mTot, 'award', '#8e44c9') : ''}${aTot && mTot ? grande('Conversão aceite → matrícula', null, 'target', '#eb6834', { v: conv(linhas), va: conv(ant), sp: mesesAsc.map(m => conv(base(m))), tipo: 'pct', txt: v => v === null ? '—' : fmt(v * 100, 1) + '%', em: 'matrículas ÷ aceites' }) : ''}</div>
    </div>
    ${gauges ? cardA('activity', 'Indicadores de qualidade e eficiência', `Operação no mês · ▲▼ contra ${mesAnt ? mesTxt(mesAnt) : 'o mês anterior (não importado)'}${Object.keys(D.metas).length ? ' · traço = meta' : ' · defina metas em Configuração para colorir pelo atingimento'}`, `<div class="db-gauges">${gauges}</div>`) : ''}
    ${vari.length ? cardA('sparkles', 'O que mudou no mês', `Maiores melhoras e pioras contra ${mesTxt(mesAnt)}`, `<div class="db-ins"><div><h3 class="db-h3">Melhorou</h3><ul>${vari.filter(x => x.r > 0).slice(0, 6).map(x => insight(x, true)).join('') || '<li class="dica">—</li>'}</ul></div><div><h3 class="db-h3">Piorou</h3><ul>${vari.filter(x => x.r < 0).reverse().slice(0, 6).map(x => insight(x, false)).join('') || '<li class="dica">—</li>'}</ul></div></div>`) : ''}
    <div class="pn-grade">
      ${cardA('target', 'Funil de produção', 'Do volume de chamadas até a matrícula', DB.funil([[cTot, 'Chamadas atendidas'], [M('Chamadas', 'outbound finalizadas'), 'Outbound finalizadas'], [aTot, soServ ? 'Aceites reingresso' : 'Aceites'], [mTot, soServ ? 'Matrículas reingresso' : 'Matrículas']].filter(x => x[0]).map(([mt, r], i) => ({ rotulo: r, valor: ag(mt, linhas) || 0, cor: ['#1d4f91', '#2a78d6', '#1baf7a', '#8e44c9'][i] }))))}
      ${cardA('layers', 'Composição', 'De onde vêm as chamadas, aceites e matrículas', `<h3 class="db-h3">Chamadas por canal</h3>${DB.empilhada(mix('Chamadas', ['inbound', 'ligacao manual', 'botmaker', 'outbound']))}<h3 class="db-h3">Aceites por produto</h3>${DB.empilhada((soServ ? mix('Aceite reingresso', ['aceites reingresso - gp', 'aceites reingresso - ead', 'aceites reingresso - gsp']) : mix('Aceite', ['gp', 'ead', 'gsp'])))}<h3 class="db-h3">Matrículas por produto</h3>${DB.empilhada((soServ ? mix('Matrícula reingresso', ['matricula reingresso - gp', 'matricula reingresso - ead', 'matricula reingresso - gsp']) : mix('Matrícula', ['gp', 'ead', 'gsp', 'pead'])))}`)}
    </div>`;
  }

  if (g === 'consultores') {
    const ordK = est.rxOrd || 'risco', dir = est.rxDir ?? -1;
    const valR = (p, k) => k === 'nome' ? p.d.nome : k === 'risco' ? p.risco : k === 'qg' ? (p.qgv || 9) : k === 'q4' ? p.q4 : k === 'nq' ? p.nq : k === 'falt' ? p.o.faltas + p.o.atest : k === 'med' ? p.o.medidas : k === 'casa' ? p.casa : k === 'conv' ? (V(p.d, aTot) ? V(p.d, mTot) / V(p.d, aTot) : null) : V(p.d, todas.find(m => m.rotulo === k) || {});
    const lista = [...perfil].sort((a, b) => { const x = valR(a, ordK), y = valR(b, ordK); return (typeof x === 'string' ? cmpTxt(x, y) : (x ?? -1e9) - (y ?? -1e9)) * dir; });
    const cols = [aTot, mTot, ader, abs, csat].filter(Boolean);
    const th = (k, t, tit = '') => `<th class="dir${ordK === k ? ' ord' : ''}" data-rx="${esc(k)}"${tit ? ` title="${esc(tit)}"` : ''}>${t}${ordK === k ? (dir > 0 ? ' ▲' : ' ▼') : ''}</th>`;
    // perfil Q1 x Q4
    const grp = n => perfil.filter(p => p.qgv === n);
    const cmp = (rot, f, fmtF) => { const a = mediaA(grp(1).map(f)), b = mediaA(grp(4).map(f)); return `<tr><td>${rot}</td><td class="dir"><b>${a === null ? '—' : fmtF(a)}</b></td><td class="dir"><b>${b === null ? '—' : fmtF(b)}</b></td></tr>`; };
    const turnos = [...new Set(perfil.map(p => p.turno).filter(Boolean))];
    corpo = `
    ${cardA('alert', 'Raio-X dos consultores', 'Cruza o relatório de indicadores com o BD, as monitorias e as ocorrências do site · risco = quartil, Q4, faltas, medidas, qualidade, ABS e tempo de casa · clique no nome para abrir a ficha', `<div class="tabela-wrap db-rx"><table class="tabela"><thead><tr>${th('nome', 'Consultor').replace('class="dir', 'class="')}${th('risco', 'Risco')}${th('qg', 'Quartil geral')}${th('q4', 'Qtd. Q4', 'em quantos indicadores está no Q4')}${cols.map(m => th(m.rotulo, esc(m.sOrig && !/^total$/i.test(m.sOrig) ? m.sOrig : (m.gOrig || m.grupo)), m.rotulo)).join('')}${aTot && mTot ? th('conv', 'Conversão') : ''}${th('nq', 'Nota qualidade', 'média das monitorias do mês (base de qualidade e site)')}${th('falt', 'Faltas/atest.', 'lançados no site no mês')}${th('med', 'Medidas 12m')}${th('casa', 'Tempo de casa')}</tr></thead>
      <tbody>${lista.map(p => { const [nv, cl] = nivel(p.risco); const cv = aTot && mTot && V(p.d, aTot) ? V(p.d, mTot) / V(p.d, aTot) : null; return `<tr><td data-nome="${esc(p.d.nome)}"><b>${esc(p.d.nome)}</b><small>${esc(p.d.supervisor)}${p.turno ? ' · ' + esc(p.turno) : ''}</small></td><td class="dir"><span class="tag ${cl}">${nv} · ${p.risco}</span></td><td class="dir">${p.qgv ? `<span class="qt q${p.qgv}">Q${p.qgv}</span>` : '—'}</td><td class="dir">${p.q4 ? `<b style="color:#d32f2f">${p.q4}</b>` : '<span class="zero">0</span>'}</td>${cols.map(m => `<td class="dir">${fmtTipo(m, V(p.d, m))}</td>`).join('')}${aTot && mTot ? `<td class="dir">${cv === null ? '—' : fmt(cv * 100, 1) + '%'}</td>` : ''}<td class="dir">${p.nq === null ? '—' : tagNotaD(p.nq)}</td><td class="dir">${p.o.faltas + p.o.atest || '<span class="zero">0</span>'}</td><td class="dir">${p.o.medidas ? `<span class="tag alerta">${p.o.medidas}</span>` : '<span class="zero">0</span>'}</td><td class="dir">${p.casa === null ? '—' : p.casa < 12 ? p.casa + ' m' : fmt(p.casa / 12, 1) + ' a'}</td></tr>`; }).join('')}</tbody></table></div>`)}
    <div class="pn-grade">
      ${cardA('users', 'Perfil do Q1 × Q4', 'Média dos consultores no melhor e no pior quarto do quartil geral', `<table class="tabela db-pq"><thead><tr><th></th><th class="dir"><span class="qt q1">Q1</span> ${grp(1).length}</th><th class="dir"><span class="qt q4">Q4</span> ${grp(4).length}</th></tr></thead><tbody>
        ${aTot ? cmp('Aceites', p => V(p.d, aTot), v => fmt(v, 1)) : ''}${mTot ? cmp('Matrículas', p => V(p.d, mTot), v => fmt(v, 1)) : ''}${ader ? cmp('Aderência', p => V(p.d, ader), v => fmt(v * 100, 1) + '%') : ''}${abs ? cmp('ABS', p => V(p.d, abs), v => fmt(v * 100, 1) + '%') : ''}
        ${cmp('Nota qualidade', p => p.nq, v => fmt(v, 1) + '%')}${cmp('Faltas/atestados no mês', p => p.o.faltas + p.o.atest, v => fmt(v, 1))}${cmp('Medidas (12 meses)', p => p.o.medidas, v => fmt(v, 1))}${cmp('Tempo de casa', p => p.casa, v => v < 12 ? fmt(v, 0) + ' meses' : fmt(v / 12, 1) + ' anos')}
        ${turnos.map(t => cmp('Turno ' + t, p => p.turno === t ? 1 : 0, v => fmt(v * 100, 0) + '%')).join('')}</tbody></table>`)}
      ${cardA('trophy', 'Destaques e atenção', 'Por indicador', `<div class="db-top" id="dbTop"></div>`, `<select id="dbInd" class="db-sel"></select>`)}
    </div>
    ${qCols.length ? cardA('layers', 'Mapa de quartis', 'Cada linha é um consultor e cada coluna um indicador · Q1 é o melhor quarto da operação, Q4 o pior', '<div id="dbQmapa"></div>', `<select id="dbQord" class="db-sel"><option value="geral">Ordenar pelo quartil geral</option><option value="q4"${est.qord === 'q4' ? ' selected' : ''}>Mais Q4 primeiro</option><option value="q1"${est.qord === 'q1' ? ' selected' : ''}>Mais Q1 primeiro</option></select>`) : ''}`;
    depois = () => {
      raiz.querySelectorAll('[data-rx]').forEach(x => x.onclick = () => { const k = x.dataset.rx; if (est.rxOrd === k) est.rxDir = -(est.rxDir ?? -1); else { est.rxOrd = k; est.rxDir = k === 'nome' || k === 'qg' ? 1 : -1; } render(); });
      // destaques
      const indOpc = todas.filter(m => m.tipo !== 'quartil' && m.tipo !== 'texto');
      if (!est.ind || !indOpc.some(m => m.rotulo === est.ind)) est.ind = (mTot || aTot || indOpc[0] || {}).rotulo;
      const sel = document.getElementById('dbInd'); sel.innerHTML = indOpc.map(m => `<option value="${esc(m.rotulo)}"${m.rotulo === est.ind ? ' selected' : ''}>${esc(rotCurto(m))}</option>`).join('');
      sel.onchange = e => { est.ind = e.target.value; render(); };
      const ind = indOpc.find(m => m.rotulo === est.ind);
      const ord = ind ? linhas.filter(d => V(d, ind) !== null).sort((a, b) => (V(b, ind) - V(a, ind)) * (ind.sentido < 0 ? -1 : 1)) : [];
      const card = (d, i, ruim) => `<li class="${ruim ? 'ruim' : 'bom'}" data-nome="${esc(d.nome)}"><span>${i + 1}</span><div><b>${esc(d.nome)}</b><small>${esc(d.supervisor)}</small></div><em>${fmtTipo(ind, V(d, ind))}</em></li>`;
      document.getElementById('dbTop').innerHTML = `<div><h3 class="db-h3">Top 5</h3><ol>${ord.slice(0, 5).map((d, i) => card(d, i)).join('')}</ol></div><div><h3 class="db-h3">Atenção</h3><ol>${ord.slice(-5).reverse().map((d, i) => card(d, i, true)).join('')}</ol></div>`;
      // mapa de quartis
      const elQ = document.getElementById('dbQmapa');
      if (elQ) {
        const qTodas = (qg ? [qg] : []).concat(qCols).filter(m => linhas.some(d => qn(d, m)));
        const rotQ = m => m.grupo === 'Geral' ? 'GERAL' : m.grupo === 'Outros' ? String(m.sOrig || m.sub).toUpperCase() : (m.gOrig || m.grupo).replace(/TEMPO MÉDIO DE ATENDIMENTO - /, '').replace(/PESQUISA DE SATISFAÇÃO/, 'C-SAT').toUpperCase() + (/quartil /i.test(m.sOrig || '') ? ' · ' + (m.sOrig || '').replace(/^QUARTIL /i, '').toLowerCase() : '');
        const qOrd = linhas.map(d => ({ d, qs: qTodas.map(m => qn(d, m)) })).sort((a, b) => est.qord === 'q4' ? b.qs.filter(x => x === 4).length - a.qs.filter(x => x === 4).length : est.qord === 'q1' ? b.qs.filter(x => x === 1).length - a.qs.filter(x => x === 1).length : ((a.qs[0] || 9) - (b.qs[0] || 9)) || cmpTxt(a.d.nome, b.d.nome));
        elQ.innerHTML = `<div class="tabela-wrap db-qmapa"><table><thead><tr><th>Consultor</th>${qTodas.map(m => `<th title="${esc(m.rotulo)}"><span>${esc(rotQ(m))}</span></th>`).join('')}<th>Q1</th><th>Q4</th></tr><tr class="db-qres"><td>% em Q4</td>${qTodas.map(m => { const v = linhas.filter(d => qn(d, m)).length, q4 = linhas.filter(d => qn(d, m) === 4).length; return `<td>${v ? fmt(q4 / v * 100, 0) + '%' : '—'}</td>`; }).join('')}<td></td><td></td></tr></thead>
          <tbody>${qOrd.map(({ d, qs }) => `<tr><td data-nome="${esc(d.nome)}"><b>${esc(d.nome)}</b><small>${esc(d.supervisor)}</small></td>${qs.map(x => `<td><i class="qc q${x}">${x ? 'Q' + x : '–'}</i></td>`).join('')}<td class="db-qn">${qs.filter(x => x === 1).length}</td><td class="db-qn r">${qs.filter(x => x === 4).length}</td></tr>`).join('')}</tbody></table></div>`;
        document.getElementById('dbQord').onchange = e => { est.qord = e.target.value; render(); };
      }
    };
  }

  if (g === 'analise') {
    // ---------- indicadores numéricos disponíveis para cruzar ----------
    const numericos = todas.filter(m => m.tipo !== 'quartil' && m.tipo !== 'texto' && linhas.some(d => V(d, m) !== null));
    const opts = numericos.map(m => ({ id: m.rotulo, rot: rotCurto(m), get: p => V(p.d, m), fmt: v => fmtTipo(m, v), mt: m }));
    if (perfil.some(p => p.nq !== null)) opts.push({ id: '__nq', rot: 'Monitorias · nota média do mês (qualidade)', get: p => p.nq === null ? null : p.nq / 100, fmt: v => fmt(v * 100, 1) + '%', mt: { tipo: 'pct', sentido: 1 } });
    if (perfil.some(p => p.casa !== null && p.casa !== undefined)) opts.push({ id: '__casa', rot: 'Tempo de casa (meses)', get: p => p.casa ?? null, fmt: v => fmt(v, 0) + ' m', mt: { tipo: 'somar', sentido: 0 } });
    const opt = id => opts.find(o => o.id === id);
    const pref = (...ms) => (ms.find(m => m && opt(m.rotulo)) || {}).rotulo;
    if (!opt(est.ax)) est.ax = pref(nmon, csat, abs, pausa) || (opts.find(o => o.id === '__nq') || opts[0] || {}).id;
    if (!opt(est.ay)) est.ay = pref(mTot, aTot, cTot) || (opts[1] || opts[0] || {}).id;
    if (!opt(est.ah)) est.ah = pref(aTot, mTot, cTot) || (opts[0] || {}).id;
    const pearson = (xs, ys) => { const n = xs.length; if (n < 4) return null; const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n; let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { const a = xs[i] - mx, b = ys[i] - my; sxy += a * b; sxx += a * a; syy += b * b; } return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null; };
    const forca = r => r === null ? 'sem dados suficientes' : Math.abs(r) >= .7 ? 'forte' : Math.abs(r) >= .4 ? 'moderada' : Math.abs(r) >= .2 ? 'fraca' : 'praticamente nenhuma';
    const pares = (ox, oy) => perfil.map(p => ({ p, x: ox.get(p), y: oy.get(p) })).filter(v => v.x !== null && v.y !== null && isFinite(v.x) && isFinite(v.y));
    // ---------- 1. o que mudou em relação ao mês anterior ----------
    const varias = mesAnt ? numericos.filter(m => m.sentido && m.tipo !== 'texto').map(m => { const a = ag(m, linhas), b = ag(m, ant); if (a === null || b === null || !b) return null; const rel = (a - b) / Math.abs(b); return { m, a, b, rel, bom: rel * m.sentido > 0 }; }).filter(x => x && isFinite(x.rel) && Math.abs(x.rel) >= .02) : [];
    const melhores = varias.filter(x => x.bom).sort((a, b) => Math.abs(b.rel) - Math.abs(a.rel)).slice(0, 5), piores = varias.filter(x => !x.bom).sort((a, b) => Math.abs(b.rel) - Math.abs(a.rel)).slice(0, 5);
    const rotM = m => rotCurto(m);
    const linhaVar = x => `<li><span>${esc(rotM(x.m))}</span><b>${fmtTipo(x.m, x.b)} → ${fmtTipo(x.m, x.a)}</b><em class="${x.bom ? 'b' : 'r'}">${x.rel > 0 ? '▲' : '▼'} ${fmt(Math.abs(x.rel) * 100, 1)}%</em></li>`;
    // ---------- 2. movimentação de quartil geral ----------
    const qAnt = new Map(); if (qg && mesAnt) ant.forEach(d => { const k = String(V(d, qg) || '').match(/[1-4]/); if (k) qAnt.set(d.mat || norm(d.nome), +k[0]); });
    const trans = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], subiram = [], cairam = []; let novos = 0;
    perfil.forEach(p => { const qa = qAnt.get(p.d.mat || norm(p.d.nome)), qb = p.qgv; if (!qb) return; if (!qa) { novos++; return; } trans[qa - 1][qb - 1]++; if (qb < qa) subiram.push({ p, qa, qb }); if (qb > qa) cairam.push({ p, qa, qb }); });
    const temTrans = qAnt.size && trans.flat().some(Boolean), maxT = Math.max(1, ...trans.flat());
    const matrizT = `<table class="an-trans"><thead><tr><th>Mês anterior ↓ · Agora →</th>${[1, 2, 3, 4].map(n => `<th><span class="qt q${n}">Q${n}</span></th>`).join('')}</tr></thead><tbody>${trans.map((l, i) => `<tr><th><span class="qt q${i + 1}">Q${i + 1}</span></th>${l.map((n, j) => `<td class="${j < i ? 'sobe' : j > i ? 'cai' : 'fica'}" style="--a:${n / maxT}">${n || ''}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    const listaMov = (xs, tit, cls) => `<div class="an-mov ${cls}"><h3 class="db-h3">${tit} (${xs.length})</h3>${xs.length ? `<ul>${xs.sort((a, b) => Math.abs(b.qa - b.qb) - Math.abs(a.qa - a.qb)).slice(0, 15).map(x => `<li data-nome="${esc(x.p.d.nome)}"><b>${esc(tituloN(x.p.d.nome))}</b><small>${esc(tituloN(x.p.d.supervisor))}</small><span><span class="qt q${x.qa}">Q${x.qa}</span> → <span class="qt q${x.qb}">Q${x.qb}</span></span></li>`).join('')}</ul>` : '<p class="dica">Ninguém.</p>'}</div>`;
    // ---------- 3. concentração (Pareto) ----------
    const oh = opt(est.ah), valsH = oh ? perfil.map(p => oh.get(p)).filter(v => v !== null && isFinite(v)) : [];
    const ordD = [...valsH].sort((a, b) => b - a), totH = ordD.reduce((a, b) => a + b, 0);
    const parte = f => { const n = Math.max(1, Math.round(ordD.length * f)); return totH ? ordD.slice(0, n).reduce((a, b) => a + b, 0) / totH : null; };
    let ac = 0, metade = 0; for (const v of ordD) { ac += v; metade++; if (totH && ac >= totH / 2) break; }
    const curva = [.1, .2, .3, .4, .5, .6, .7, .8, .9, 1].map(parte);
    // ---------- 4. distribuição ----------
    const vs = [...valsH].sort((a, b) => a - b), n = vs.length, media = n ? vs.reduce((a, b) => a + b, 0) / n : null, mediana = n ? (n % 2 ? vs[n >> 1] : (vs[n / 2 - 1] + vs[n / 2]) / 2) : null;
    const dp = n > 1 ? Math.sqrt(vs.reduce((a, b) => a + (b - media) ** 2, 0) / (n - 1)) : null, cv = media ? dp / Math.abs(media) : null;
    const nb = Math.min(8, Math.max(3, Math.round(Math.sqrt(n)))), lo = n ? vs[0] : 0, hi = n ? vs[n - 1] : 0, larg = (hi - lo) / nb || 1;
    const bins = Array.from({ length: nb }, (_, i) => ({ de: lo + i * larg, ate: lo + (i + 1) * larg, n: 0 })); vs.forEach(v => { const i = Math.min(nb - 1, Math.floor((v - lo) / larg)); bins[i].n++; });
    const zeros = valsH.filter(v => v === 0).length;
    // ---------- 5. correlações automáticas com o resultado ----------
    const alvo = opt(est.ay);
    const cors = alvo ? opts.filter(o => o.id !== alvo.id).map(o => { const ps = pares(o, alvo); return { o, r: pearson(ps.map(p => p.x), ps.map(p => p.y)), n: ps.length }; }).filter(c => c.r !== null && c.n >= 8).sort((a, b) => Math.abs(b.r) - Math.abs(a.r)).slice(0, 8) : [];
    const ox = opt(est.ax), oy = opt(est.ay), psXY = ox && oy ? pares(ox, oy) : [], rXY = pearson(psXY.map(p => p.x), psXY.map(p => p.y));
    // ---------- 6. resumo em frases ----------
    const frases = [];
    if (melhores[0]) frases.push(`Maior melhora do mês: <b>${esc(rotM(melhores[0].m))}</b> (${melhores[0].rel > 0 ? '+' : '−'}${fmt(Math.abs(melhores[0].rel) * 100, 1)}%).`);
    if (piores[0]) frases.push(`Maior piora: <b>${esc(rotM(piores[0].m))}</b> (${piores[0].rel > 0 ? '+' : '−'}${fmt(Math.abs(piores[0].rel) * 100, 1)}%).`);
    if (temTrans) frases.push(`<b>${subiram.length}</b> consultor(es) subiram de quartil geral e <b>${cairam.length}</b> caíram${novos ? ` · ${novos} sem quartil no mês anterior` : ''}.`);
    if (oh && totH && ordD.length >= 5) frases.push(`Os 20% melhores fazem <b>${fmt((parte(.2) || 0) * 100, 0)}%</b> de ${esc(oh.rot.toLowerCase())}; metade do total sai de <b>${metade}</b> de ${ordD.length} consultores${zeros ? ` · ${zeros} com zero` : ''}.`);
    if (cors[0]) frases.push(`O que mais anda junto com ${esc(alvo.rot.toLowerCase())}: <b>${esc(cors[0].o.rot)}</b> (correlação ${forca(cors[0].r)}, ${cors[0].r > 0 ? 'positiva' : 'negativa'}).`);
    const altoRisco = perfil.filter(p => p.risco >= 50).length; if (altoRisco) frases.push(`<b>${altoRisco}</b> consultor(es) com risco alto (quartil, faltas, medidas, qualidade e ABS somados).`);
    const sel = (id, v) => `<select id="${id}">${opts.map(o => `<option value="${esc(o.id)}"${o.id === v ? ' selected' : ''}>${esc(o.rot)}</option>`).join('')}</select>`;
    corpo = `
    ${frases.length ? `<article class="cartao an-resumo"><header class="cab-card"><span class="icb">${G.ic('sparkles')}</span><div><h2>Leitura rápida de ${mesTxt(mes)}</h2><p>Calculado com os dados deste mês${mesAnt ? ` e de ${mesTxt(mesAnt)}` : ''} · ${linhas.length} consultores no filtro</p></div></header><ul class="an-frases">${frases.map(f => `<li>${f}</li>`).join('')}</ul></article>` : ''}
    ${varias.length ? `<div class="pn-grade">${cardA('up', 'O que melhorou', `Comparado a ${mesTxt(mesAnt)} · já considera se o indicador é melhor para cima ou para baixo`, `<ul class="an-var">${melhores.map(linhaVar).join('') || '<li class="dica">Nada melhorou mais de 2%.</li>'}</ul>`)}${cardA('alert', 'O que piorou', `Comparado a ${mesTxt(mesAnt)}`, `<ul class="an-var">${piores.map(linhaVar).join('') || '<li class="dica">Nada piorou mais de 2%.</li>'}</ul>`)}</div>` : ''}
    ${temTrans ? cardA('activity', 'Movimentação de quartil geral', `De ${mesTxt(mesAnt)} para ${mesTxt(mes)} · verde = subiu, vermelho = caiu, cinza = ficou`, `<div class="an-trans-g"><div>${matrizT}</div>${listaMov(subiram, 'Subiram', 'b')}${listaMov(cairam, 'Caíram', 'r')}</div>`) : ''}
    ${cardA('target', 'Correlação entre indicadores', 'Cada ponto é um consultor · linhas tracejadas = mediana · r de Pearson: perto de +1 andam juntos, perto de −1 andam ao contrário, perto de 0 não têm relação', `<div class="an-sel"><label class="mini">Eixo X ${sel('anX', est.ax)}</label><label class="mini">Eixo Y ${sel('anY', est.ay)}</label><span class="an-r">${rXY === null ? 'r —' : `r = <b>${fmt(rXY, 2)}</b> · relação ${forca(rXY)}${rXY !== null && Math.abs(rXY) >= .2 ? (rXY > 0 ? ' positiva' : ' negativa') : ''} · ${psXY.length} consultores`}</span></div><div id="anMat"></div>
      ${cors.length ? `<h3 class="db-h3">O que mais se relaciona com ${esc(oy ? oy.rot : '')}</h3><ul class="an-cors">${cors.map(c => `<li><button type="button" data-ax="${esc(c.o.id)}">${esc(c.o.rot)}</button><i><b class="${c.r >= 0 ? 'b' : 'r'}" style="width:${Math.abs(c.r) * 100}%"></b></i><em>${c.r >= 0 ? '+' : '−'}${fmt(Math.abs(c.r), 2)}</em><small>${forca(c.r)}</small></li>`).join('')}</ul><p class="dica">Correlação não é causa: mostra o que costuma andar junto. Clique num indicador para ver o gráfico.</p>` : ''}`)}
    ${oh ? cardA('histogram', 'Distribuição e concentração', `Como ${esc(oh.rot.toLowerCase())} se espalha entre os consultores`, `<div class="an-sel"><label class="mini">Indicador ${sel('anH', est.ah)}</label></div>
      <div class="an-stats">${[['Média', media], ['Mediana', mediana], ['Desvio padrão', dp], ['Menor', n ? vs[0] : null], ['Maior', n ? vs[n - 1] : null]].map(([t, v]) => `<span><small>${t}</small><b>${v === null ? '—' : oh.fmt(v)}</b></span>`).join('')}<span><small>Variação (CV)</small><b>${cv === null ? '—' : fmt(cv * 100, 0) + '%'}</b></span><span><small>Consultores</small><b>${n}</b></span></div>
      <div class="pn-grade"><div><h3 class="db-h3">Faixas de resultado</h3><div id="anHist"></div></div><div><h3 class="db-h3">Concentração (Pareto)</h3><div id="anPar"></div><p class="dica">Ex.: no ponto 20%, quanto do total os 20% melhores fazem.${cv !== null ? ` CV ${cv > .6 ? 'alto: resultado muito desigual entre consultores' : cv > .3 ? 'moderado' : 'baixo: equipe homogênea'}.` : ''}</p></div></div>`) : ''}`;
    depois = () => {
      const el = id => raiz.querySelector('#' + id);
      if (el('anMat') && ox && oy) DB.matriz(el('anMat'), psXY.map(v => ({ x: v.x, y: v.y, nome: tituloN(v.p.d.nome) })), { xRot: ox.rot, yRot: oy.rot, fx: ox.fmt, fy: oy.fmt, quadrantes: ['Alto nos dois', 'Alto só no X', 'Alto só no Y', 'Baixo nos dois'] });
      if (el('anHist')) DB.agrupadas(el('anHist'), bins.map(b => `${oh.fmt(b.de)}–${oh.fmt(b.ate)}`), [{ nome: 'Consultores', cor: '#2a78d6', valores: bins.map(b => b.n) }], { altura: 220, fmt: v => fmt(v, 0) });
      if (el('anPar')) DB.linhasCat(el('anPar'), ['10%', '20%', '30%', '40%', '50%', '60%', '70%', '80%', '90%', '100%'], [{ nome: '% do total', cor: '#b06ad9', valores: curva.map(v => v === null ? null : v * 100) }], { altura: 220, min: 0, fmt: v => fmt(v, 0) + '%' });
      ['anX', 'anY', 'anH'].forEach(id => { if (el(id)) el(id).onchange = e => { est[{ anX: 'ax', anY: 'ay', anH: 'ah' }[id]] = e.target.value; render(); }; });
      raiz.querySelectorAll('[data-ax]').forEach(b => b.onclick = () => { est.ax = b.dataset.ax; render(); });
      raiz.querySelectorAll('.an-mov [data-nome], .db-matriz [data-nome]').forEach(x => x.onclick = () => A.abrirFicha && A.abrirFicha(x.dataset.nome));
    };
  }

  if (g === 'quartis') {
    if (!est.qind || !QDEF.some(q => q.k === est.qind)) est.qind = 'geral';
    const qi = QDEF.find(q => q.k === est.qind) || QDEF[0];
    const colDe = k => k === 'geral' ? qg : qCols.find(m => qkDe(m) === k);
    const qOf = (d, k = qi.k) => qn(d, colDe(k));
    const vInd = d => qi.mt ? V(d, qi.mt) : null, fv = v => qi.mt ? fmtTipo(qi.mt, v) : '—';
    const iesD = d => { const o = QMAP.get(qChave(d)) || {}, i = o.ies || iesDe(d.ies), op = o.op || opDaLinha(d); return separar && op ? op + ' · ' + i : i; };
    const iesL = [...new Set(linhas.map(iesD))].sort(cmpTxt);
    const calcUsado = QDEF.some(q => { const m = colDe(q.k); return m && m.virtual; }) || linhas.some(d => QDEF.some(q => { const m = colDe(q.k); return m && !m.virtual && !String(V(d, m) || '').match(/[1-4]/) && qn(d, m); }));
    const cnt = ls => [1, 2, 3, 4].map(n => ls.filter(d => qOf(d) === n).length);
    const barra = qs => `<div class="db-qbar">${qs.map((n, i) => n ? `<i class="q${i + 1}" style="flex:${n}" data-tip="Q${i + 1}: ${n}">${n}</i>` : '').join('')}</div>`;
    const blocos = iesL.map(i => {
      const ls = linhas.filter(d => iesD(d) === i), sups = [...new Set(ls.map(d => d.supervisor || '—'))].sort(cmpTxt); // o bloco já é da operação + IES
      const tot = cnt(ls), med = [1, 2, 3, 4].map(n => mediaA(ls.filter(d => qOf(d) === n).map(vInd)));
      return `<tbody class="db-qies"><tr class="db-qies-cab"><th colspan="8">${esc(i)} · ${ls.length} consultores</th></tr>
        ${sups.map(sp => { const xs = ls.filter(d => (d.supervisor || '—') === sp), c = cnt(xs), t = c.reduce((a, b) => a + b, 0); return `<tr><td><b>${esc(tituloN(sp))}</b></td>${c.map((n, k) => `<td class="dir"><span class="db-qn${k === 3 && n ? ' r' : ''}">${n || ''}</span></td>`).join('')}<td class="dir">${t}</td><td class="dir"><b>${t ? fmt((c[0] + c[1]) / t * 100, 0) + '%' : '—'}</b></td><td style="min-width:120px">${barra(c)}</td></tr>`; }).join('')}
        <tr class="des-tot"><td><b>Total ${esc(i)}</b></td>${tot.map(n => `<td class="dir"><b>${n}</b></td>`).join('')}<td class="dir"><b>${tot.reduce((a, b) => a + b, 0)}</b></td><td class="dir"><b>${tot.reduce((a, b) => a + b, 0) ? fmt((tot[0] + tot[1]) / tot.reduce((a, b) => a + b, 0) * 100, 0) + '%' : '—'}</b></td><td>${barra(tot)}</td></tr>
        ${qi.mt ? `<tr class="db-qmed"><td>Média ${esc(qi.rot.toLowerCase())}</td>${med.map(v => `<td class="dir">${v === null ? '—' : fv(v)}</td>`).join('')}<td colspan="3"></td></tr>` : ''}</tbody>`;
    }).join('');
    const lista_ = (n, tit, cls) => { const xs = linhas.filter(d => qOf(d) === n).sort((a, b) => qi.mt ? ((vInd(a) ?? 0) - (vInd(b) ?? 0)) * (qi.dir < 0 ? -1 : 1) * (n === 4 ? 1 : -1) : cmpTxt(a.nome, b.nome));
      return cardA(n === 4 ? 'alert' : 'trophy', `${tit} · ${esc(qi.rot)}`, `${xs.length} consultor(es) em Q${n}${n === 4 ? ' · prioridade de acompanhamento' : ' · referência para a operação'}`, xs.length ? `<div class="tabela-wrap db-pit ${cls}"><table class="tabela"><thead><tr><th>ID</th><th>Consultor</th><th>Supervisor</th><th>IES</th><th class="dir">Resultado</th></tr></thead><tbody>${xs.map(d => `<tr><td>${esc(d.mat || '—')}</td><td data-nome="${esc(d.nome)}"><b>${esc(tituloN(d.nome))}</b></td><td>${esc(tituloN(d.supervisor))}</td><td>${esc(iesD(d))}</td><td class="dir"><b>${qi.mt ? fv(vInd(d)) : '<span class="qt q' + n + '">Q' + n + '</span>'}</b></td></tr>`).join('')}</tbody></table></div>` : '<p class="dica">Ninguém neste quartil.</p>'); };
    const resumoInd = QDEF.map(q => { const cc = [1, 2, 3, 4].map(n => linhas.filter(d => qOf(d, q.k) === n).length); return `<button type="button" class="db-qind${q.k === qi.k ? ' on' : ''}" data-qind="${q.k}"><b>${esc(q.rot)}</b>${barra(cc)}<small><span class="qt q1">Q1</span> ${cc[0]} · <span class="qt q4">Q4</span> ${cc[3]}</small></button>`; }).join('');
    const COLI = [[aTot, 'Aceite', 1], [mTot, 'Matrícula', 1], [cTot, 'Chamadas', 1], [efet, 'Efetividade'], [abs, 'ABS'], [csat, 'C-SAT'], [nmon, 'Nota monitor'], [ader, 'Aderência']].filter(c => c[0]);
    corpo = `
    <div class="db-qinds">${resumoInd}</div>
    ${calcUsado ? `<p class="dica">Onde a base veio sem quartil, o site calcula pela regra do Relatório Ranking: por IES, só ativos, posição (RANK) do indicador · Q1 até 25% · Q2 até 50% · Q3 até 75% · Q4 o resto. Quartil geral = posição da soma dos ranks de ABS, pesquisa de satisfação, nota do monitor, aceite e matrícula.</p>` : ''}
    ${cardA('layers', `Quartil por supervisor · ${esc(qi.rot)}`, 'Quantidade de consultores em cada quartil, por IES · Q1+Q2 = metade de cima da IES' + (qi.mt ? ' · última linha = média do indicador em cada quartil' : ''), `<div class="tabela-wrap"><table class="tabela db-qsup"><thead><tr><th>Supervisor</th><th class="dir"><span class="qt q1">Q1</span></th><th class="dir"><span class="qt q2">Q2</span></th><th class="dir"><span class="qt q3">Q3</span></th><th class="dir"><span class="qt q4">Q4</span></th><th class="dir">Total</th><th class="dir">Q1+Q2</th><th>Distribuição</th></tr></thead>${blocos}</table></div>`)}
    <div class="pn-grade">${lista_(4, 'Pit Stop', 'r')}${lista_(1, 'Success', 'b')}</div>
    ${cardA('award', 'Performance por IES', 'Totais por consultor (aceite, matrícula, chamadas) e médias da IES', `<div class="tabela-wrap"><table class="tabela"><thead><tr><th>IES</th><th class="dir">Consultores</th>${COLI.map(c => `<th class="dir">${c[1]}${c[2] ? ' /cons.' : ''}</th>`).join('')}<th>Quartil geral</th></tr></thead><tbody>${iesL.concat(iesL.length > 1 ? ['__op'] : []).map(i => { const ls = i === '__op' ? linhas : linhas.filter(d => iesD(d) === i); return `<tr${i === '__op' ? ' class="des-tot"' : ''}><td><b>${i === '__op' ? 'Operação' : esc(i)}</b></td><td class="dir">${ls.length}</td>${COLI.map(([mt, , pc]) => { const v = ag(mt, ls); return `<td class="dir">${v === null ? '—' : pc ? fmt(v / (ls.length || 1), 1) : fmtTipo(mt, v)}</td>`; }).join('')}<td style="min-width:100px">${barra([1, 2, 3, 4].map(n => ls.filter(d => qOf(d, 'geral') === n).length))}</td></tr>`; }).join('')}</tbody></table></div>`)}`;
    depois = () => { raiz.querySelectorAll('[data-qind]').forEach(x => x.onclick = () => { est.qind = x.dataset.qind; render(); }); raiz.querySelectorAll('.db-pit [data-nome]').forEach(x => x.onclick = () => A.abrirFicha && A.abrirFicha(x.dataset.nome)); };
  }

  if (g === 'supervisores') {
    const sups = {}; perfil.forEach(p => (sups[supK(p.d)] = sups[supK(p.d)] || []).push(p));
    const COLS = [[cTot, 'Chamadas', 1], [aTot, 'Aceite', 1], [mTot, 'Matrícula', 1], [ader, 'Aderência'], [abs, 'ABS'], [csat, 'C-SAT'], [nmon, 'Nota monitor'], [M('TMA', 'outbound'), 'TMA outbound']].filter(c => c[0]).map(([mt, r, pc]) => ({ mt, r, pc }));
    const valS = (c, ps) => { const v = ag(c.mt, ps.map(p => p.d)); return c.pc && ps.length ? v / ps.length : v; };
    const op = COLS.map(c => valS(c, perfil));
    const heat = (c, v, ref) => { if (v === null || ref === null || !ref || !c.mt.sentido) return ''; const r = (v - ref) / Math.abs(ref) * (c.mt.sentido < 0 ? -1 : 1); return r > .05 ? 'db-h-bom' : r < -.05 ? 'db-h-ruim' : ''; };
    const linhasS = Object.entries(sups).map(([s, ps]) => ({ s, ps, idx: ps.filter(p => p.qgv === 1 || p.qgv === 2).length / (ps.filter(p => p.qgv).length || 1), nq: mediaA(ps.map(p => p.nq)), falt: ps.reduce((a, p) => a + p.o.faltas + p.o.atest, 0), med: ps.reduce((a, p) => a + p.o.medidas, 0), alto: ps.filter(p => p.risco >= 50).length })).sort((a, b) => b.idx - a.idx);
    corpo = `
    ${cardA('award', 'Ranking das equipes', 'Ordenado pelo % da equipe em Q1+Q2 no quartil geral', `<div class="db-rank-eq">${linhasS.map((x, i) => `<div class="db-eq"><span class="db-eq-pos">${i + 1}º</span><div class="db-eq-nome"><b>${esc(supNome(x.s))}</b><small>${x.ps.length} consultores · ${x.alto} com risco alto</small></div><div class="db-eq-q">${qBar(qDist(x.ps.map(p => p.d)))}</div><b class="db-eq-idx" style="color:${x.idx >= .5 ? '#1baf7a' : x.idx >= .35 ? '#eda100' : '#d03b3b'}">${fmt(x.idx * 100, 0)}%</b></div>`).join('')}</div>`)}
    ${cardA('users', 'Comparativo por supervisor', 'Chamadas, aceites e matrículas por consultor · verde/vermelho = acima/abaixo da operação (mais de 5%) · qualidade, faltas e medidas vêm das outras bases do site', `<div class="tabela-wrap"><table class="tabela db-sup"><thead><tr><th>Supervisor</th><th class="dir">Equipe</th>${COLS.map(c => `<th class="dir">${esc(c.r)}${c.pc ? '<small>/consultor</small>' : ''}</th>`).join('')}<th class="dir">Nota qualidade<small>monitorias</small></th><th class="dir">Faltas/atest.<small>no mês</small></th><th class="dir">Medidas<small>12 meses</small></th></tr></thead><tbody>
      ${linhasS.map(x => `<tr><td><b>${esc(supNome(x.s))}</b></td><td class="dir">${x.ps.length}</td>${COLS.map((c, i) => { const v = valS(c, x.ps); return `<td class="dir ${heat(c, v, op[i])}">${c.pc ? fmt(v, 1) : fmtTipo(c.mt, v)}</td>`; }).join('')}<td class="dir">${x.nq === null ? '—' : tagNotaD(x.nq)}</td><td class="dir">${x.falt}</td><td class="dir">${x.med}</td></tr>`).join('')}
      <tr class="des-tot"><td><b>Operação</b></td><td class="dir">${perfil.length}</td>${COLS.map((c, i) => `<td class="dir">${c.pc ? fmt(op[i], 1) : fmtTipo(c.mt, op[i])}</td>`).join('')}<td class="dir">${tagNotaD(mediaA(perfil.map(p => p.nq)))}</td><td class="dir">${linhasS.reduce((a, x) => a + x.falt, 0)}</td><td class="dir">${linhasS.reduce((a, x) => a + x.med, 0)}</td></tr></tbody></table></div>`)}
    <div class="pn-grade">${cardA('chart', 'Produção por consultor', 'Média de aceites e matrículas por consultor de cada equipe', '<div id="dbSupProd"></div>')}${cardA('activity', 'Qualidade e presença', 'Aderência, ABS e C-SAT de cada equipe', '<div id="dbSupQual"></div>')}</div>`;
    depois = () => {
      const ss = linhasS.map(x => x.s);
      if (aTot || mTot) DB.agrupadas(document.getElementById('dbSupProd'), ss.map(x_ => supNome(x_, true)), [aTot && { nome: 'Aceites', cor: '#1baf7a', valores: linhasS.map(x => ag(aTot, x.ps.map(p => p.d)) / x.ps.length) }, mTot && { nome: 'Matrículas', cor: '#8e44c9', valores: linhasS.map(x => ag(mTot, x.ps.map(p => p.d)) / x.ps.length) }].filter(Boolean), { fmt: v => fmt(v, 1) });
      const sq = [[ader, 'Aderência', '#2a78d6'], [abs, 'ABS', '#d03b3b'], [csat, 'C-SAT', '#1baf7a']].filter(x => x[0]);
      if (sq.length) DB.agrupadas(document.getElementById('dbSupQual'), ss.map(x_ => supNome(x_, true)), sq.map(([mt, n, cor]) => ({ nome: n, cor, valores: linhasS.map(x => ag(mt, x.ps.map(p => p.d)) * 100) })), { fmt: v => fmt(v, 1) + '%' });
    };
  }

  if (g === 'organizacao') {
    const por = est.orgPor || 'ies';
    const chave = p => por === 'ies' ? (p.ies || '—') : por === 'op' ? (p.op || '—') : por === 'turno' ? (p.turno || '—') : por === 'casa' ? (p.casa === null ? 'Sem data' : p.casa < 3 ? '0–3 meses' : p.casa < 6 ? '3–6 meses' : p.casa < 12 ? '6–12 meses' : 'Mais de 1 ano') : '—';
    const grupos = {}; perfil.forEach(p => (grupos[chave(p)] = grupos[chave(p)] || []).push(p));
    const ks = Object.keys(grupos).sort(cmpTxt);
    const COLS = [[aTot, 'Aceites', 1], [mTot, 'Matrículas', 1], [cTot, 'Chamadas', 1], [ader, 'Aderência'], [abs, 'ABS'], [csat, 'C-SAT'], [nmon, 'Nota monitor'], [pausa, 'Tempo em pausa']].filter(c => c[0]);
    const val = (mt, ps, pc) => { const v = ag(mt, ps.map(p => p.d)); return pc && ps.length ? v / ps.length : v; };
    corpo = `
    <div class="db-org-sel">${[['ies', 'Instituição (IES)'], ['op', 'Operação'], ['turno', 'Turno'], ['casa', 'Tempo de casa']].map(([k, t]) => `<button type="button" data-org="${k}" class="${k === por ? 'on' : ''}">${t}</button>`).join('')}</div>
    <div class="db-org-cards">${ks.map(k => { const ps = grupos[k], qs = qDist(ps.map(p => p.d)); return `<div class="db-org"><h3>${esc(k)}</h3><small>${ps.length} consultores</small>${qBar(qs)}<ul>${COLS.slice(0, 6).map(([mt, r, pc]) => `<li><span>${r}${pc ? ' /cons.' : ''}</span><b>${pc ? fmt(val(mt, ps, pc), 1) : fmtTipo(mt, val(mt, ps))}</b></li>`).join('')}<li><span>Nota qualidade</span><b>${tagNotaD(mediaA(ps.map(p => p.nq)))}</b></li><li><span>Risco alto</span><b>${ps.filter(p => p.risco >= 50).length}</b></li></ul></div>`; }).join('')}</div>
    <div class="pn-grade">${cardA('chart', 'Produção por consultor', 'Aceites e matrículas por consultor em cada grupo', '<div id="dbOrgProd"></div>')}${cardA('activity', 'Qualidade e presença', 'Aderência, ABS, C-SAT e nota do monitor', '<div id="dbOrgQual"></div>')}</div>`;
    depois = () => {
      raiz.querySelectorAll('[data-org]').forEach(x => x.onclick = () => { est.orgPor = x.dataset.org; render(); });
      DB.agrupadas(document.getElementById('dbOrgProd'), ks, [aTot && { nome: 'Aceites', cor: '#1baf7a', valores: ks.map(k => val(aTot, grupos[k], 1)) }, mTot && { nome: 'Matrículas', cor: '#8e44c9', valores: ks.map(k => val(mTot, grupos[k], 1)) }].filter(Boolean), { fmt: v => fmt(v, 1) });
      const sq = [[ader, 'Aderência', '#2a78d6'], [abs, 'ABS', '#d03b3b'], [csat, 'C-SAT', '#1baf7a'], [nmon, 'Nota monitor', '#8e44c9']].filter(x => x[0]);
      DB.agrupadas(document.getElementById('dbOrgQual'), ks, sq.map(([mt, n, cor]) => ({ nome: n, cor, valores: ks.map(k => val(mt, grupos[k]) * 100) })), { fmt: v => fmt(v, 1) + '%' });
    };
  }

  if (g === 'tempos') {
    const cm = M('Carga horária', 'total'), ce = M('Carga horária', 'esperado');
    const cumpr = d => { const a = V(d, cm), b = V(d, ce); return a !== null && b ? a / b : null; };
    const cumprOp = cm && ce ? ag(cm, linhas) / (ag(ce, linhas) || 1) : null;
    const pv = pausa ? linhas.map(d => V(d, pausa)).filter(v => v !== null) : [];
    const pm = mediaA(pv), pdp = pv.length ? Math.sqrt(mediaA(pv.map(v => (v - pm) ** 2))) : 0;
    const altos = pausa ? linhas.filter(d => V(d, pausa) !== null && V(d, pausa) > pm + pdp).sort((a, b) => V(b, pausa) - V(a, pausa)) : [];
    const absAlto = abs ? linhas.filter(d => V(d, abs) !== null && V(d, abs) > .1).sort((a, b) => V(b, abs) - V(a, abs)) : [];
    corpo = `
    <div class="q-kpis">${[[M('TMA', 'outbound'), 'TMA outbound'], [M('TMA', 'inbound'), 'TMA inbound'], [M('Pós-chamada', 'total'), 'Pós-chamada'], [pausa, 'Tempo em pausa'], [ader, 'Aderência']].filter(x => x[0]).map(([mt, r]) => `<div><small>${r}</small><b>${fmtTipo(mt, ag(mt, linhas))}</b>${DB.delta(ag(mt, linhas), ag(mt, ant), mt.sentido, mt.tipo === 'pct' ? 'pct' : 'tempo')}</div>`).join('')}${cumprOp !== null ? `<div><small>Carga cumprida</small><b>${fmt(cumprOp * 100, 1)}%</b><span class="db-delta neutro">total ÷ esperado</span></div>` : ''}</div>
    <div class="pn-grade">${cardA('clock', 'TMA × pós-chamada por canal', 'Tempo médio ponderado pelas chamadas', '<div id="dbTma"></div>')}${cardA('clock', 'Pausas', 'Média por consultor', '<div id="dbPausa"></div>')}</div>
    <div class="pn-grade">
      ${cardA('alert', 'Pausa acima do normal', `Tempo em pausa maior que a média + 1 desvio (${pm === null ? '—' : fmt((pm + pdp) * 100, 1) + '%'})`, altos.length ? `<ul class="db-alerta">${altos.slice(0, 12).map(d => `<li data-nome="${esc(d.nome)}"><div><b>${esc(d.nome)}</b><small>${esc(d.supervisor)}</small></div><span><b style="color:#d03b3b">${fmtTipo(pausa, V(d, pausa))}</b></span></li>`).join('')}</ul>` : '<p class="dica">Ninguém fora da curva.</p>')}
      ${cardA('calendar', 'Absenteísmo acima de 10%', 'ABS do ponto no mês', absAlto.length ? `<ul class="db-alerta">${absAlto.slice(0, 12).map(d => `<li data-nome="${esc(d.nome)}"><div><b>${esc(d.nome)}</b><small>${esc(d.supervisor)}${cm && ce ? ' · carga cumprida ' + (cumpr(d) === null ? '—' : fmt(cumpr(d) * 100, 0) + '%') : ''}</small></div><span><b style="color:#d03b3b">${fmtTipo(abs, V(d, abs))}</b></span></li>`).join('')}</ul>` : '<p class="dica">Nenhum consultor acima de 10%.</p>')}
    </div>`;
    depois = () => {
      const tm = OF.map(s => [s, M('TMA', s), M('Pós-chamada', s)]).filter(x => x[1] || x[2]);
      DB.agrupadas(document.getElementById('dbTma'), tm.map(x => ({ 'inbound': 'Inbound', 'ligacao manual': 'Manual', 'botmaker': 'Botmaker', 'outbound': 'Outbound', 'outbound finalizadas': 'Out. finaliz.', 'outbound n finalizadas': 'Out. não fin.' })[x[0]] || x[0]), [{ nome: 'TMA', cor: '#2a78d6', valores: tm.map(x => ag(x[1], linhas)) }, { nome: 'Pós-chamada', cor: '#eda100', valores: tm.map(x => ag(x[2], linhas)) }], { fmt: v => DB.hms(v) });
      const ps = todas.filter(m => m.grupo === 'Pausa' && ehTempo(m.tipo)).map(m => ({ m, v: ag(m, linhas) })).filter(x => x.v).sort((a, b) => b.v - a.v);
      G.ranking(document.getElementById('dbPausa'), ps.map(x => ({ rotulo: (x.m.sOrig || x.m.sub).replace(/^M[ÉE]DIA /i, ''), valor: x.v, rotuloValor: DB.hms(x.v), cor: x.m.sentido < 0 ? '#eb6834' : '#2a78d6' })));
    };
  }

  if (g === 'evolucao') {
    const indOpc = todas.filter(m => m.tipo !== 'quartil' && m.tipo !== 'texto');
    if (!est.evo || !indOpc.some(m => m.rotulo === est.evo)) est.evo = (mTot || aTot || indOpc[0] || {}).rotulo;
    const ind = indOpc.find(m => m.rotulo === est.evo);
    const KEYS = [cTot, aTot, mTot, ader, abs, csat, nmon, efet, pausa].filter(Boolean);
    corpo = mesesAsc.length < 2 ? `<div class="vazio"><b>Importe mais de um mês</b><p>A evolução aparece quando houver pelo menos dois meses do relatório de indicadores.</p></div>` : `
    ${cardA('activity', 'Evolução do indicador', 'Operação e cada supervisor, mês a mês', '<div id="dbEvoOp"></div><h3 class="db-h3">Por supervisor</h3><div id="dbEvoSup"></div>', `<select id="dbEvoSel" class="db-sel">${indOpc.map(m => `<option value="${esc(m.rotulo)}"${m.rotulo === est.evo ? ' selected' : ''}>${esc(rotCurto(m))}</option>`).join('')}</select>`)}
    ${cardA('clipboard', 'Mês a mês', 'Principais indicadores da operação · cor = melhor/pior que o mês anterior', `<div class="tabela-wrap"><table class="tabela db-mm"><thead><tr><th>Indicador</th>${mesesAsc.map(m => `<th class="dir">${mesTxt(m)}</th>`).join('')}</tr></thead><tbody>${KEYS.map(mt => { const vs = mesesAsc.map(m => ag(mt, base(m))); return `<tr><td>${esc(rotCurto(mt))}</td>${vs.map((v, i) => { const p = i ? vs[i - 1] : null; const c = p === null || v === null || !mt.sentido ? '' : (v - p) * mt.sentido > 0 ? 'db-h-bom' : (v - p) * mt.sentido < 0 ? 'db-h-ruim' : ''; return `<td class="dir ${c}">${fmtTipo(mt, v)}</td>`; }).join('')}</tr>`; }).join('')}</tbody></table></div>`)}`;
    depois = () => {
      if (mesesAsc.length < 2 || !ind) return;
      document.getElementById('dbEvoSel').onchange = e => { est.evo = e.target.value; render(); };
      const fx = v => fmtTipo(ind, v), cx = v => ind.tipo === 'pct' ? fmt(v * 100, 0) : ehTempo(ind.tipo) ? DB.hms(v) : curtoN(v);
      DB.linhasCat(document.getElementById('dbEvoOp'), mesesAsc.map(mesTxt), [{ nome: 'Operação', cor: '#1d4f91', valores: mesesAsc.map(m => ag(ind, base(m))) }], { fmt: fx, curto: cx });
      const sups = [...new Set(mesesAsc.flatMap(m => base(m).filter(d => d.supervisor).map(supK)))].sort(cmpTxt).slice(0, 10);
      const porCons = ['somar', 'tempo'].includes(ind.tipo);
      DB.linhasCat(document.getElementById('dbEvoSup'), mesesAsc.map(mesTxt), sups.map((s, i) => ({ nome: supNome(s, true), cor: DB.PAL[i % DB.PAL.length], valores: mesesAsc.map(m => { const ls = base(m).filter(d => supK(d) === s); const v = ag(ind, ls); return v === null ? null : porCons && ls.length ? v / ls.length : v; }) })), { fmt: v => porCons ? fmt(v, 1) + ' por consultor' : fx(v), curto: v => porCons ? fmt(v, 0) : cx(v), altura: 260 });
    };
  }

  const html = `<div class="db-ops">${[['Admissão', 'Admissão'], ['Serviços', 'Serviços']].map(([k, t]) => `<button type="button" data-opf="${k}" class="${k === (est.opF || '') ? 'on' : ''}">${t}${!(ctx.opsTodas || []).includes(k) ? ' <small>sem relatório</small>' : ''}</button>`).join('')}</div><div class="db-guias">${guiasVis().map(([k, t, ic]) => `<button type="button" data-guia="${k}" class="${k === g ? 'on' : ''}">${G.ic(ic, '')}${t}</button>`).join('')}</div>${corpo}`;
  const dep = () => {
    raiz.querySelectorAll('[data-guia]').forEach(x => x.onclick = () => { est.guia = x.dataset.guia; render(); window.scrollTo({ top: raiz.querySelector('.db-guias').offsetTop - 80, behavior: 'smooth' }); });
    raiz.querySelectorAll('[data-opf]').forEach(x => x.onclick = () => { est.opF = x.dataset.opf; est.sup = ''; render(); });
    depois();
    raiz.querySelectorAll('.db-rx [data-nome], .db-top li[data-nome], .db-alerta li[data-nome], .db-qmapa [data-nome]').forEach(x => x.onclick = () => A.abrirFicha && A.abrirFicha(x.dataset.nome));
  };
  return { html, depois: dep, tabela: g === 'tabela' };
}
const tagNotaD = n => n === null || n === undefined ? '—' : `<span class="tag ${n >= 85 ? 'bom' : n >= 70 ? 'alerta' : 'ruim'}">${fmt(n, 1)}%</span>`;

/* ---------------- tela ---------------- */
const raiz = document.getElementById('desRaiz');
const est = { mes: '', fonte: '', sup: '', grupo: 'Dashboard', ind: '', mx: '', my: '', busca: '', ord: { k: 'nome', asc: true } };
const metricasDe = fonte => comIndice(D.modelos[fonte]);
function cruzamento(p, mes) {
  const ini = mes + '-01', fim = mes + '-31';
  const k = x => (x.matricula && p.mat && String(x.matricula) === String(p.mat)) || norm(x.nome) === norm(p.nome);
  const oc = (ler(KEY_OC, []) || []).filter(o => o.data >= ini && o.data <= fim && k(o));
  const mon = (ler(KEY_MON, []) || []).filter(o => o.data >= ini && o.data <= fim && k(o));
  const tr = (ler(KEY_AT, []) || []).filter(o => (o.data || '') >= ini && (o.data || '') <= fim && k(o) && o.presenca === 'Presente');
  const notas = mon.map(x => x.nota).filter(v => v !== null && v !== undefined);
  return { faltas: oc.filter(o => o.tipo === 'Falta').length, atest: oc.filter(o => o.tipo === 'Atestado').reduce((s, o) => s + (o.dias || 0), 0), medidas: oc.filter(o => o.tipo === 'Advertência' || o.tipo === 'Suspensão').length, mon: notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : null, trein: tr.length };
}
function atingimento(rot, v, metas) {
  const mt = (metas || D.metas || {})[rot]; if (!mt || mt.valor === null || mt.valor === undefined || v === null || v === undefined || typeof v !== 'number') return null;
  const alvo = mt.tipoTempo ? segundos(mt.valor) : +mt.valor; if (!alvo) return null;
  return mt.sentido === 'menor' ? alvo / (v || 1e-9) : v / alvo;
}
/* ---------------- Planejamento · Admissão em gráficos (aba "Performance Agentes") ----------------
   Clique filtra o painel inteiro: supervisor, faixa de quartil ou consultor. Clicar de novo no mesmo
   item ou apertar Esc desfaz (o Esc desfaz o último filtro). Clicar numa barra de indicador muda o
   foco do recorte por supervisor e do ranking de consultores. */
const estP = { op: 'Admissão', ies: '', sup: '', cons: '', q: null, foco: '', pilha: [], qInd: 'geral' };
const PAUSAS = [['media almoco', 'Almoço'], ['media banheiro', 'Banheiro'], ['media canais digitais', 'Canais digitais'], ['media falha sistemica', 'Falha sistêmica'], ['media feedback', 'Feedback'], ['ginastica laboral', 'Ginástica'], ['media lanche', 'Lanche'], ['media particular', 'Particular'], ['media descanso', 'Descanso'], ['media treinamento', 'Treinamento']];
const CANAIS = [['inbound', 'Inbound'], ['ligacao manual', 'Ligação manual'], ['botmaker', 'Botmaker'], ['outbound', 'Outbound'], ['outbound finalizadas', 'Out. finalizadas'], ['outbound n finalizadas', 'Out. não finaliz.']];
const COR_Q = ['#12a150', '#7cb342', '#f2a900', '#e0443e'];
// mês atual: cores do tema (uma por categoria); mês anterior: cinza
const PJ_COR = ['var(--s1)', 'var(--s3)', 'var(--marca)', 'var(--s2)', '#7a5af5', '#0f9aa8', 'var(--marca-acento)', '#d6457a', '#5b6ee1', '#2f9e44'];
const mmss = s => { if (s === null || s === undefined || !isFinite(s)) return '—'; s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}h${String(m).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };
const horas = s => s === null || s === undefined || !isFinite(s) ? '—' : fmt(s / 3600, 0) + ' h';
const mesCurtoP = m => m ? `${MESES[+m.slice(5, 7) - 1].slice(0, 3)}/${m.slice(2, 4)}` : '';
let pjSeq = 0;
// aplica um filtro; clicar no mesmo item de novo desfaz
function pjFiltro(tipo, valor) {
  const igual = tipo === 'q' ? estP.q && valor && estP.q.rot === valor.rot && estP.q.n === valor.n : estP[tipo] === valor;
  estP.pilha = estP.pilha.filter(t => t !== tipo);
  if (igual || !valor) estP[tipo] = tipo === 'q' ? null : ''; else { estP[tipo] = valor; estP.pilha.push(tipo); }
  render();
}
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !soGraficos() || !document.getElementById('aba-desempenho').classList.contains('ativo') || document.querySelector('dialog[open]')) return;
  const t = estP.pilha.pop(); if (!t) return;
  estP[t] = t === 'q' ? null : ''; render();
});
/* barras verticais com as cores do tema; clique por categoria */
function pjBarras(el, cats, series, o) {
  const W = Math.max(280, el.clientWidth || 520), H = o.altura || 200, pl = 6, pr = 6, pt = 24, pb = 34;
  const vals = series.flatMap(s => s.valores).filter(v => v !== null && v !== undefined && isFinite(v));
  if (!vals.length) { el.innerHTML = '<div class="g-vazio"><span>Sem dados</span></div>'; return; }
  const max = Math.max(...vals, 0) * 1.16 || 1, iw = W - pl - pr, ih = H - pt - pb, slot = iw / cats.length;
  const gw = Math.min(slot * .72, 40 * series.length + 6), bw = (gw - 5 * (series.length - 1)) / series.length;
  const y = v => pt + ih - Math.max(0, v) / max * ih, id = 'pjg' + (++pjSeq);
  let s = `<svg class="gsvg pj-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}"><defs>${cats.map((_, i) => `<linearGradient id="${id}c${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${PJ_COR[i % PJ_COR.length]}"/><stop offset="1" style="stop-color:${PJ_COR[i % PJ_COR.length]};stop-opacity:.62"/></linearGradient>`).join('')}</defs>`;
  [.5, 1].forEach(t => s += `<line class="g-grade" x1="${pl}" x2="${W - pr}" y1="${y(max / 1.16 * t)}" y2="${y(max / 1.16 * t)}"/>`);
  cats.forEach((c, i) => {
    const x0 = pl + slot * i + (slot - gw) / 2, sel = o.sel === i;
    s += `<g class="pj-cat${sel ? ' sel' : ''}" data-i="${i}" tabindex="0" role="button" aria-label="${esc(c)}"><rect class="pj-hit" x="${pl + slot * i + 2}" y="2" width="${slot - 4}" height="${H - 4}" rx="10"/>`;
    series.forEach((se, k) => {
      const v = se.valores[i]; if (v === null || v === undefined || !isFinite(v)) return;
      const x = x0 + k * (bw + 5), yy = y(v), h = pt + ih - yy, r = Math.min(6, bw / 2, h);
      s += `<g data-tip="${esc(`<b>${esc(c)}</b><br>${esc(se.nome)}: ${o.fmt(v)}`)}"><path class="pj-bar${se.fraco ? ' fraco' : ''}" style="--d:${(i * series.length + k) * 30}ms" ${se.fraco ? '' : `fill="url(#${id}c${i})"`} d="M${x},${pt + ih}V${yy + r}Q${x},${yy} ${x + r},${yy}H${x + bw - r}Q${x + bw},${yy} ${x + bw},${yy + r}V${pt + ih}Z"/>
        <text class="pj-val${se.fraco ? ' fraco' : ''}" x="${x + bw / 2}" y="${yy - 6}" text-anchor="middle" style="font-size:${bw < 22 ? 9.5 : 11}px">${o.fmt(v)}</text></g>`;
    });
    const rot = c.length > 12 && slot < 92 ? c.slice(0, 10) + '…' : c;
    s += `<text class="g-x pj-x" x="${pl + slot * i + slot / 2}" y="${H - 12}" text-anchor="middle">${esc(rot)}</text></g>`;
  });
  el.innerHTML = s + `<line class="g-base" x1="${pl}" x2="${W - pr}" y1="${pt + ih}" y2="${pt + ih}"/></svg>`;
  el.querySelectorAll('.pj-cat').forEach(g => { const f = () => o.clique(+g.dataset.i); g.addEventListener('click', f); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); } }); });
}
const opSel = () => `<div class="pj-ops" role="tablist">${['Admissão', 'Serviços'].map(o => `<button type="button" role="tab" class="pj-op${estP.op === o ? ' sel' : ''}" data-op="${o}">${o}<small>${o === 'Admissão' ? 'Captação' : 'Permanência'}</small></button>`).join('')}</div>`;
const ligarOp = () => raiz.querySelectorAll('[data-op]').forEach(b => b.onclick = () => { if (estP.op === b.dataset.op) return; Object.assign(estP, { op: b.dataset.op, sup: '', cons: '', q: null, foco: '', pilha: [] }); render(); });
function renderPlanej() {
  D = Object.assign(vazio(), ler(KEY, {}) || {});
  const fontes = Object.keys(D.modelos).filter(f => D.modelos[f].consolidado);
  if (!['Admissão', 'Serviços'].includes(estP.op)) estP.op = 'Admissão';
  const serv = estP.op === 'Serviços', OPC = estP.op;
  const adm = d => opDaLinha(d) === OPC;
  const fonte = fontes.sort((a, b) => D.dados.filter(d => d.fonte === b && adm(d)).length - D.dados.filter(d => d.fonte === a && adm(d)).length)[0];
  if (!fonte || !D.dados.some(d => d.fonte === fonte && adm(d))) { raiz.innerHTML = `<div class="cab-pagina"><div><h1>Planejamento</h1><p class="sub">Admissão · aba Performance Agentes</p></div></div><div class="vazio"><b>Nenhum relatório de ${OPC} importado.</b><p>Em <b>Configuração</b>, clique em <b>Importar relatório</b> e escolha ${OPC}.</p></div>${opSel()}`; ligarOp(); return; }
  const todas = metricasDe(fonte), M = (g, s) => acharT(todas, g, s);
  const Q = (g, n = 0) => todas.filter(m => m.grupo === g && m.tipo === 'quartil')[n] || null;
  const doFonte = D.dados.filter(d => d.fonte === fonte && adm(d));
  const meses = [...new Set(doFonte.map(d => d.mes))].sort().reverse();
  if (!est.mes || !meses.includes(est.mes)) est.mes = meses[0];
  const mesAnt = meses[meses.indexOf(est.mes) + 1] || '';
  const iesL = d => iesDe(d.ies);
  const qn = (d, qm) => +((String(V(d, qm) || '').match(/[1-4]/) || [0])[0]);
  const qmQ = estP.q ? todas.find(m => m.rotulo === estP.q.rot) : null;
  // filtro em camadas: o recorte por supervisor ignora o próprio supervisor; o ranking ignora o consultor
  const filtra = (l, sem = '') => l.filter(d => (sem === 'ies' || !estP.ies || iesL(d) === estP.ies) && (sem === 'sup' || !estP.sup || d.supervisor === estP.sup) && (sem === 'cons' || !estP.cons || d.nome === estP.cons) && (!qmQ || qn(d, qmQ) === estP.q.n));
  const doMes = doFonte.filter(d => d.mes === est.mes);
  const ls = filtra(doMes), la = mesAnt ? filtra(doFonte.filter(d => d.mes === mesAnt)) : [];
  const ag = (mt, l) => { if (!mt) return null; if (mt.partes) { const xs = mt.partes.map(p => agregar(p, l, todas)).filter(v => v !== null); return xs.length ? xs.reduce((a, b) => a + b, 0) : null; } return agregar(mt, l, todas); };
  const valD = (d, mt) => { if (!mt) return null; if (mt.calc) { const r = V(d, M('Retenção', 'revertidos')), c = V(d, M('Retenção', 'cancelados')); const t = (+r || 0) + (+c || 0); return t ? (/revert/.test(norm(mt.sub)) ? +r || 0 : +c || 0) / t : null; } if (!mt.partes) return V(d, mt); const xs = mt.partes.map(p => V(d, p)).filter(v => v !== null && v !== undefined && isFinite(v)); return xs.length ? xs.reduce((a, b) => a + b, 0) : null; };
  const soma = (rot, ...ps) => { const pp = ps.filter(Boolean); return pp.length ? { rotulo: rot, grupo: 'Soma', sub: rot, tipo: 'somar', sentido: 1, partes: pp } : null; };
  const RA = s2 => M('Aceite reingresso', 'aceites reingresso - ' + s2), RM = s2 => M('Matrícula reingresso', 'matricula reingresso - ' + s2);
  const CA = s2 => M('Aceite calouros', 'aceites calouros - ' + s2), CM = s2 => M('Matrícula calouros', 'matricula calouros - ' + s2);
  const AC = serv ? s2 => soma('Aceites ' + s2.toUpperCase(), RA(s2), CA(s2)) : s2 => M('Aceite', s2);
  const MA = serv ? s2 => soma('Matrículas ' + s2.toUpperCase(), RM(s2), CM(s2)) : s2 => M('Matrícula', s2);
  const PSEUDO = serv ? ['gp', 'ead', 'gsp', 'total'].flatMap(k => [AC(k), MA(k)]).filter(Boolean) : [];
  const txt = (mt, v) => v === null || v === undefined ? '—' : mt.tipo === 'tempo' ? horas(v) : ehTempo(mt.tipo) ? mmss(v) : valorTxt(mt, v);
  const fdel = (mt, l1, l0) => { if (!mt || !l0.length) return ''; const v = ag(mt, l1), a = ag(mt, l0); return v === null || a === null ? '' : DB.delta(v, a, mt.sentido ?? 0, mt.tipo === 'pct' ? 'pct' : ehTempo(mt.tipo) ? 'tempo' : ''); };
  const foco = todas.concat(PSEUDO, [M('Retenção', 'taxa de revertido'), M('Retenção', 'taxa de cancelamento')].filter(Boolean)).find(m => m.rotulo === estP.foco) || M('Chamadas', 'total') || todas.find(m => m.tipo !== 'quartil');
  const sups = [...new Set(doMes.filter(d => !estP.ies || iesL(d) === estP.ies).map(d => d.supervisor).filter(Boolean))].sort(cmpTxt);
  const temV = mt => mt && (ag(mt, ls) !== null || (la.length && ag(mt, la) !== null));
  // KPIs do topo (clique muda o foco)
  const KP = (serv ? [[M('Chamadas', 'total'), 'Chamadas'], [M('Chamadas', 'efetividade'), 'Efetividade'], [AC('total'), 'Aceites'], [MA('total'), 'Matrículas'], [M('Retenção', 'revertidos'), 'Revertidos'], [M('Retenção', 'cancelados'), 'Cancelados'], [M('Retenção', 'taxa de revertido'), 'Taxa de reversão'], [M('Ponto', 'abs'), 'ABS'], [M('C-SAT', 'c-sat final'), 'C-SAT final'], [M('Qualidade', 'nota monitor'), 'Nota monitor']]
    : [[M('Chamadas', 'total'), 'Chamadas'], [M('Chamadas', 'efetividade'), 'Efetividade'], [M('Aceite', 'total'), 'Aceites'], [M('Matrícula', 'total'), 'Matrículas'], [M('Ponto', 'abs'), 'ABS'], [M('C-SAT', 'c-sat final'), 'C-SAT final'], [M('Qualidade', 'nota monitor'), 'Nota monitor'], [M('Aderência', 'aderencia'), 'Aderência'], [M('HubSpot', 'criacao de lead'), 'Leads HubSpot']]).filter(([m]) => temV(m));
  const chips = [estP.ies && ['ies', 'IES: ' + (estP.ies === 'UJ' ? 'Unijorge' : 'UVA')], estP.sup && ['sup', 'Supervisor: ' + tituloN(estP.sup)], estP.q && ['q', `Q${estP.q.n} · ${estP.q.nome}`], estP.cons && ['cons', 'Consultor: ' + tituloN(estP.cons)]].filter(Boolean);
  const cards = [], graficos = [];
  const card = (id, span, ic, tit, sub, corpo, extra = '') => { if (corpo) cards.push(`<article class="pj-c pj-s${span}" id="${id}"><header><span class="pj-ic">${G.ic(ic)}</span><div><h3>${tit}</h3>${sub ? `<p>${sub}</p>` : ''}</div>${extra ? `<div class="pj-hx">${extra}</div>` : ''}</header>${corpo}</article>`); };
  const stat = (mt, rot) => temV(mt) ? `<button type="button" class="pj-st${foco === mt ? ' sel' : ''}" data-foco="${esc(mt.rotulo)}"><small>${esc(rot)}</small><b>${txt(mt, ag(mt, ls))}</b>${fdel(mt, ls, la)}</button>` : '';
  const grafico = (id, serie, fmtF, altura) => { let s = serie.filter(([mt]) => temV(mt)); if (!s.length) return '';
    // tempo médio acima de 12 h é erro da base (ex.: Botmaker de Serviços): fica fora do gráfico, com aviso
    const fora = fmtF === mmss ? s.filter(([mt]) => (ag(mt, ls) || 0) > 43200) : []; s = s.filter(x => !fora.includes(x));
    if (s.length) graficos.push({ id, serie: s, f: fmtF, altura });
    return (s.length ? `<div class="pj-gr" id="${id}"></div>` : '') + (fora.length ? `<p class="pj-aviso">${G.ic('alert')} ${fora.map(([mt, r2]) => `<b>${esc(r2)}</b> fora do gráfico: a base traz ${esc(hms(ag(mt, ls)))} de tempo médio, valor fora do normal`).join(' · ')}</p>` : ''); };
  const fPct = v => fmt(v * 100, 1) + '%', fN = v => fmt(v, 0);
  card('pjCh', 8, 'headset', 'Chamadas atendidas', 'Volume por canal', grafico('gCh', CANAIS.map(([k, r]) => [M('Chamadas', k), r]), fN, 210), stat(M('Chamadas', 'total'), 'Total') + stat(M('Chamadas', 'efetividade'), 'Efetividade'));
  // recorte por supervisor do indicador em foco (clique filtra)
  const base = filtra(doMes, 'sup'), porSup = {}; base.forEach(d => (porSup[d.supervisor || '—'] = porSup[d.supervisor || '—'] || []).push(d));
  const melhor = (foco && foco.sentido) || 1;
  const supL = Object.entries(porSup).map(([s, l]) => ({ s, n: l.length, v: ag(foco, l) })).filter(x => x.v !== null).sort((a, b) => (b.v - a.v) * (melhor < 0 ? -1 : 1));
  const mxS = Math.max(...supL.map(x => Math.abs(x.v)), 1e-9);
  card('pjSup', 4, 'users', 'Por supervisor', `${esc(foco ? rotCurto(foco) : '')} · clique para filtrar`, supL.length ? `<div class="pj-lista">${supL.map(x => `<button type="button" class="pj-lin${estP.sup === x.s ? ' sel' : ''}" data-sup="${esc(x.s)}"><span>${esc(tituloN(x.s))}<small>${x.n}</small></span><i style="--w:${Math.max(3, Math.abs(x.v) / mxS * 100)}%"></i><b>${txt(foco, x.v)}</b></button>`).join('')}</div>` : '');
  card('pjTma', 6, 'clock', 'Tempo médio de atendimento', 'Por canal · ponderado pelas chamadas', grafico('gTma', CANAIS.map(([k, r]) => [M('TMA', k), r]), mmss, 190));
  card('pjTpc', 6, 'clock', 'Tabulação pós-chamada', 'Por canal · menor é melhor', grafico('gTpc', [['inbound', 'Inbound'], ['ligacao manual', 'Ligação manual'], ['outbound', 'Outbound'], ['outbound finalizadas', 'Out. finalizadas'], ['outbound n finalizadas', 'Out. não finaliz.']].map(([k, r]) => [M('Pós-chamada', k), r]), mmss, 190), stat(M('Pós-chamada', 'total'), 'Total'));
  card('pjAce', serv ? 6 : 4, 'check', serv ? 'Aceite · reingresso + calouros' : 'Aceite', 'Por modalidade', grafico('gAce', [[AC('gp'), 'GP'], [AC('ead'), 'EAD'], [AC('gsp'), 'GSP']], fN, 170), stat(AC('total'), 'Total'));
  card('pjMat', serv ? 6 : 4, 'award', serv ? 'Matrícula · reingresso + calouros' : 'Matrícula', 'Por modalidade', grafico('gMat', [[MA('gp'), 'GP'], [MA('ead'), 'EAD'], [MA('gsp'), 'GSP'], [serv ? null : M('Matrícula', 'pead'), 'PEAD']], fN, 170), stat(MA('total'), 'Total'));
  if (serv) {
    card('pjReA', 6, 'award', 'Reingresso · aceites', 'Por modalidade', grafico('gReA', [[RA('gp'), 'GP'], [RA('ead'), 'EAD'], [RA('gsp'), 'GSP']], fN, 170), stat(RA('total'), 'Total'));
    card('pjReM', 6, 'award', 'Reingresso · matrículas', 'Por modalidade', grafico('gReM', [[RM('gp'), 'GP'], [RM('ead'), 'EAD'], [RM('gsp'), 'GSP']], fN, 170), stat(RM('total'), 'Total'));
    card('pjCaA', 6, 'users', 'Calouros · aceites', 'Por modalidade', grafico('gCaA', [[CA('gp'), 'GP'], [CA('ead'), 'EAD'], [CA('gsp'), 'GSP']], fN, 170), stat(CA('total'), 'Total'));
    card('pjCaM', 6, 'users', 'Calouros · matrículas', 'Por modalidade', grafico('gCaM', [[CM('gp'), 'GP'], [CM('ead'), 'EAD'], [CM('gsp'), 'GSP']], fN, 170), stat(CM('total'), 'Total'));
    const rv = M('Retenção', 'revertidos'), cc = M('Retenção', 'cancelados');
    card('pjRet', 8, 'target', 'Retenção', 'Pedidos de cancelamento revertidos × cancelados', grafico('gRet', [[rv, 'Revertidos'], [cc, 'Cancelados']], fN, 170), stat(M('Retenção', 'taxa de revertido'), 'Taxa de reversão') + stat(M('Retenção', 'taxa de cancelamento'), 'Taxa cancelamento'));
  } else card('pjRe', 4, 'award', 'Reingresso e medicina', 'Matrículas de reingresso · volume de medicina', grafico('gRe', [[M('Reingresso', 'matricula gp'), 'Reingr. GP'], [M('Reingresso', 'matricula ead'), 'Reingr. EAD/Semi'], [M('Medicina', 'inscricao medicina'), 'Insc. medicina'], [M('Medicina', 'matricula medicina'), 'Mat. medicina']], fN, 170));
  card('pjCsat', 4, 'star', 'Pesquisa de satisfação', 'C-SAT', grafico('gCsat', [[M('C-SAT', 'c-sat envio'), 'Envio'], [M('C-SAT', 'c-sat nota'), 'Nota'], [M('C-SAT', 'c-sat bot'), 'Bot'], [M('C-SAT', 'c-sat final'), 'Final']], fPct, 170));
  card('pjQual', serv ? 6 : 4, 'check', 'Qualidade', 'Notas de monitoria', grafico('gQual', [[M('Qualidade', 'nota supervisor'), 'Supervisor'], [M('Qualidade', 'nota monitor'), 'Monitor']], fPct, 170));
  card('pjSc', serv ? 6 : 4, 'activity', 'Shortcall', 'Chamadas muito curtas · menor é melhor', grafico('gSc', [[M('Shortcall', 'outbound'), 'Outbound'], [M('Shortcall', 'inbound'), 'Inbound']], fPct, 170));
  card('pjPausa', 8, 'clock', 'Pausas', 'Tempo médio por tipo', grafico('gPausa', PAUSAS.map(([k, r]) => [M('Pausa', k), r]), mmss, 190), stat(M('Pausa', 'tempo em pausa'), 'Tempo em pausa'));
  // carga horária: realizado × esperado em barra de progresso
  const cT = M('Carga horária', 'total'), cE = M('Carga horária', 'esperado'), vT = ag(cT, ls), vE = ag(cE, ls);
  card('pjCarga', 4, 'calendar', 'Carga horária', 'Realizado × esperado', temV(cT) ? `<div class="pj-carga"><div class="pj-prog"><i style="width:${vE ? Math.min(100, vT / vE * 100) : 0}%"></i></div><p><b>${vE ? fmt(vT / vE * 100, 1) + '%' : '—'}</b> do esperado</p>
    <div class="pj-mini">${[[M('Carga horária', 'media'), 'Média/dia'], [cT, 'Realizado'], [cE, 'Esperado'], [M('Carga horária', 'dias'), 'Dias esperados']].filter(([m]) => temV(m)).map(([m, r]) => `<button type="button" class="pj-st${foco === m ? ' sel' : ''}" data-foco="${esc(m.rotulo)}"><small>${r}</small><b>${txt(m, ag(m, ls))}</b></button>`).join('')}</div></div>` : '');
  // quartis: cada faixa filtra o painel
  const QS = (serv ? [[Q('Ponto'), 'ABS'], [Q('C-SAT'), 'C-SAT'], [Q('Qualidade'), 'Qualidade'], [Q('Aceite reingresso'), 'Aceite reingr.'], [Q('Matrícula reingresso'), 'Matr. reingr.'], [Q('Aceite calouros'), 'Aceite calouros'], [Q('Matrícula calouros'), 'Matr. calouros'], [Q('Retenção', 0), 'Revertidos'], [Q('Retenção', 1), 'Cancelados']]
    : [[Q('Ponto'), 'ABS'], [Q('C-SAT'), 'C-SAT'], [Q('Qualidade'), 'Qualidade'], [Q('Aceite'), 'Aceite'], [Q('Matrícula'), 'Matrícula'], [Q('Aderência'), 'Aderência'], [Q('Medicina', 0), 'Insc. medicina'], [Q('Medicina', 1), 'Mat. medicina']]).filter(([qm]) => qm);
  const baseQ = doMes.filter(d => (!estP.ies || iesL(d) === estP.ies) && (!estP.sup || d.supervisor === estP.sup));
  const linhasQ = QS.map(([qm, nome]) => { const c = [1, 2, 3, 4].map(n => baseQ.filter(d => qn(d, qm) === n).length), tot = c.reduce((a, b) => a + b, 0); if (!tot) return '';
    return `<div class="pj-ql"><span>${esc(nome)}</span><div class="pj-qb">${c.map((n, i) => n ? `<button type="button" class="${estP.q && estP.q.rot === qm.rotulo && estP.q.n === i + 1 ? 'sel' : ''}" style="flex:${n};--c:${COR_Q[i]}" data-q="${esc(qm.rotulo)}" data-qn="${i + 1}" data-qnome="${esc(nome)}" data-tip="${esc(`<b>${esc(nome)} · Q${i + 1}</b><br>${n} consultor(es) · ${fmt(n / tot * 100, 0)}%<br><small>clique para filtrar</small>`)}">Q${i + 1}<em>${n}</em></button>` : '').join('')}</div></div>`; }).join('');
  card('pjQ', 8, 'trophy', 'Quartis', 'Clique numa faixa para filtrar o painel por esses consultores', linhasQ ? `<div class="pj-qs">${linhasQ}</div>` : '');
  /* ---- como nos gerenciais: Performance IES, Performance Supervisores e Quartil ---- */
  const IND = (serv ? [[M('Chamadas', 'total'), 'Chamadas'], [M('Chamadas', 'efetividade'), 'Efetividade'], [M('TMA', 'outbound'), 'TMA outbound'], [M('Pós-chamada', 'total'), 'Pós-chamada'], [M('Ponto', 'abs'), 'ABS'], [M('C-SAT', 'c-sat final'), 'C-SAT final'], [M('Qualidade', 'nota monitor'), 'Nota monitor'], [AC('total'), 'Aceites'], [MA('total'), 'Matrículas'], [M('Retenção', 'revertidos'), 'Revertidos'], [M('Retenção', 'cancelados'), 'Cancelados'], [M('Retenção', 'taxa de revertido'), 'Taxa de reversão'], [M('Pausa', 'tempo em pausa'), 'Tempo em pausa']]
    : [[M('Chamadas', 'total'), 'Chamadas'], [M('Chamadas', 'efetividade'), 'Efetividade'], [M('TMA', 'outbound'), 'TMA outbound'], [M('Pós-chamada', 'total'), 'Pós-chamada'], [M('Ponto', 'abs'), 'ABS'], [M('C-SAT', 'c-sat final'), 'C-SAT final'], [M('Qualidade', 'nota monitor'), 'Nota monitor'], [M('Aceite', 'total'), 'Aceites'], [M('Matrícula', 'total'), 'Matrículas'], [M('Aderência', 'aderencia'), 'Aderência'], [M('HubSpot', 'criacao de lead'), 'Leads'], [M('Pausa', 'tempo em pausa'), 'Tempo em pausa']]).filter(([m]) => temV(m));
  // Performance IES: UVA × Unijorge lado a lado (clique na IES filtra)
  const baseIes = filtra(doMes, 'ies'), iesG = ['UVA', 'UJ'].map(k => ({ k, nome: k === 'UJ' ? 'Unijorge' : 'UVA', l: baseIes.filter(d => iesL(d) === k) })).filter(x => x.l.length);
  if (iesG.length) { const vsI = IND.map(([m]) => iesG.map(x => ag(m, x.l)));
    card('pjIesT', 12, 'layers', 'Performance por IES', 'Como no gerencial · ▲ = melhor IES no indicador · clique na IES para filtrar', `<div class="pj-tabw"><table class="pj-tab pj-ies"><thead><tr><th>IES</th><th>Cons.</th>${IND.map(([, r2]) => `<th>${esc(r2)}</th>`).join('')}</tr></thead><tbody>${iesG.map((x, xi) => `<tr><td><button type="button" class="pj-th${estP.ies === x.k ? ' sel' : ''}" data-ies="${x.k}">${x.nome}</button></td><td>${x.l.length}</td>${IND.map(([m], k) => { const v = vsI[k][xi], ok = vsI[k].filter(y => y !== null), bom = ok.length > 1 && (m.sentido ?? 1) !== 0 ? ((m.sentido ?? 1) < 0 ? Math.min(...ok) : Math.max(...ok)) : null; return `<td class="${bom !== null && v === bom ? 'pj-melhor' : ''}">${txt(m, v)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`); }
  // Performance Supervisores: mapa de calor (verde = melhor da coluna, vermelho = pior; clique filtra)
  const supsT = Object.entries(porSup).map(([s2, l]) => ({ s: s2, l, ies: [...new Set(l.map(iesL))].join('/') })).sort((a, b) => cmpTxt(a.ies + a.s, b.ies + b.s));
  const INDs = IND.slice(0, 10);
  const calor = (m, v, vs) => { const ok = vs.filter(x => x !== null && isFinite(x)); if (v === null || ok.length < 2 || !(m.sentido ?? 1)) return ''; const mn = Math.min(...ok), mx2 = Math.max(...ok); if (mx2 === mn) return ''; let t = (v - mn) / (mx2 - mn); if ((m.sentido ?? 1) < 0) t = 1 - t; return `--h:${Math.round(t * 120)}`; };
  if (supsT.length) { const mat = INDs.map(([m]) => supsT.map(x => ag(m, x.l)));
    card('pjSupT', 12, 'award', 'Performance por supervisor', 'Como no gerencial · verde = melhor da coluna, vermelho = pior · clique na linha para filtrar', `<div class="pj-tabw"><table class="pj-tab pj-calor"><thead><tr><th>Supervisor</th><th>IES</th><th>Cons.</th>${INDs.map(([, r2]) => `<th>${esc(r2)}</th>`).join('')}</tr></thead><tbody>${supsT.map((x, si) => `<tr class="${estP.sup === x.s ? 'sel' : ''}" data-sup="${esc(x.s)}" tabindex="0"><td>${esc(tituloN(x.s))}</td><td>${esc(x.ies === 'UJ' ? 'Unijorge' : x.ies)}</td><td>${x.l.length}</td>${INDs.map(([m], k) => { const v = mat[k][si], st = calor(m, v, mat[k]); return `<td${st ? ` class="pj-hc" style="${st}"` : ''}>${txt(m, v)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`); }
  // Quartil por supervisor + média por quartil (como a guia Quartil do gerencial)
  const QOPC = [['geral', 'Geral', todas.find(m => m.grupo === 'Geral' && m.tipo === 'quartil'), null], ...QS.map(([qm, nome]) => [qm.rotulo, nome, qm, (() => { const ant = todas[todas.indexOf(qm) - 1]; return ant && ant.tipo !== 'quartil' ? ant : null; })()])].filter(x => x[2]);
  const qSel = QOPC.find(x => x[0] === estP.qInd) || QOPC[0];
  if (qSel && supsT.length) { const [, qNome, qMt, qVal] = qSel;
    const contQ = l => [1, 2, 3, 4].map(n => l.filter(d => qn(d, qMt) === n).length);
    const medQ = qVal ? [1, 2, 3, 4].map(n => ag(qVal, baseQ.filter(d => qn(d, qMt) === n))) : null;
    const tots = [1, 2, 3, 4].map(n => baseQ.filter(d => qn(d, qMt) === n).length), totG = tots.reduce((a, b) => a + b, 0);
    // indicador de soma (aceites, matrículas): a média por consultor é o total ÷ consultores; taxa/tempo já vem como média
    const soma = qVal && /somar|contar/.test(qVal.tipo || '');
    const porCons = (l, n) => { const v = ag(qVal, l); return v === null || v === undefined ? null : soma ? (n ? v / n : null) : v; };
    const antQ = mesAnt ? doFonte.filter(d => d.mes === mesAnt && (!estP.ies || iesL(d) === estP.ies)) : [];
    const p1Ant = s2 => { const l = antQ.filter(d => d.supervisor === s2 && qn(d, qMt)); return l.length ? l.filter(d => qn(d, qMt) === 1).length / l.length : null; };
    const linhasQ = supsT.map(x => { const c = contQ(x.l), tot = c.reduce((a, b) => a + b, 0); return { x, c, tot, p1: tot ? c[0] / tot : 0, p12: tot ? (c[0] + c[1]) / tot : 0, med: qVal ? ag(qVal, x.l) : null, pa: p1Ant(x.s) }; }).filter(r => r.tot).sort((a, b) => b.p1 - a.p1 || b.p12 - a.p12);
    const dlt = (p1, pa) => pa === null ? '' : Math.round((p1 - pa) * 100) === 0 ? '<small class="pj-qd">=</small>' : `<small class="pj-qd ${p1 > pa ? 'sobe' : 'desce'}">${p1 > pa ? '▲' : '▼'}${Math.abs(Math.round((p1 - pa) * 100))}</small>`;
    // detalhe da equipe: quem está em cada quartil, com o valor e a posição
    const rkQ = new Map(baseQ.map(d => [d, qVal ? (() => { const v = valD(d, qVal); return v; })() : null]));
    const detalhe = x => `<div class="pj-qdet">${[1, 2, 3, 4].map(n => { const l = x.l.filter(d => qn(d, qMt) === n).sort((a, b) => (rkQ.get(b) ?? -1e9) - (rkQ.get(a) ?? -1e9)); return `<div><h5 style="--c:${COR_Q[n - 1]};--t:${n === 2 || n === 3 ? '#1b2a3a' : '#fff'}"><b>Q${n}</b> ${l.length} consultor(es)</h5>${l.length ? `<ul>${l.map(d => `<li><button type="button" data-ficha="${esc(d.nome)}">${esc(tituloN(d.nome))}</button>${qVal ? `<em>${txt(qVal, rkQ.get(d))}</em>` : ''}</li>`).join('')}</ul>` : '<p class="dica">ninguém</p>'}</div>`; }).join('')}</div>`;
    const pc = v => Math.round(v * 100) + '%';
    card('pjQS', 12, 'trophy', 'Quartil por supervisor', `${esc(qNome)} · cada barra mostra como a equipe se divide nos quartis da operação (Q1 = 25% melhores, Q4 = 25% piores) · equipes com mais Q1 primeiro · clique no nome do supervisor para ver quem está em cada quartil, ou num pedaço da barra para filtrar o painel`,
      `<div class="pj-qsel">${QOPC.map(([k, n]) => `<button type="button" class="pj-pill${k === qSel[0] ? ' sel' : ''}" data-qind="${esc(k)}">${esc(n)}</button>`).join('')}</div>
      <div class="pj-qsg"><div class="pj-qs">
        <div class="pj-ql pj-qcab"><span>Supervisor</span><div class="pj-qleg">${['melhores', 'acima da média', 'abaixo da média', 'piores'].map((t, i2) => `<i style="--c:${COR_Q[i2]};--t:${i2 === 1 || i2 === 2 ? '#1b2a3a' : '#fff'}"><b>Q${i2 + 1}</b> ${t}</i>`).join('')}</div><em>Cons.</em><em title="Parte da equipe no Q1 · seta: diferença em pontos para o mês anterior">Em Q1</em>${qVal ? `<em>${soma ? 'Média/cons.' : esc(rotCurto(qVal))}</em><em>${soma ? 'Total' : ''}</em>` : ''}</div>
        ${linhasQ.map(({ x, c, tot, p1, med, pa }) => `<details class="pj-qdw"><summary class="pj-ql"><span title="${esc(tituloN(x.s))} · clique para ver os consultores"><i class="pj-qseta">▸</i>${esc(tituloN(x.s))}</span><div class="pj-qb">${c.map((n, i2) => n ? `<button type="button" class="${estP.sup === x.s && estP.q && estP.q.rot === qMt.rotulo && estP.q.n === i2 + 1 ? 'sel' : ''}" style="flex:${n};--c:${COR_Q[i2]}" data-qsup="${esc(x.s)}" data-q="${esc(qMt.rotulo)}" data-qn="${i2 + 1}" data-qnome="${esc(qNome)}" data-tip="${esc(`<b>${esc(tituloN(x.s))} · Q${i2 + 1}</b><br>${n} de ${tot} consultor(es) (${pc(n / tot)})<br><small>clique para ver quem são</small>`)}">${n / tot >= .12 ? `Q${i2 + 1}<em>${n}</em>` : `<em>${n}</em>`}</button>` : '').join('')}</div>
          <em class="pj-qn">${tot}</em><em class="pj-qp" style="--c:${p1 >= .25 ? COR_Q[0] : p1 > 0 ? COR_Q[2] : COR_Q[3]}">${pc(p1)} ${dlt(p1, pa)}</em>${qVal ? `<em class="pj-qv">${soma ? fmt(med / tot, med / tot < 10 ? 1 : 0) : txt(qVal, med)}</em><em class="pj-qn">${soma ? txt(qVal, med) : ''}</em>` : ''}</summary>${detalhe(x)}</details>`).join('')}
        <div class="pj-ql pj-qtot"><span>Operação</span><div class="pj-qb pj-qbt">${tots.map((n, i2) => n ? `<i style="flex:${n};--c:${COR_Q[i2]}">Q${i2 + 1}<em>${n}</em></i>` : '').join('')}</div><em class="pj-qn">${totG}</em><em class="pj-qp">${totG ? pc(tots[0] / totG) : '—'}</em>${qVal ? `<em class="pj-qv">${soma ? fmt(ag(qVal, baseQ) / totG, 1) : txt(qVal, ag(qVal, baseQ))}</em><em class="pj-qn">${soma ? txt(qVal, ag(qVal, baseQ)) : ''}</em>` : ''}</div>
      </div>
      ${medQ ? `<div class="pj-medq"><h4>${esc(rotCurto(qVal))} por consultor</h4><p class="pj-medq-d">Média de cada consultor, por quartil — mostra a distância entre os melhores e os piores.</p>${[1, 2, 3, 4].map((n, i2) => { const v = porCons(baseQ.filter(d => qn(d, qMt) === n), tots[i2]); return `<div><span style="--c:${COR_Q[i2]}">Q${n}</span><small>${tots[i2]} cons.</small><b>${tots[i2] && v !== null ? (soma ? fmt(v, v < 10 ? 1 : 0) : txt(qVal, v)) : 'ninguém'}</b></div>`; }).join('')}</div>` : ''}</div>`); }
  // ranking de consultores do foco (clique filtra no consultor)
  const baseR = filtra(doMes, 'cons').map(d => ({ d, v: foco ? valD(d, foco) : null })).filter(p => p.v !== null && p.v !== undefined && isFinite(p.v)).sort((a, b) => (b.v - a.v) * (melhor < 0 ? -1 : 1));
  const mxR = Math.max(...baseR.map(p => Math.abs(p.v)), 1e-9);
  card('pjRank', 4, 'users', 'Consultores', `${esc(foco ? rotCurto(foco) : '')}${melhor < 0 ? ' · menor é melhor' : ''} · clique para filtrar`, baseR.length ? `<div class="pj-lista pj-rol">${baseR.map((p, i) => `<div class="pj-lin2${estP.cons === p.d.nome ? ' sel' : ''}"><button type="button" class="pj-lin" data-cons="${esc(p.d.nome)}"><span><em>${i + 1}</em>${esc(tituloN(p.d.nome))}</span><i style="--w:${Math.max(3, Math.abs(p.v) / mxR * 100)}%"></i><b>${txt(foco, p.v)}</b></button><button type="button" class="pj-fi" data-ficha="${esc(p.d.nome)}" title="Abrir a ficha" aria-label="Abrir a ficha">${G.ic('user')}</button></div>`).join('')}</div>` : '');

  raiz.innerHTML = `<section class="pj-hero">
    <div class="pj-hero-top"><div>${opSel()}<small>Planejamento · ${OPC}</small><h1>${mesTxt(est.mes)}</h1><p>${ls.length} consultor(es)${mesAnt ? ` · comparado com ${mesTxt(mesAnt)}` : ''} · aba Performance Agentes</p></div>
      <div class="pj-filtros"><label>Mês<select id="pjMes">${meses.map(m => `<option value="${m}"${m === est.mes ? ' selected' : ''}>${mesTxt(m)}</option>`).join('')}</select></label>
      <label>IES<select id="pjIes"><option value="">UVA e Unijorge</option><option value="UVA"${estP.ies === 'UVA' ? ' selected' : ''}>UVA</option><option value="UJ"${estP.ies === 'UJ' ? ' selected' : ''}>Unijorge</option></select></label>
      <label>Supervisor<select id="pjSup"><option value="">Todos</option>${sups.map(s => `<option value="${esc(s)}"${s === estP.sup ? ' selected' : ''}>${esc(tituloN(s))}</option>`).join('')}</select></label></div></div>
    <div class="pj-kpis">${KP.map(([m, r]) => `<button type="button" class="pj-k${foco === m ? ' sel' : ''}" data-foco="${esc(m.rotulo)}"><small>${r}</small><b>${txt(m, ag(m, ls))}</b>${fdel(m, ls, la)}</button>`).join('')}</div>
    <div class="pj-chips">${chips.length ? chips.map(([k, t]) => `<button type="button" class="pj-chip" data-tira="${k}">${esc(t)} <b>×</b></button>`).join('') + '<span class="pj-esc"><kbd>Esc</kbd> desfaz o último filtro</span>' : '<span class="pj-esc">Clique num supervisor, numa faixa de quartil ou num consultor para filtrar tudo · clique de novo ou <kbd>Esc</kbd> para desfazer</span>'}</div>
  </section>
  <div class="pj-g12">${cards.join('') || '<div class="vazio"><b>Sem dados para este filtro.</b></div>'}</div>`;
  G.icones(raiz);
  graficos.forEach(g => {
    const el = document.getElementById(g.id), series = [];
    if (la.length) series.push({ nome: mesTxt(mesAnt), fraco: true, valores: g.serie.map(([mt]) => ag(mt, la)) });
    series.push({ nome: mesTxt(est.mes), valores: g.serie.map(([mt]) => ag(mt, ls)) });
    pjBarras(el, g.serie.map(x => x[1]), series, { fmt: g.f, altura: g.altura, sel: g.serie.findIndex(([mt]) => mt === foco), clique: i => { const mt = g.serie[i][0]; estP.foco = estP.foco === mt.rotulo ? '' : mt.rotulo; render(); } });
  });
  raiz.querySelectorAll('[data-foco]').forEach(b => b.onclick = () => { estP.foco = estP.foco === b.dataset.foco ? '' : b.dataset.foco; render(); });
  raiz.querySelectorAll('[data-sup]').forEach(b => b.onclick = () => pjFiltro('sup', b.dataset.sup === '—' ? '' : b.dataset.sup));
  const tira = t => { estP.pilha = estP.pilha.filter(x => x !== t); };
  raiz.querySelectorAll('[data-q]').forEach(b => b.onclick = () => {
    const q = { rot: b.dataset.q, n: +b.dataset.qn, nome: b.dataset.qnome };
    if (!b.dataset.qsup) return pjFiltro('q', q);
    // faixa do quartil por supervisor: filtra supervisor + quartil juntos; clicar de novo desfaz os dois
    const mesmo = estP.sup === b.dataset.qsup && estP.q && estP.q.rot === q.rot && estP.q.n === q.n;
    tira('sup'); tira('q');
    if (mesmo) { estP.sup = ''; estP.q = null; } else { estP.sup = b.dataset.qsup; estP.q = q; estP.pilha.push('sup', 'q'); }
    render(); });
  raiz.querySelectorAll('[data-ies]').forEach(b => b.onclick = () => pjFiltro('ies', b.dataset.ies));
  raiz.querySelectorAll('[data-qind]').forEach(b => b.onclick = () => { estP.qInd = b.dataset.qind; render(); });
  raiz.querySelectorAll('tr[data-sup]').forEach(tr => tr.onkeydown = e => { if (e.key === 'Enter') tr.click(); });
  raiz.querySelectorAll('[data-cons]').forEach(b => b.onclick = () => pjFiltro('cons', b.dataset.cons));
  raiz.querySelectorAll('[data-ficha]').forEach(b => b.onclick = () => A.abrirFicha && A.abrirFicha(b.dataset.ficha));
  // clicar num pedaço da barra filtra o painel (não abre/fecha o detalhe da equipe)
  raiz.querySelectorAll('.pj-qdw summary .pj-qb button').forEach(b => b.addEventListener('click', e => e.preventDefault()));
  // detalhe aberto continua aberto quando o painel redesenha
  raiz.querySelectorAll('.pj-qdw').forEach(d => { const k = d.querySelector('summary span').textContent; if (estP.qAbertos && estP.qAbertos.has(k)) d.open = true; d.addEventListener('toggle', () => { estP.qAbertos = estP.qAbertos || new Set(); if (d.open) estP.qAbertos.add(k); else estP.qAbertos.delete(k); }); });
  raiz.querySelectorAll('[data-tira]').forEach(b => b.onclick = () => pjFiltro(b.dataset.tira, null));
  ligarOp();
  document.getElementById('pjMes').onchange = e => { est.mes = e.target.value; render(); };
  document.getElementById('pjIes').onchange = e => pjFiltro('ies', e.target.value);
  document.getElementById('pjSup').onchange = e => pjFiltro('sup', e.target.value);
}

/* ---------------- Resultado gerencial (Gerente e Coordenador): consolidado de tudo ----------------
   Admissão e Serviços (relatório de desempenho), Qualidade (monitorias e auditoria da IA) e Pessoas (BD). */
const estG = { mes: '', ies: '' };
function opCtx(op) {
  D = Object.assign(vazio(), ler(KEY, {}) || {});
  const fontes = Object.keys(D.modelos).filter(f => D.modelos[f].consolidado);
  const de = d => opDaLinha(d) === op;
  const fonte = fontes.sort((a, b) => D.dados.filter(d => d.fonte === b && de(d)).length - D.dados.filter(d => d.fonte === a && de(d)).length)[0];
  if (!fonte || !D.dados.some(d => d.fonte === fonte && de(d))) return null;
  const todas = metricasDe(fonte), M = (g, s) => acharT(todas, g, s), serv = op === 'Serviços';
  const ag0 = (mt, l) => { if (!mt) return null; if (mt.partes) { const xs = mt.partes.map(p => agregar(p, l, todas)).filter(v => v !== null); return xs.length ? xs.reduce((a, b) => a + b, 0) : null; } return agregar(mt, l, todas); };
  const soma = (rot, ...ps) => { const pp = ps.filter(Boolean); return pp.length ? { rotulo: rot, grupo: 'Soma', sub: rot, tipo: 'somar', sentido: 1, partes: pp } : null; };
  const AC = serv ? soma('Aceites', M('Aceite reingresso', 'aceites reingresso - total'), M('Aceite calouros', 'aceites calouros - total')) : M('Aceite', 'total');
  const MA = serv ? soma('Matrículas', M('Matrícula reingresso', 'matricula reingresso - total'), M('Matrícula calouros', 'matricula calouros - total')) : M('Matrícula', 'total');
  const linhas = D.dados.filter(d => d.fonte === fonte && de(d));
  const meses = [...new Set(linhas.map(d => d.mes))].sort();
  return { op, serv, todas, M, AC, MA, ag: ag0, linhas, meses, qg: todas.find(m => m.grupo === 'Geral' && m.tipo === 'quartil') };
}
// indicadores do mês por operação (para o plano de ação da coordenação)
A.indicadoresPlano = mes => ['Admissão', 'Serviços'].map(opCtx).filter(Boolean).map(o => {
  const M = o.M, ms = o.meses.filter(m => !mes || m <= mes), m1 = mes && o.meses.includes(mes) ? mes : ms[ms.length - 1], m0 = o.meses[o.meses.indexOf(m1) - 1];
  const l1 = o.linhas.filter(d => d.mes === m1), l0 = m0 ? o.linhas.filter(d => d.mes === m0) : [];
  const lista = (o.serv ? [[M('Chamadas', 'efetividade'), 'Efetividade'], [M('Aceite reingresso', 'aceites reingresso - total'), 'Aceites reingresso'], [M('Matrícula reingresso', 'matricula reingresso - total'), 'Matrículas reingresso'], [M('Aceite calouros', 'aceites calouros - total'), 'Aceites calouros'], [M('Matrícula calouros', 'matricula calouros - total'), 'Matrículas calouros'], [M('Retenção', 'revertidos'), 'Revertidos'], [M('Retenção', 'taxa de revertido'), 'Taxa de reversão'], [M('Ponto', 'abs'), 'ABS'], [M('C-SAT', 'c-sat final'), 'C-SAT final'], [M('Qualidade', 'nota monitor'), 'Nota monitor'], [M('TMA', 'outbound'), 'TMA outbound'], [M('Pausa', 'tempo em pausa'), 'Tempo em pausa']]
    : [[M('Chamadas', 'efetividade'), 'Efetividade'], [o.AC, 'Aceites'], [o.MA, 'Matrículas'], [M('Ponto', 'abs'), 'ABS'], [M('C-SAT', 'c-sat final'), 'C-SAT final'], [M('Qualidade', 'nota monitor'), 'Nota monitor'], [M('Aderência', 'aderencia'), 'Aderência'], [M('HubSpot', 'criacao de lead'), 'Leads HubSpot'], [M('TMA', 'outbound'), 'TMA outbound'], [M('Pausa', 'tempo em pausa'), 'Tempo em pausa']]).filter(([m]) => m);
  const tx = (m, v) => v === null || v === undefined ? '—' : m.tipo === 'tempo' ? horas(v) : ehTempo(m.tipo) ? mmss(v) : valorTxt(m, v);
  return { op: o.op, mes: m1, ind: lista.map(([m, rot]) => { const v = o.ag(m, l1), a = l0.length ? o.ag(m, l0) : null; return { rot, tipo: m.tipo, sentido: m.sentido ?? 1, v, a, txt: tx(m, v), txtA: tx(m, a) }; }).filter(x => x.v !== null) };
});
A.renderGerencial = (el, extra = {}) => {
  const ops = ['Admissão', 'Serviços'].map(opCtx).filter(Boolean);
  const mesesT = [...new Set([...ops.flatMap(o => o.meses), ...(window.MON_MESES ? MON_MESES() : [])])].filter(m => /^\d{4}-\d{2}$/.test(m)).sort();
  if (!mesesT.length) { el.innerHTML = '<div class="vazio"><b>Ainda não há dados para o resultado gerencial.</b><p>Em <b>Configuração</b>, importe os relatórios de Admissão e Serviços e a base da qualidade.</p></div>'; return; }
  if (!estG.mes || !mesesT.includes(estG.mes)) estG.mes = mesesT[mesesT.length - 1];
  const mes = estG.mes, mAnt = (() => { const d = new Date(mes + '-15'); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); })();
  const emAndamento = mes === new Date().toISOString().slice(0, 7);
  const iesL = d => iesDe(d.ies), fIes = l => estG.ies ? l.filter(d => iesL(d) === estG.ies) : l;
  const doMes = (o, m) => fIes(o.linhas.filter(d => d.mes === m));
  const txt = (mt, v) => v === null || v === undefined ? '—' : mt.tipo === 'tempo' ? horas(v) : ehTempo(mt.tipo) ? mmss(v) : valorTxt(mt, v);
  const dl = (mt, v, a) => v === null || a === null || v === undefined || a === undefined ? '' : DB.delta(v, a, mt.sentido ?? 0, mt.tipo === 'pct' ? 'pct' : ehTempo(mt.tipo) ? 'tempo' : '');
  const qn = (d, qm) => +((String(V(d, qm) || '').match(/[1-4]/) || [0])[0]);
  const cards = [], graf = [];
  const card = (id, span, ic, tit, sub, corpo) => { if (corpo) cards.push(`<article class="pj-c pj-s${span}" id="${id}"><header><span class="pj-ic">${G.ic(ic)}</span><div><h3>${tit}</h3>${sub ? `<p>${sub}</p>` : ''}</div></header>${corpo}</article>`); };
  // KPIs por operação
  const kOp = o => { const l = doMes(o, mes), la = doMes(o, mAnt), M = o.M;
    const conv = { rotulo: 'conv', tipo: 'pct', sentido: 1 }, cv = ll => { const a = o.ag(o.AC, ll), m = o.ag(o.MA, ll); return a ? m / a : null; };
    const itens = (o.serv ? [[M('Chamadas', 'total'), 'Chamadas'], [M('Chamadas', 'efetividade'), 'Efetividade'], [o.AC, 'Aceites'], [o.MA, 'Matrículas'], [M('Retenção', 'revertidos'), 'Revertidos'], [M('Retenção', 'cancelados'), 'Cancelados'], [M('Retenção', 'taxa de revertido'), 'Taxa de reversão'], [M('Ponto', 'abs'), 'ABS'], [M('C-SAT', 'c-sat final'), 'C-SAT final']]
      : [[M('Chamadas', 'total'), 'Chamadas'], [M('Chamadas', 'efetividade'), 'Efetividade'], [o.AC, 'Aceites'], [o.MA, 'Matrículas'], [conv, 'Mat. / aceite'], [M('Ponto', 'abs'), 'ABS'], [M('C-SAT', 'c-sat final'), 'C-SAT final'], [M('Aderência', 'aderencia'), 'Aderência']]).filter(([m]) => m);
    return { l, la, html: itens.map(([m, r]) => { const v = m === conv ? cv(l) : o.ag(m, l), a = la.length ? (m === conv ? cv(la) : o.ag(m, la)) : null; if (v === null) return ''; return `<div class="pj-k gk"><small>${r}</small><b>${txt(m, v)}</b>${dl(m, v, a)}</div>`; }).join('') };
  };
  const K = ops.map(o => ({ o, ...kOp(o) }));
  // qualidade e pessoas
  const mon = window.MON_RESUMO ? MON_RESUMO(mes) : null, k = mon && mon.mes === mes ? mon.kpi : null;
  const ia = window.IA_RESUMO ? IA_RESUMO(mes) : null;
  const P = extra.pessoas ? extra.pessoas(mes) : null, Pa = extra.pessoas ? extra.pessoas(mAnt) : null;
  const fp1 = v => v === null || v === undefined || !isFinite(v) ? '—' : fmt(v, 1) + '%';
  const dpp = (v, a, inv) => v === null || a === null || v === undefined || a === undefined || !isFinite(v) || !isFinite(a) ? '' : DB.delta(v / 100, a / 100, inv ? -1 : 1, 'pct');
  const qk = [k && k.total ? `<div class="pj-k gk"><small>Nota monitorias</small><b>${fp1(k.nota)}</b>${dpp(k.nota, k.notaAnt)}</div>` : '',
    ia && ia.n ? `<div class="pj-k gk"><small>Nota auditoria IA</small><b>${fp1(ia.notaIA)}</b><span class="db-delta neutro">${ia.n} ligações</span></div>` : '',
    k && k.geral && k.geral.meta ? `<div class="pj-k gk"><small>Monitorias × meta</small><b>${fmt(k.geral.feitas / k.geral.meta * 100, 0)}%</b><span class="db-delta neutro">${fmt(k.geral.feitas, 0)} de ${fmt(k.geral.meta, 0)}</span></div>` : '',
    k && k.total ? `<div class="pj-k gk"><small>Com feedback</small><b>${fmt(k.fb.com / k.total * 100, 0)}%</b><span class="db-delta neutro">${k.fb.pend} pendente(s)</span></div>` : '',
    P ? `<div class="pj-k gk"><small>Consultores ativos</small><b>${fmt(P.ativos, 0)}</b>${Pa ? DB.delta(P.ativos, Pa.ativos, 0, '') : ''}</div>` : '',
    P ? `<div class="pj-k gk"><small>Desligados no mês</small><b>${fmt(P.desl, 0)}</b><span class="db-delta neutro">${fmt(P.admitidos, 0)} admitido(s)</span></div>` : ''].join('');
  // ---- um bloco por operação: Admissão (Captação) e Serviços (Permanência) ----
  const linhasSup = [];
  K.forEach(x => { const o = x.o, M = o.M, id = o.serv ? 'S' : 'A';
    const conv = { rotulo: 'conv', tipo: 'pct', sentido: 1 }, cv = ll => { const a = o.ag(o.AC, ll), m = o.ag(o.MA, ll); return a ? m / a : null; };
    const agx = (m, l) => m === conv ? cv(l) : o.ag(m, l);
    const IND = (o.serv ? [[M('Chamadas', 'total'), 'Chamadas'], [M('Chamadas', 'efetividade'), 'Efetividade'], [M('Aceite reingresso', 'aceites reingresso - total'), 'Aceites reingresso'], [M('Matrícula reingresso', 'matricula reingresso - total'), 'Matrículas reingresso'], [M('Aceite calouros', 'aceites calouros - total'), 'Aceites calouros'], [M('Matrícula calouros', 'matricula calouros - total'), 'Matrículas calouros'], [M('Retenção', 'revertidos'), 'Revertidos'], [M('Retenção', 'cancelados'), 'Cancelados'], [M('Retenção', 'taxa de revertido'), 'Taxa de reversão'], [M('TMA', 'outbound'), 'TMA outbound'], [M('Pós-chamada', 'total'), 'Pós-chamada'], [M('Ponto', 'abs'), 'ABS'], [M('C-SAT', 'c-sat final'), 'C-SAT final'], [M('Qualidade', 'nota monitor'), 'Nota monitor (relatório)'], [M('Pausa', 'tempo em pausa'), 'Tempo em pausa']]
      : [[M('Chamadas', 'total'), 'Chamadas'], [M('Chamadas', 'efetividade'), 'Efetividade'], [o.AC, 'Aceites'], [o.MA, 'Matrículas'], [conv, 'Matrícula ÷ aceite'], [M('TMA', 'outbound'), 'TMA outbound'], [M('Pós-chamada', 'total'), 'Pós-chamada'], [M('Ponto', 'abs'), 'ABS'], [M('C-SAT', 'c-sat final'), 'C-SAT final'], [M('Qualidade', 'nota monitor'), 'Nota monitor (relatório)'], [M('Aderência', 'aderencia'), 'Aderência'], [M('HubSpot', 'criacao de lead'), 'Leads HubSpot'], [M('Pausa', 'tempo em pausa'), 'Tempo em pausa']]).filter(([m]) => m && agx(m, x.l) !== null);
    cards.push(`<div class="pj-s12 g-sec"><h2>${o.op}<small>${o.serv ? 'Permanência' : 'Captação'}</small></h2><span>${x.l.length} consultor(es) · ${mesTxt(mes)}</span></div>`);
    card('gInd' + id, 5, 'chart', 'Indicadores', `${mesTxt(mes)} × ${mesTxt(mAnt)}`, `<div class="pj-tabw"><table class="pj-tab"><thead><tr><th>Indicador</th><th>${MESES[+mes.slice(5, 7) - 1]}/${mes.slice(2, 4)}</th><th>${MESES[+mAnt.slice(5, 7) - 1]}/${mAnt.slice(2, 4)}</th><th>Variação</th></tr></thead><tbody>${IND.map(([m, r]) => { const v = agx(m, x.l), a = x.la.length ? agx(m, x.la) : null; return `<tr><td>${esc(r)}</td><td><b>${txt(m, v)}</b></td><td>${a === null ? '—' : txt(m, a)}</td><td>${dl(m, v, a)}</td></tr>`; }).join('')}</tbody></table></div>`);
    // por IES + quartil geral + evolução, empilhados ao lado
    const C = (o.serv ? [['Chamadas', M('Chamadas', 'total')], ['Efetividade', M('Chamadas', 'efetividade')], ['Aceites', o.AC], ['Matrículas', o.MA], ['Revertidos', M('Retenção', 'revertidos')], ['Taxa reversão', M('Retenção', 'taxa de revertido')], ['ABS', M('Ponto', 'abs')], ['C-SAT', M('C-SAT', 'c-sat final')]]
      : [['Chamadas', M('Chamadas', 'total')], ['Efetividade', M('Chamadas', 'efetividade')], ['Aceites', o.AC], ['Matrículas', o.MA], ['ABS', M('Ponto', 'abs')], ['C-SAT', M('C-SAT', 'c-sat final')], ['Aderência', M('Aderência', 'aderencia')]]).filter(c => c[1] && o.ag(c[1], x.l) !== null);
    const segs = ['UVA', 'UJ'].map(i => ({ i, l: x.l.filter(d => iesL(d) === i) })).filter(s => s.l.length);
    const iesHtml = segs.length ? `<article class="pj-c"><header><span class="pj-ic">${G.ic('layers')}</span><div><h3>Por IES</h3><p>Como a Performance IES dos gerenciais · ▲ = melhor IES · clique para filtrar</p></div></header><div class="pj-tabw"><table class="pj-tab pj-ies"><thead><tr><th>IES</th><th>Cons.</th>${C.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>${segs.map(sg => `<tr><td><button type="button" class="pj-th${estG.ies === sg.i ? ' sel' : ''}" data-gies="${sg.i}">${sg.i === 'UJ' ? 'Unijorge' : 'UVA'}</button></td><td>${sg.l.length}</td>${C.map(([, m]) => { const v = o.ag(m, sg.l), vs = segs.map(z => o.ag(m, z.l)).filter(y => y !== null), bom = vs.length > 1 && (m.sentido ?? 1) !== 0 ? ((m.sentido ?? 1) < 0 ? Math.min(...vs) : Math.max(...vs)) : null; return `<td class="${bom !== null && v === bom ? 'pj-melhor' : ''}">${txt(m, v)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div></article>` : '';
    const qsegs = o.qg ? [['', x.l], ['UVA', x.l.filter(d => iesL(d) === 'UVA')], ['UJ', x.l.filter(d => iesL(d) === 'UJ')]].filter(([i, l]) => l.length && (!i || !estG.ies)).map(([i, l]) => ({ nome: i ? (i === 'UJ' ? 'Unijorge' : 'UVA') : 'Geral', c: [1, 2, 3, 4].map(n => l.filter(d => qn(d, o.qg) === n).length), forte: !i })) : [];
    const qHtml = qsegs.some(s => s.c.some(Boolean)) ? `<article class="pj-c"><header><span class="pj-ic">${G.ic('trophy')}</span><div><h3>Quartil geral</h3><p>Consultores em cada quartil</p></div></header><div class="pj-qs">${qsegs.map(s => { const t = s.c.reduce((a, b) => a + b, 0); if (!t) return ''; return `<div class="pj-ql"><span${s.forte ? ' style="color:var(--marca-escura)"' : ''}>${esc(s.nome)}</span><div class="pj-qb">${s.c.map((n, i) => n ? `<div class="pj-qf" style="flex:${n};--c:${COR_Q[i]}" data-tip="${esc(`<b>${esc(s.nome)} · Q${i + 1}</b><br>${n} consultor(es) · ${fmt(n / t * 100, 0)}%`)}">Q${i + 1}<em>${n}</em></div>` : '').join('')}</div></div>`; }).join('')}</div></article>` : '';
    const ms = o.meses.filter(m => m <= mes).slice(-6), se = [[o.AC, 'Aceites', 'var(--s1)'], [o.MA, 'Matrículas', 'var(--s3)']].concat(o.serv ? [[M('Retenção', 'revertidos'), 'Revertidos', 'var(--s2)']] : []).filter(z => z[0]);
    const evoHtml = ms.length > 1 && se.length ? `<article class="pj-c"><header><span class="pj-ic">${G.ic('activity')}</span><div><h3>Evolução</h3><p>Últimos ${ms.length} meses${emAndamento ? ' · mês atual em andamento' : ''}</p></div></header><div id="gEvo${id}" class="pj-gr"></div></article>` : '';
    if (evoHtml) graf.push(() => DB.linhasCat(document.getElementById('gEvo' + id), ms.map(m => MESES[+m.slice(5, 7) - 1] + '/' + m.slice(2, 4)), se.map(([mt, n, c]) => ({ nome: n, cor: c, valores: ms.map(m => o.ag(mt, doMes(o, m))) })), { altura: 190, rotFora: true, fmt: v => fmt(v, 0), curto: v => fmt(v, 0) }));
    if (iesHtml || qHtml || evoHtml) cards.push(`<div class="pj-s7 g-col">${iesHtml}${qHtml}${evoHtml}</div>`);
    // mapa das equipes da operação
    const g = {}; x.l.forEach(d => (g[d.supervisor || '—'] = g[d.supervisor || '—'] || []).push(d));
    const rows = Object.entries(g).map(([s2, l]) => ({ s: s2, l, ies: [...new Set(l.map(iesL))].join('/') })).sort((a, b) => cmpTxt(a.ies + a.s, b.ies + b.s));
    rows.forEach(r => linhasSup.push({ ...r, op: o.op, o }));
    const CM = (o.serv ? [['Chamadas', M('Chamadas', 'total'), 1], ['Efetividade', M('Chamadas', 'efetividade'), 1], ['Aceites', o.AC, 1], ['Matrículas', o.MA, 1], ['Revertidos', M('Retenção', 'revertidos'), 1], ['Taxa reversão', M('Retenção', 'taxa de revertido'), 1], ['ABS', M('Ponto', 'abs'), -1], ['C-SAT', M('C-SAT', 'c-sat final'), 1], ['Nota monitor', M('Qualidade', 'nota monitor'), 1]]
      : [['Chamadas', M('Chamadas', 'total'), 1], ['Efetividade', M('Chamadas', 'efetividade'), 1], ['Aceites', o.AC, 1], ['Matrículas', o.MA, 1], ['ABS', M('Ponto', 'abs'), -1], ['C-SAT', M('C-SAT', 'c-sat final'), 1], ['Nota monitor', M('Qualidade', 'nota monitor'), 1], ['Aderência', M('Aderência', 'aderencia'), 1]]).filter(c => c[1] && o.ag(c[1], x.l) !== null);
    if (rows.length) { const vals = CM.map(([, m]) => rows.map(r => o.ag(m, r.l))), q4 = rows.map(r => o.qg ? r.l.filter(d => qn(d, o.qg) === 4).length / (r.l.filter(d => qn(d, o.qg)).length || 1) : null);
      const cal = (vs, v, sent) => { const ok = vs.filter(y => y !== null && isFinite(y)); if (v === null || ok.length < 2) return ''; const mn = Math.min(...ok), mx = Math.max(...ok); if (mx === mn) return ''; let t = (v - mn) / (mx - mn); if (sent < 0) t = 1 - t; return ` class="pj-hc" style="--h:${Math.round(t * 120)}"`; };
      card('gMapa' + id, 12, 'award', 'Mapa das equipes · ' + o.op, 'Como a Performance Supervisores dos gerenciais · verde = melhor, vermelho = pior' + (podePj() ? ' · clique para abrir no Planejamento' : ''), `<div class="pj-tabw"><table class="pj-tab pj-calor"><thead><tr><th>Supervisor</th><th>IES</th><th>Cons.</th>${CM.map(c => `<th>${c[0]}</th>`).join('')}${o.qg ? '<th>% Q4 geral</th>' : ''}</tr></thead><tbody>${rows.map((r, i) => `<tr data-gsup="${esc(r.s)}" data-gop="${o.op}" tabindex="0"><td>${esc(tituloN(r.s))}</td><td>${esc(r.ies === 'UJ' ? 'Unijorge' : r.ies)}</td><td>${r.l.length}</td>${CM.map(([, m, sent], k2) => `<td${cal(vals[k2], vals[k2][i], sent)}>${txt(m, vals[k2][i])}</td>`).join('')}${o.qg ? `<td${cal(q4, q4[i], -1)}>${q4[i] === null ? '—' : fmt(q4[i] * 100, 0) + '%'}</td>` : ''}</tr>`).join('')}</tbody></table></div>`); }
  });
  if (K.length) cards.push(`<div class="pj-s12 g-sec"><h2>Qualidade e pessoas<small>Monitorias, auditoria da IA e BD</small></h2><span>${mesTxt(mes)}</span></div>`);
  // qualidade
  if (k && k.total) { const ofs = (k.pecs || []).slice(0, 4);
    card('gQual', P ? 6 : 12, 'headset', 'Qualidade', `${k.total} monitoria(s) no mês${ia && ia.n ? ` · ${ia.n} auditoria(s) da IA` : ''}`, `<div class="gq">
      <div class="gq-notas">${(k.ops || []).map(x => `<div><small>${esc(x.o)}</small><b style="color:${x.nota >= 90 ? 'var(--bom-txt)' : x.nota >= 80 ? 'var(--marca)' : 'var(--ruim)'}">${fp1(x.nota)}</b><span>${x.n} monit.</span></div>`).join('')}${ia && ia.n ? `<div class="gq-ia"><small>IA × humana</small><b>${fp1(ia.notaIA)} · ${fp1(ia.notaH)}</b><span>${ia.gap === null ? '' : (ia.gap > 0 ? '+' : '') + fmt(ia.gap, 1) + ' p.p.'}</span></div>` : ''}</div>
      ${ofs.length ? `<h4>Ofensores mais frequentes</h4>${ofs.map(x => `<div class="gq-of"><span>${esc(x.pec)}</span><i style="--w:${Math.max(4, x.mons / (k.total || 1) * 100)}%"></i><b>${x.mons}</b></div>`).join('')}` : ''}</div>`); }
  // pessoas
  // auditoria automática da IA do mês escolhido (a mesma da Qualidade)
  const iaHtml = window.IA_SECAO ? IA_SECAO(mes) : '';
  if (iaHtml) cards.push(`<div class="pj-s12 g-ia">${iaHtml}</div>`);
  if (P) card('gPes', k && k.total ? 6 : 12, 'users', 'Pessoas', `BD${P.periodo ? ' de ' + mesTxt(P.periodo) : ''} · movimentação e ocorrências do mês`, `<div class="pj-mini gp">${[['Ativos', P.ativos], ['Admissão', P.porOp['Admissão'] || 0], ['Serviços', P.porOp['Serviços'] || 0], ['Admitidos', P.admitidos], ['Desligados', P.desl], ['Faltas', P.faltas], ['Atestados', P.atest], ['Supervisores', P.sups]].map(([r, v]) => `<div class="pj-st"><small>${r}</small><b>${fmt(v || 0, 0)}</b></div>`).join('')}</div>`);
  // destaques e alertas automáticos
  const dest = [];
  K.forEach(x => { const o = x.o; [[o.AC, 'aceites'], [o.MA, 'matrículas'], [o.M('Ponto', 'abs'), 'ABS'], [o.M('C-SAT', 'c-sat final'), 'C-SAT'], [o.M('Chamadas', 'efetividade'), 'efetividade']].forEach(([m, r]) => { if (!m || !x.la.length || emAndamento) return; const v = o.ag(m, x.l), a = o.ag(m, x.la); if (v === null || a === null || !a) return;
    const d = m.tipo === 'pct' ? (v - a) * 100 : (v - a) / Math.abs(a) * 100, ruim = (m.sentido ?? 1) < 0 ? d > 0 : d < 0;
    if (Math.abs(d) >= (m.tipo === 'pct' ? 2 : 10)) dest.push({ ruim, peso: Math.abs(d), t: `<b>${o.op}</b>: ${r} ${d > 0 ? 'subiu' : 'caiu'} ${fmt(Math.abs(d), 1)}${m.tipo === 'pct' ? ' p.p.' : '%'} (${txt(m, a)} → ${txt(m, v)})` }); }); });
  linhasSup.forEach((r, i) => { const q = r.o.qg ? r.l.filter(d => qn(d, r.o.qg) === 4).length : 0; if (r.l.length >= 4 && q / r.l.length >= .4) dest.push({ ruim: true, peso: q / r.l.length * 20, t: `<b>${esc(tituloN(r.s))}</b> (${r.op}): ${q} de ${r.l.length} consultores no Q4 geral` }); });
  if (ia && ia.gap !== null && ia.gap !== undefined && Math.abs(ia.gap) >= 8) dest.push({ ruim: ia.gap < 0, peso: Math.abs(ia.gap), t: `Auditoria da IA ${ia.gap < 0 ? 'abaixo' : 'acima'} da monitoria humana em ${fmt(Math.abs(ia.gap), 1)} p.p.` });
  if (k && k.abaixoMeta && k.abaixoMeta.length) dest.push({ ruim: true, peso: 5, t: `${k.abaixoMeta.length} avaliador(es) abaixo da meta de monitorias` });
  if (k && k.fb && k.fb.pend) dest.push({ ruim: true, peso: 4, t: `${k.fb.pend} monitoria(s) sem feedback registrado` });
  dest.sort((a, b) => (b.ruim - a.ruim) || b.peso - a.peso);
  if (dest.length) card('gDest', 12, 'flag', 'Destaques e alertas', emAndamento ? 'Mês em andamento: as variações contra o mês anterior só aparecem quando o mês fechar' : 'Gerados automaticamente a partir dos dados do mês', `<div class="gd">${dest.slice(0, 10).map(d => `<div class="gd-i ${d.ruim ? 'ruim' : 'bom'}">${G.ic(d.ruim ? 'alert' : 'trophy')}<span>${d.t}</span></div>`).join('')}</div>`);

  el.innerHTML = `<section class="pj-hero">
    <div class="pj-hero-top"><div><small>Resultado gerencial · consolidado</small><h1>${mesTxt(mes)}${emAndamento ? ' <span class="g-and">em andamento</span>' : ''}</h1><p>Admissão e Serviços (desempenho), qualidade e pessoas · comparado com ${mesTxt(mAnt)}</p></div>
      <div class="pj-filtros"><label>Mês<select id="gMes">${mesesT.slice().reverse().map(m => `<option value="${m}"${m === mes ? ' selected' : ''}>${mesTxt(m)}</option>`).join('')}</select></label>
      <label>IES<select id="gIesSel"><option value="">UVA e Unijorge</option><option value="UVA"${estG.ies === 'UVA' ? ' selected' : ''}>UVA</option><option value="UJ"${estG.ies === 'UJ' ? ' selected' : ''}>Unijorge</option></select></label>
      <label>&nbsp;<button type="button" class="pj-btn" id="gImp">${G.ic('print')} Imprimir</button></label></div></div>
    ${K.map(x => `<div class="g-grupo"><span>${x.o.op}<small>${x.o.serv ? 'Permanência' : 'Captação'} · ${x.l.length} cons.</small></span><div class="pj-kpis">${x.html}</div></div>`).join('')}
    ${qk ? `<div class="g-grupo"><span>Qualidade e pessoas<small>monitorias e BD</small></span><div class="pj-kpis">${qk}</div></div>` : ''}
  </section>
  <div class="pj-g12">${cards.join('')}</div>`;
  G.icones(el);
  graf.forEach(f => { try { f(); } catch (e) { console.error(e); } });
  el.querySelector('#gMes').onchange = e => { estG.mes = e.target.value; A.renderGerencial(el, extra); };
  el.querySelector('#gIesSel').onchange = e => { estG.ies = e.target.value; A.renderGerencial(el, extra); };
  el.querySelector('#gImp').onclick = () => window.print();
  el.querySelectorAll('.ia-ficha[data-nome]').forEach(x => x.onclick = () => A.abrirFicha && A.abrirFicha(x.dataset.nome));
  el.querySelectorAll('[data-gies]').forEach(b => b.onclick = () => { estG.ies = estG.ies === b.dataset.gies ? '' : b.dataset.gies; A.renderGerencial(el, extra); });
  // linha do mapa: abre o Planejamento já filtrado no supervisor
  // só quem vê o Planejamento (administrador) tem a linha clicável
  if (podePj()) el.querySelectorAll('tr[data-gsup]').forEach(tr => { tr.classList.add('pj-link'); const ir = () => { Object.assign(estP, { op: tr.dataset.gop, sup: tr.dataset.gsup, cons: '', q: null, foco: '', pilha: ['sup'], ies: estG.ies }); est.mes = mes; if (A.abrirSecao) A.abrirSecao('planejamento'); };
    tr.onclick = ir; tr.onkeydown = e => { if (e.key === 'Enter') ir(); }; });
};

function render() {
  restaurarDaCopia(); limparAntigas();
  if (soGraficos()) { renderPlanej(); return; }
  D = Object.assign(vazio(), ler(KEY, {}) || {});
  const fontes = Object.keys(D.modelos).sort(cmpTxt);
  const peso = f => D.dados.filter(d => d.fonte === f && d.op).length * 10 + D.dados.filter(d => d.fonte === f).length;
  if (!est.fonte || !fontes.includes(est.fonte)) est.fonte = fontes.filter(f => D.modelos[f].consolidado).sort((a, b) => peso(b) - peso(a))[0] || fontes[0] || '';
  const md = D.modelos[est.fonte] || {}, cons = !!md.consolidado;
  // Admissão e Serviços têm critérios diferentes: cada uma tem o seu painel (não há consolidado)
  const opsTodas = [...new Set(D.dados.filter(d => d.fonte === est.fonte).map(opDaLinha))];
  if (!['Admissão', 'Serviços'].includes(est.opF)) est.opF = opsTodas.includes('Admissão') || !opsTodas.length ? 'Admissão' : opsTodas[0];
  const meses = [...new Set(D.dados.filter(d => d.fonte === est.fonte && opDaLinha(d) === est.opF).map(d => d.mes))].sort().reverse();
  if (!est.mes || !meses.includes(est.mes)) est.mes = meses[0] || '';
  // só os indicadores que existem no relatório desta operação (Serviços: reingresso e retenção; Admissão: aceite, matrícula, medicina…)
  const linhasOp = D.dados.filter(d => d.fonte === est.fonte && opDaLinha(d) === est.opF);
  const todas = metricasDe(est.fonte).filter(m => !cons || linhasOp.some(d => { const v = V(d, m); return v !== null && v !== undefined && v !== '' && !(m.tipo === 'quartil' && /^na$/i.test(String(v))); }));
  const blocos = cons ? [...new Set(todas.map(m => m.grupo))].filter(g => g !== 'Geral') : [];
  if (cons && est.bloco && est.bloco !== 'Resumo' && est.bloco !== 'Tudo' && !blocos.includes(est.bloco)) est.bloco = 'Resumo';
  est.grupo = est.bloco || 'Resumo';
  const mets = !cons || est.grupo === 'Tudo' ? todas : est.grupo === 'Resumo' ? resumoDe(todas) : todas.filter(m => m.grupo === est.grupo);
  const cruzar = false; // faltas/monitorias do site ficam na ficha do consultor
  const gTit = g => { const m = todas.find(x => x.grupo === g); return m && m.gOrig ? m.gOrig : g; };
  let linhas = D.dados.filter(d => d.fonte === est.fonte && d.mes === est.mes);
  const opsMes = [...new Set(linhas.map(opDaLinha))].sort(cmpTxt);
  linhas = linhas.filter(d => opDaLinha(d) === est.opF);
  const doMes = linhas;
  const sups = [...new Set(linhas.map(d => d.supervisor).filter(x => x && !/deslig|^sem\b|^-+$/i.test(norm(x))))].sort(cmpTxt);
  if (est.sup) linhas = linhas.filter(d => d.supervisor === est.sup);
  if (est.busca) linhas = linhas.filter(d => norm(d.nome).includes(norm(est.busca)) || String(d.mat).includes(est.busca));
  linhas = linhas.map(d => ({ ...d, x: cruzar ? cruzamento(d, d.mes) : {} }));
  const o = est.ord, val = (d, k) => k === 'nome' || k === 'supervisor' || k === 'mat' ? d[k] : k.startsWith('x.') ? d.x[k.slice(2)] : V(d, todas.find(m => m.rotulo === k) || { rotulo: k });
  linhas.sort((a, b) => { const x = val(a, o.k), y = val(b, o.k); const r = typeof x === 'number' || typeof y === 'number' ? (x ?? -Infinity) - (y ?? -Infinity) : cmpTxt(x || 'zz', y || 'zz'); return o.asc ? r : -r; });
  const ult = (D.importacoes || []).find(i => i.fonte === est.fonte);
  const kp = (t, v, s, cor, ic = 'trophy') => `<div class="kpi" style="--c:${cor}"><div class="kpi-top"><span>${esc(t)}</span><span class="kpi-ic">${G.ic(ic)}</span></div><b>${v}</b><small>${s}</small></div>`;
  const cores = ['#2a78d6', '#1baf7a', '#6250d6', '#eb6834', '#eda100', '#d03b3b'];
  const celMeta = (rot, v) => { const a = atingimento(rot, v); return a === null ? '' : `<small class="des-meta ${a >= 1 ? 'ok' : a >= .8 ? 'quase' : 'longe'}">${fmt(a * 100, 0)}%</small>`; };
  const baseKpi = est.sup ? linhas : doMes;
  let kpis;
  if (cons) {
    const esc_ = [['Chamadas', 'total', 'headset'], ['Aceite', 'total', 'check'], ['Matrícula', 'total', 'award'], ['Ponto', 'abs', 'calendar'], ['C-SAT', 'c-sat final', 'star'], ['Aderência', 'aderencia', 'clock']].map(([g, s, ic]) => [achar(todas, g, s), ic]).filter(([m]) => m);
    kpis = kp('Consultores', baseKpi.length, mesTxt(est.mes) + (est.sup ? ' · ' + esc(est.sup.split(' ')[0]) : ''), '#0f3a6b', 'users') + esc_.map(([m, ic], i) => kp(rotCurto(m), valorTxt(m, agregar(m, baseKpi, todas)), ['pct', 'tempoMedio'].includes(m.tipo) ? 'operação (média ponderada)' : 'total', cores[i], ic)).join('');
  } else {
    kpis = kp('Consultores', linhas.length, mesTxt(est.mes), '#0f3a6b') + mets.slice(0, 5).map((mt, i) => { const v = agregar(mt, linhas, mets); return kp(mt.rotulo, valorTxt(mt, v), (['media', 'tempoMedio', 'pct'].includes(mt.tipo) ? 'média da equipe' : 'total') + (D.metas[mt.rotulo] ? ` · meta ${esc(D.metas[mt.rotulo].valor)}${mt.tipo === 'pct' ? '%' : ''}` : ''), cores[i]); }).join('');
  }
  const qg = cons ? todas.find(m => m.tipo === 'quartil' && m.grupo === 'Geral') || todas.find(m => m.tipo === 'quartil') : null;
  const distQ = qg ? [1, 2, 3, 4].map(n => [n, baseKpi.filter(d => String(V(d, qg) || '').includes(String(n))).length]) : null;
  const rotCol = mt => cons && est.grupo !== 'Resumo' && est.grupo !== 'Tudo' ? (mt.tipo === 'quartil' ? mt.rotulo.replace(mt.grupo + ' · ', '') : mt.sub) : rotCurto(mt);
  const cabecalho = () => {
    const th = (k, t, cls = 'dir', tit = '') => `<th class="${cls}" data-k="${esc(k)}"${tit ? ` title="${esc(tit)}"` : ''}>${esc(t)}</th>`;
    const cruz = cruzar ? `${th('x.faltas', cons ? 'FALTAS' : 'Faltas', 'dir', 'Faltas lançadas no site no mês')}${th('x.atest', cons ? 'ATESTADO (DIAS)' : 'Atestado (dias)')}${th('x.medidas', cons ? 'MEDIDAS' : 'Medidas')}${th('x.mon', cons ? 'MONITORIA' : 'Monitoria', 'dir', 'Monitorias feitas no site')}${th('x.trein', cons ? 'TREINAMENTOS' : 'Treinamentos')}` : '';
    if (!cons) return `<tr>${th('nome', 'Consultor', '')}${th('supervisor', 'Supervisor', '')}${mets.map(mt => th(mt.rotulo, mt.rotulo, 'dir', mt.rotulo)).join('')}${cruz}</tr>`;
    const blocos = []; mets.forEach(mt => { const g = mt.gOrig || mt.grupo; const u = blocos[blocos.length - 1]; if (u && u.g === g) u.n++; else blocos.push({ g, n: 1 }); });
    const sub = mt => mt.sOrig || (mt.tipo === 'quartil' ? 'QUARTIL' : mt.sub.toUpperCase());
    return `<tr class="des-g"><th colspan="2" class="des-fixo des-gfix"></th><th></th>${blocos.map(b => `<th colspan="${b.n}">${esc(b.g === 'Geral' ? 'VIEW GERAL' : b.g)}</th>`).join('')}${cruzar ? '<th colspan="5" class="des-g-site">LANÇADOS NO SITE</th>' : ''}</tr>
      <tr>${th('mat', 'MATRÍCULA', 'des-fixo des-c1')}${th('nome', 'CONSULTOR', 'des-fixo des-c2')}${th('supervisor', 'SUPERVISOR', '')}${mets.map(mt => th(mt.rotulo, sub(mt), (mt.tipo === 'quartil' ? 'des-qcol ' : '') + 'dir', mt.rotulo)).join('')}${cruz}</tr>`;
  };
  const totLinha = cons && linhas.length > 1 ? `<tr class="des-tot"><td class="des-fixo des-c1"></td><td class="des-fixo des-c2"><b>OPERAÇÃO${est.sup ? ' · EQUIPE' : ''}</b></td><td>${linhas.length} consultor(es)</td>${mets.map(mt => `<td class="dir">${mt.tipo === 'quartil' ? '' : valorTxt(mt, agregar(mt, linhas, todas))}</td>`).join('')}${cruzar ? '<td colspan="5"></td>' : ''}</tr>` : '';
  const mesesAsc = [...meses].reverse().slice(-12);
  const baseMes = m => D.dados.filter(d => d.fonte === est.fonte && d.mes === m && (!est.opF || opDaLinha(d) === est.opF) && (!est.sup || d.supervisor === est.sup) && (!est.busca || norm(d.nome).includes(norm(est.busca)) || String(d.mat).includes(est.busca)));
  const dash = cons && linhas.length ? dashboardDes({ todas, linhas, mesesAsc, opsMes, opsTodas, mesAnt: meses[meses.indexOf(est.mes) + 1] || '', base: baseMes }) : null;
  raiz.innerHTML = `
  <div class="cab-pagina"><div><h1>${soGraficos() ? 'Planejamento' : 'Desempenho'}</h1><p class="sub">${soGraficos() ? 'Relatório gerencial em gráficos · ' : ''}Indicadores por consultor (relatório consolidado do Olos, HubSpot e ponto), cruzados com faltas, monitorias e treinamentos</p></div>
    <div class="cab-acoes">
      <button type="button" class="btn btn-sec" id="desMetas" data-perm="importarDesempenho"${est.fonte ? '' : ' hidden'}>${G.ic('target')}Metas</button>
      <button type="button" class="btn btn-pri" id="desImportar" data-perm="importarDesempenho">${G.ic('upload')}Importar relatório</button>
    </div></div>
  ${!fontes.length ? `<div class="vazio"><b>Nenhum relatório importado ainda.</b><p>Em <b>Configuração</b>, clique em <b>Importar relatório</b> e escolha a planilha de indicadores (uma linha por consultor, com MATRÍCULA, ID, CONSULTOR, SUPERVISOR e os blocos de Chamadas, TMA, Pós-chamada, Carga horária, Ponto, C-SAT, Qualidade, Aceite, Matrícula, Pausa, HubSpot, Medicina, Aderência e Reingresso). O site reconhece as colunas sozinho; o mês vem do nome do arquivo.</p></div>` : `
  <div class="des-filtros cartao">
    ${fontes.length > 1 ? `<label class="mini">Relatório <select id="desFonte">${fontes.map(f => `<option${f === est.fonte ? ' selected' : ''}>${esc(f)}</option>`).join('')}</select></label>` : ''}
    <label class="mini">Mês <select id="desMes">${meses.map(m => `<option value="${m}"${m === est.mes ? ' selected' : ''}>${mesTxt(m)}</option>`).join('')}</select></label>
    ${cons ? `<label class="mini">Operação <select id="desOp">${['Admissão', 'Serviços'].map(o => `<option${o === est.opF ? ' selected' : ''}>${o}</option>`).join('')}</select></label>` : ''}
    <label class="mini">Supervisor <select id="desSup"><option value="">Todos</option>${sups.map(s => `<option${s === est.sup ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
    <label class="mini mon-busca-l">Consultor <div class="auto mon-auto" id="desAuto">${G.ic('search', '')}<input id="desBusca" placeholder="Digite o nome, matrícula ou supervisor…" autocomplete="off" spellcheck="false" value="${esc(est.busca)}"><ul class="auto-lista" hidden></ul></div></label>
  </div>
  ${(() => { if (!cons) return ''; const antigos = [...new Set(D.dados.filter(d => d.fonte === est.fonte && !d.op && opDaLinha(d) === est.opF).map(d => d.mes))].sort(); return antigos.length ? `<div class="aviso-fluxo db-aviso">${G.ic('alert', '')}<span><b>${antigos.length} mês(es) de ${esc(est.opF)} ainda com a importação antiga</b> (${antigos.map(mesTxt).join(', ')}): colunas e quartis podem aparecer errados. Em <b>Configuração</b>, clique em <b>Importar relatório</b>, escolha <b>${esc(est.opF)}</b> e envie esses arquivos de novo (pode selecionar todos de uma vez).</span></div>` : ''; })()}
  ${(() => { try { const pd = JSON.parse(localStorage.getItem('inovacao_pendentes_v2') || '{}'); return pd.valores && pd.valores.desempenho && window.NUVEM && NUVEM.ativo && NUVEM.ativo() ? `<p class="aviso-fluxo">${G.ic('alert', '')} Os relatórios importados ainda <b>não foram salvos no servidor</b> (estão só neste navegador). Aguarde o aviso <b>Sincronizado</b> no topo antes de fechar ou sair. Se não sincronizar, confira se o Worker publicado é o v13.</p>` : ''; } catch (e) { return ''; } })()}
  ${dash ? '' : `<div class="kpis pn-kpis">${kpis}</div>`}
  ${!dash && cons && est.opF ? `<div class="db-ops">${[['Admissão', 'Admissão'], ['Serviços', 'Serviços']].map(([k, t]) => `<button type="button" data-opf="${k}" class="${k === est.opF ? 'on' : ''}">${t}</button>`).join('')}</div><div class="vazio"><b>${est.mes ? `Sem relatório de ${esc(est.opF)} em ${mesTxt(est.mes)}` : `Nenhum relatório de ${esc(est.opF)} importado`}</b><p>Importe o relatório de ${esc(est.opF)} em <b>Importar relatório</b> e escolha a operação <b>${esc(est.opF)}</b>. Cada operação tem o seu painel; importar uma não apaga a outra.</p></div>` : ''}
  ${dash ? dash.html : ''}${(!dash && !(cons && !linhas.length)) || (dash && dash.tabela) ? `  <article class="cartao" id="desDetalhe">
    <header class="cab-card cab-tabela"><span class="icb">${G.ic('clipboard')}</span><div><h2>${cons ? 'Detalhe por consultor' : esc(est.fonte)} · ${mesTxt(est.mes)}</h2><p>${cons ? 'Escolha o bloco · clique no título da coluna para ordenar · clique no nome para abrir a ficha' : 'Clique no título da coluna para ordenar. A porcentagem pequena é o atingimento da meta.'}</p></div>
      <div class="cab-acoes">${cons ? `<select id="desBloco" class="db-sel"><option value="Resumo"${est.grupo === 'Resumo' ? ' selected' : ''}>Resumo (principais)</option>${blocos.map(g => `<option value="${esc(g)}"${g === est.grupo ? ' selected' : ''}>${esc(gTit(g).toUpperCase())}</option>`).join('')}<option value="Tudo"${est.grupo === 'Tudo' ? ' selected' : ''}>Todas as colunas</option></select>` : ''}<button type="button" class="btn btn-sec" id="desExp" data-perm="exportar">${G.ic('download')}Exportar</button></div></header>
    <div class="tabela-wrap des-wrap"><table class="tabela des-tab${cons ? ' des-base' : ''}" id="desTab"><thead>${cabecalho()}</thead><tbody>
      ${totLinha}
      ${linhas.map(d => `<tr>${cons ? `<td class="des-fixo des-c1">${esc(d.mat || '')}</td>` : ''}<td${cons ? ' class="des-fixo des-c2"' : ''}><b class="lk" data-nome="${esc(d.nome)}">${esc(d.nome)}</b>${d.foraBD ? ' <small class="tag neutro" title="Não está no BD atual">fora do BD</small>' : ''}</td><td>${esc(d.supervisor)}</td>${mets.map(mt => { const v = V(d, mt); return `<td class="dir">${celula(mt, v)} ${celMeta(mt.rotulo, v)}</td>`; }).join('')}
        ${cruzar ? `<td class="dir">${d.x.faltas || '<span class="zero">0</span>'}</td><td class="dir">${d.x.atest || '<span class="zero">0</span>'}</td><td class="dir">${d.x.medidas ? `<span class="tag alerta">${d.x.medidas}</span>` : '<span class="zero">0</span>'}</td><td class="dir">${d.x.mon === null ? '—' : `<span class="tag ${d.x.mon >= 85 ? 'bom' : d.x.mon >= 70 ? 'alerta' : 'ruim'}">${fmt(d.x.mon, 1)}%</span>`}</td><td class="dir">${d.x.trein || '<span class="zero">0</span>'}</td>` : ''}</tr>`).join('') || `<tr><td colspan="${mets.length + 8}" class="dica">Nenhum consultor neste filtro.</td></tr>`}
    </tbody></table></div>
  </article>` : ''}`}`;
  G.icones(raiz);
  if (dash) dash.depois();
  const b = id => document.getElementById(id);
  if (b('desImportar')) b('desImportar').onclick = abrirImportacao;
  if (b('desMetas')) b('desMetas').onclick = abrirMetas;
  if (!fontes.length) return;
  if (b('desFonte')) b('desFonte').onchange = e => { est.fonte = e.target.value; est.mes = ''; est.grupo = 'Dashboard'; render(); };
  b('desMes').onchange = e => { est.mes = e.target.value; render(); };
  b('desSup').onchange = e => { est.sup = e.target.value; if (est.sup && est.busca && !D.dados.some(d => d.fonte === est.fonte && d.mes === est.mes && d.supervisor === est.sup && norm(d.nome) === norm(est.busca))) est.busca = ''; render(); };
  if (b('desLog')) b('desLog').onclick = async () => { let t = ''; try { t = JSON.stringify({ diag: NUVEM.diagDesempenho && NUVEM.diagDesempenho(), worker: NUVEM.versaoServidor ? await NUVEM.versaoServidor() : '', pendente: (JSON.parse(localStorage.getItem('inovacao_pendentes_v2') || '{}').valores || {}).desempenho || null, status: NUVEM.status && NUVEM.status(), log: JSON.parse(localStorage.getItem(KEY_LOG) || '[]') }, null, 1); await navigator.clipboard.writeText(t); toast('Diagnóstico copiado: cole aqui na conversa'); } catch (e) { const w = window.open('', '_blank'); if (w) w.document.body.innerText = t; } };
  if (b('desDiag') && NUVEM.versaoServidor) NUVEM.versaoServidor().then(v => { const el = document.getElementById('desDiag'); if (el && v !== null) el.insertAdjacentHTML('beforeend', ` · Worker <b>${esc(v || '?')}</b>${v && v < '2026-11-28-v13' ? ' <span class="tag ruim">publique o v13</span>' : ''}`); });
  if (b('desOp')) b('desOp').onchange = e => { est.opF = e.target.value; est.sup = ''; render(); };
  raiz.querySelectorAll('[data-opf]').forEach(x => x.onclick = () => { est.opF = x.dataset.opf; est.sup = ''; render(); });
  // busca no modelo do BD; com supervisor escolhido, só a equipe dele (consultores do relatório deste mês e operação)
  (function () {
    const inp = b('desBusca'), ul = b('desAuto').querySelector('ul'); let itens = [], ativo = -1;
    const vis = new Set(), lista = D.dados.filter(d => d.fonte === est.fonte && d.mes === est.mes && opDaLinha(d) === est.opF && (!est.sup || d.supervisor === est.sup)).filter(d => !vis.has(d.mat || norm(d.nome)) && vis.add(d.mat || norm(d.nome))).sort((a, c) => cmpTxt(a.nome, c.nome));
    const aplicar = v => { est.busca = v; render(); };
    const marcar = () => ul.querySelectorAll('li[data-i]').forEach((li, i) => li.classList.toggle('ativo', i === ativo));
    function abrir() {
      const q = norm(inp.value);
      itens = lista.filter(d => !q || norm([d.nome, d.mat, d.supervisor].join(' ')).includes(q)).sort((a, c) => (norm(a.nome).startsWith(q) ? 0 : 1) - (norm(c.nome).startsWith(q) ? 0 : 1) || cmpTxt(a.nome, c.nome));
      const topo = `<li class="sem">${q ? itens.length + ' de ' : ''}${lista.length} consultor${lista.length === 1 ? '' : 'es'} no relatório de ${mesTxt(est.mes)}${est.sup ? ' · equipe ' + esc(tituloN(est.sup).split(' ')[0]) : ''}</li>`;
      ul.innerHTML = itens.length ? topo + itens.map((d, i) => `<li data-i="${i}"><span><b>${esc(String(d.nome).toUpperCase())}</b><br><small>${esc([d.mat && 'Mat. ' + d.mat, tituloN(d.supervisor), d.status || ''].filter(Boolean).join(' · '))}</small></span></li>`).join('') : `<li class="sem">Nenhum consultor${est.sup ? ' desta equipe' : ''} no relatório de ${mesTxt(est.mes)}</li>`;
      ativo = itens.length && q ? 0 : -1; marcar(); ul.hidden = false;
    }
    const escolher = i => { const d = itens[i]; if (!d) return; ul.hidden = true; inp.value = tituloN(d.nome); aplicar(d.nome); };
    inp.addEventListener('input', () => { abrir(); if (!inp.value.trim() && est.busca) aplicar(''); });
    inp.addEventListener('focus', abrir);
    inp.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); ativo = Math.min(ativo + 1, itens.length - 1); marcar(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); ativo = Math.max(ativo - 1, 0); marcar(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (itens.length && ativo >= 0) escolher(ativo); else { ul.hidden = true; aplicar(inp.value.trim()); } }
      else if (e.key === 'Escape') ul.hidden = true;
    });
    ul.addEventListener('mousedown', e => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); escolher(+li.dataset.i); } });
    inp.addEventListener('blur', () => setTimeout(() => ul.hidden = true, 150));
  })();
  const tabD = document.getElementById('desTab');
  if (b('desBloco')) b('desBloco').onchange = e => { est.bloco = e.target.value; render(); document.getElementById('desDetalhe').scrollIntoView({ block: 'start' }); };
  if (tabD) $('thead', tabD).addEventListener('click', e => { const th = e.target.closest('th[data-k]'); if (!th) return; est.ord = { k: th.dataset.k, asc: est.ord.k === th.dataset.k ? !est.ord.asc : ['nome', 'supervisor', 'mat'].includes(th.dataset.k) || todas.some(m => m.rotulo === th.dataset.k && m.tipo === 'quartil') }; render(); });
  if (tabD) $('tbody', tabD).addEventListener('click', e => { const n = e.target.closest('[data-nome]'); if (n && A.abrirFicha) A.abrirFicha(n.dataset.nome); });
  if (b('desExp')) b('desExp').onclick = () => {
    const ms = cons ? todas : mets;
    const cab = ['Consultor', 'Matrícula', 'Supervisor', 'Mês', ...ms.map(m => m.rotulo)];
    const lin = linhas.map(d => [d.nome, d.mat, d.supervisor, mesTxt(d.mes), ...ms.map(mt => { const v = V(d, mt); return mt.tipo === 'quartil' || mt.tipo === 'texto' ? (v || '') : valorTxt(mt, v).replace('—', ''); })]);
    A.baixar(`desempenho-${norm(est.fonte).replace(/\s+/g, '-')}-${est.mes}.csv`, '﻿' + [cab, ...lin].map(x => x.map(A.csvCel).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
  };
}

/* ---------------- assistente de importação ---------------- */
let dlg = null, arq = null;
function abrirImportacao() {
  if (!dlg) { document.body.insertAdjacentHTML('beforeend', `<dialog class="dlg dlg-grande" id="dlgDes"><form method="dialog" class="dlg-in" id="desForm" novalidate></form></dialog>`); dlg = document.getElementById('dlgDes'); }
  arq = null; passo1(); dlg.showModal();
}
function passo1() {
  const f = document.getElementById('desForm');
  const op0 = ['Admissão', 'Serviços'].includes(est.opF) ? est.opF : 'Admissão';
  f.innerHTML = `<header class="cab-card"><span class="icb">${G.ic('upload')}</span><div><h2>Importar relatório de desempenho</h2><p>Escolha a operação e um ou mais arquivos (um por mês). Cada operação é importada separada: uma nunca apaga a outra.</p></div></header>
    <div class="ds-op-esc">${['Admissão', 'Serviços'].map(o => `<label class="${o === op0 ? 'on' : ''}"><input type="radio" name="dsOpImp" value="${o}"${o === op0 ? ' checked' : ''}><b>${o}</b><small>${o === 'Admissão' ? 'Captação · usa a aba ADM do arquivo' : 'Permanência · usa a aba SERV do arquivo'}</small></label>`).join('')}</div>
    <div class="grade g3">
      <label class="campo c3"><span>Arquivos <i class="obr">*</i></span><input type="file" id="dsArq" accept=".xlsx,.xlsm,.csv,.txt" multiple><small class="dica">Pode escolher vários de uma vez (segure Ctrl). O mês vem do nome de cada arquivo (ex.: Fonte_Novembro).</small></label>
      <label class="campo c2"><span>Nome do relatório</span><input id="dsFonte" placeholder="Em branco para o relatório de indicadores"><small class="dica">Só para outros relatórios (não o de indicadores).</small></label>
      <label class="campo"><span>Mês (se o nome não tiver)</span><input type="month" id="dsMes" value=""></label>
    </div>
    <div class="dlg-rod"><small class="msg" id="dsMsg"></small><span><button class="btn btn-sec" value="cancelar" formnovalidate>Cancelar</button> <button type="button" class="btn btn-pri" id="dsLer">${G.ic('arrow-right')}Continuar</button></span></div>`;
  f.querySelectorAll('input[name="dsOpImp"]').forEach(r => r.onchange = () => f.querySelectorAll('.ds-op-esc label').forEach(l => l.classList.toggle('on', l.querySelector('input').checked)));
  document.getElementById('dsLer').onclick = async () => {
    const fonte = document.getElementById('dsFonte').value.trim(), files = [...document.getElementById('dsArq').files], msg = document.getElementById('dsMsg');
    const op = (f.querySelector('input[name="dsOpImp"]:checked') || {}).value || 'Admissão';
    if (!files.length) { msg.textContent = 'Escolha o(s) arquivo(s).'; msg.className = 'msg erro'; return; }
    const partes = [], avisos = []; let unico = null;
    try {
      for (let k = 0; k < files.length; k++) {
        const file = files[k]; msg.textContent = `Lendo ${k + 1} de ${files.length}: ${file.name}…`; msg.className = 'msg';
        const abas = (await lerArquivo(file, XLSXLeitor.barra(msg))).filter(a => a.linhas && a.linhas.length > 1), mesNome = mesDoArquivo(file.name);
        const a0 = { fonte, mes: mesNome || document.getElementById('dsMes').value || '', mesDoNome: !!mesNome, nome: file.name, abas };
        const dets = acharConsolidados(abas);
        if (!dets.length) { if (files.length === 1) unico = a0; else avisos.push(`${file.name}: não é o relatório de indicadores (ignorado).`); continue; }
        // a aba da operação escolhida (ADM / SERV); sem nome de operação, a(s) aba(s) sem identificação
        let usar = dets.filter(d => opDaAba(abas[d.ia].nome) === op);
        if (!usar.length) usar = dets.filter(d => !opDaAba(abas[d.ia].nome));
        if (!usar.length) { avisos.push(`${file.name}: não tem aba de ${op} (só ${[...new Set(dets.map(d => opDaAba(abas[d.ia].nome)))].join(', ')}). Ignorado.`); continue; }
        usar.forEach(d => { const aba = abas[d.ia]; partes.push({ arq: a0, aba, det: d, info: { ...lerConsolidado(aba, d.iCab) }, mes: a0.mes }); });
      }
    } catch (e) { msg.textContent = 'Não consegui ler: ' + e.message; msg.className = 'msg erro'; return; }
    if (partes.length) return passoConsolidado(partes, op, avisos);
    if (unico) { arq = { ...unico, mes: unico.mes || hoje().slice(0, 7) }; if (!fonte) { msg.textContent = 'Este arquivo não é o relatório de indicadores (uma linha por consultor). Dê um nome ao relatório para configurar as colunas.'; msg.className = 'msg erro'; return; } return passo2(0); }
    msg.innerHTML = avisos.map(esc).join('<br>') || 'Nenhum arquivo reconhecido.'; msg.className = 'msg erro';
  };
}
const PALPITE_CONS = ['proprietario do negocio', 'proprietario', 'consultor', 'agente', 'atendente', 'operador', 'usuario', 'login', 'responsavel', 'owner', 'nome'];
const PALPITE_DATA = ['data', 'date', 'criado', 'criacao', 'dia'];
function passo2(iAba) {
  const f = document.getElementById('desForm'), aba = arq.abas[iAba];
  const iCab = cabecalhoDe(aba.linhas), cab = (aba.linhas[iCab] || []).map(c => String(c ?? '').trim()).filter(Boolean);
  const md = D.modelos[arq.fonte] && D.modelos[arq.fonte].colConsultor && cab.includes(D.modelos[arq.fonte].colConsultor) ? D.modelos[arq.fonte] : null;
  const palpite = lista => cab.find(c => lista.some(p => norm(c) === p)) || cab.find(c => lista.some(p => norm(c).includes(p))) || '';
  const opc = (sel, vazioTxt) => `${vazioTxt ? `<option value="">${vazioTxt}</option>` : ''}${cab.map(c => `<option${c === sel ? ' selected' : ''}>${esc(c)}</option>`).join('')}`;
  const amostra = aba.linhas.slice(iCab + 1, iCab + 4);
  f.innerHTML = `<header class="cab-card"><span class="icb">${G.ic('layers')}</span><div><h2>${esc(arq.fonte)} · ${esc(arq.nome)}</h2><p>${md ? 'Modelo salvo encontrado: confira e continue.' : 'Diga ao site como ler este relatório.'}</p></div></header>
    ${arq.abas.length > 1 ? `<label class="campo"><span>Aba</span><select id="dsAba">${arq.abas.map((a, i) => `<option value="${i}"${i === iAba ? ' selected' : ''}>${esc(a.nome)} (${a.linhas.length} linhas)</option>`).join('')}</select></label>` : ''}
    <div class="grade g3">
      <label class="campo"><span>Coluna que identifica o consultor <i class="obr">*</i></span><select id="dsCons">${opc(md ? md.colConsultor : palpite(PALPITE_CONS))}</select><small class="dica">Nome, login, e-mail, matrícula ou ID Olos.</small></label>
      <label class="campo"><span>Coluna de data (opcional)</span><select id="dsData">${opc(md ? md.colData : palpite(PALPITE_DATA), 'Sem data: usar o mês escolhido')}</select></label>
      <div class="campo"><span>Exemplo das primeiras linhas</span><div class="ds-amostra">${amostra.map(l => `<div>${esc((l || []).slice(0, 4).filter(x => x !== null && x !== undefined).map(x => String(x).slice(0, 18)).join(' · '))}</div>`).join('')}</div></div>
    </div>
    <div class="sub-bloco"><div class="sub-cab"><b class="com-ic">${G.ic('chart')}O que mostrar por consultor</b><button type="button" class="btn btn-link" id="dsAddMet">${G.ic('plus')}adicionar indicador</button></div><div class="linhas" id="dsMets"></div></div>
    <div class="dlg-rod"><small class="msg" id="dsMsg"></small><span><button type="button" class="btn btn-sec" id="dsVoltar">Voltar</button> <button type="button" class="btn btn-pri" id="dsProc">${G.ic('check')}Processar</button></span></div>`;
  G.icones(f);
  const lista = document.getElementById('dsMets');
  const distintos = col => { const i = (aba.linhas[iCab] || []).map(c => String(c ?? '').trim()).indexOf(col); const m = new Map(); aba.linhas.slice(iCab + 1).forEach(l => { const v = l && l[i]; if (v !== null && v !== undefined && String(v).trim() !== '') m.set(String(v).trim(), (m.get(String(v).trim()) || 0) + 1); }); return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 60); };
  const linhaMet = (mt = {}) => {
    lista.insertAdjacentHTML('beforeend', `<div class="linha ds-met"><input class="m-rot" placeholder="Nome do indicador (ex.: Ligações)" value="${esc(mt.rotulo || '')}"><select class="m-tipo">${TIPOS.map(([v, t]) => `<option value="${v}"${v === (mt.tipo || 'contar') ? ' selected' : ''}>${t}</option>`).join('')}</select><select class="m-col"><option value="">—</option>${cab.map(c => `<option${c === mt.coluna ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select><select class="m-vals" multiple size="3" title="Segure Ctrl para marcar mais de um"></select><button type="button" class="btn-icone" title="Remover">${G.ic('trash', '')}</button></div>`);
    const el = lista.lastElementChild; ajustar(el, mt.valores || []);
  };
  const ajustar = (el, marcados) => {
    const tipo = $('.m-tipo', el).value, col = $('.m-col', el), vals = $('.m-vals', el);
    col.disabled = tipo === 'contar'; vals.hidden = !['contarSe', 'pct'].includes(tipo);
    if (!vals.hidden) { const atuais = marcados || [...vals.selectedOptions].map(o => o.value); vals.innerHTML = col.value ? distintos(col.value).map(([v, n]) => `<option value="${esc(v)}"${atuais.includes(v) ? ' selected' : ''}>${esc(v)} (${n})</option>`).join('') : ''; }
  };
  lista.addEventListener('change', e => { const el = e.target.closest('.ds-met'); if (el && (e.target.classList.contains('m-tipo') || e.target.classList.contains('m-col'))) ajustar(el); });
  lista.addEventListener('click', e => { if (e.target.closest('.btn-icone')) e.target.closest('.ds-met').remove(); });
  (md ? md.metricas : [{ rotulo: 'Registros', tipo: 'contar' }]).forEach(linhaMet);
  document.getElementById('dsAddMet').onclick = () => linhaMet({ tipo: 'somar' });
  if (document.getElementById('dsAba')) document.getElementById('dsAba').onchange = e => passo2(+e.target.value);
  document.getElementById('dsVoltar').onclick = passo1;
  document.getElementById('dsProc').onclick = () => {
    const msg = document.getElementById('dsMsg');
    const metricas = $$('.ds-met', lista).map(el => ({ rotulo: $('.m-rot', el).value.trim(), tipo: $('.m-tipo', el).value, coluna: $('.m-col', el).value, valores: [...$('.m-vals', el).selectedOptions].map(o => o.value) })).filter(m => m.rotulo);
    const ruim = metricas.find(m => m.tipo !== 'contar' && !m.coluna) || metricas.find(m => ['contarSe', 'pct'].includes(m.tipo) && !m.valores.length);
    if (!metricas.length || ruim) { msg.textContent = ruim ? `Complete o indicador "${ruim.rotulo}" (coluna${['contarSe', 'pct'].includes(ruim.tipo) ? ' e valores' : ''}).` : 'Adicione ao menos um indicador.'; msg.className = 'msg erro'; return; }
    const modelo = { fonte: arq.fonte, colConsultor: document.getElementById('dsCons').value, colData: document.getElementById('dsData').value, metricas };
    const r = processar(aba.linhas, iCab, modelo, arq.mes);
    passo3(modelo, r, () => processar(aba.linhas, iCab, modelo, arq.mes));
  };
}
function passo3(modelo, r, reprocessar) {
  const f = document.getElementById('desForm');
  const meses = [...new Set(r.dados.map(d => d.mes))].sort();
  const casados = new Set(r.dados.map(d => d.mat || d.nome)).size;
  f.innerHTML = `<header class="cab-card"><span class="icb">${G.ic('check')}</span><div><h2>Conferir antes de salvar</h2><p>${esc(modelo.fonte)} · ${meses.map(mesTxt).join(', ') || '—'}</p></div></header>
    <div class="an-chips"><span><small>Linhas lidas</small><b>${r.total}</b></span><span><small>Consultores identificados</small><b>${casados}</b></span><span><small>Não identificados</small><b>${r.naoAchados.length}</b></span></div>
    ${r.naoAchados.length ? `<details class="do-trein"><summary>${G.ic('alert', '')}Quem não foi encontrado no BD (${r.naoAchados.length})</summary><p class="dica">Ficam de fora. Normalmente são pessoas que não estão no BD ou com nome diferente. Escolher outra coluna (login ou e-mail) costuma resolver.</p><ul class="aps-lidos">${r.naoAchados.slice(0, 80).map(([n, q]) => `<li>${esc(n)} <small>${q} linha(s)</small></li>`).join('')}</ul></details>` : ''}
    <p class="dica">Os dados de <b>${esc(modelo.fonte)}</b> dos meses acima serão substituídos por estes. O modelo de colunas fica salvo para a próxima vez.</p>
    <div class="dlg-rod"><small class="msg" id="dsMsg"></small><span><button type="button" class="btn btn-sec" id="dsVoltar2">Voltar</button> <button type="button" class="btn btn-pri" id="dsSalvar"${casados ? '' : ' disabled'}>${G.ic('check')}Salvar</button></span></div>`;
  G.icones(f);
  if (r.naoAchados.length && window.PESSOAS) { const box = document.createElement('div'); box.className = 'ps-box'; box.innerHTML = `<p class="aviso-fluxo"><b>Se quiser, escolha a pessoa do BD de cada nome não encontrado</b> — a ligação fica guardada para as próximas importações. Não é obrigatório para salvar.</p><div></div>`; f.querySelector('.dlg-rod').before(box); f._uiP = PESSOAS.resolverUI(box.lastElementChild, r.naoAchados.map(([t, n]) => ({ texto: t, n })), falta => { const m_ = document.getElementById('dsMsg'); m_.textContent = falta ? `${falta} sem pessoa escolhida: ficam de fora deste relatório até serem ligados.` : ''; m_.className = 'msg'; }); }
  document.getElementById('dsVoltar2').onclick = () => passo2(0);
  document.getElementById('dsSalvar').onclick = async () => {
    if (f._uiP) { f._uiP.gravar(); f._uiP = null; if (reprocessar) r = reprocessar(); }
    if (A.registrarImport) await A.registrarImport('desempenho', arq.nome, [], meses, r.total, `${modelo.fonte} · ${meses.map(mesTxt).join(', ')}`);
    D = Object.assign(vazio(), ler(KEY, {}) || {});
    D.modelos[modelo.fonte] = modelo;
    marcarGrupos(D.dados.filter(d => d.fonte === modelo.fonte && meses.includes(d.mes)), r.dados.map(d => ({ fonte: modelo.fonte, ...d })));
    D.dados = D.dados.filter(d => !(d.fonte === modelo.fonte && meses.includes(d.mes))).concat(r.dados);
    D.importacoes = [{ fonte: modelo.fonte, arquivo: arq.nome, em: new Date().toISOString(), meses, linhas: r.total, casados, naoAchados: r.naoAchados.length }, ...(D.importacoes || [])].slice(0, 60);
    salvar(); dlg.close(); est.fonte = modelo.fonte; est.mes = meses[meses.length - 1]; render();
    toast(`${modelo.fonte}: ${casados} consultor(es) em ${meses.map(mesTxt).join(', ')}`);
    if (window.NUVEM && NUVEM.ativo && NUVEM.ativo()) NUVEM.publicarAgora();
  };
}

/* ---------------- metas ---------------- */
function abrirMetas() {
  if (!dlg) { document.body.insertAdjacentHTML('beforeend', `<dialog class="dlg dlg-grande" id="dlgDes"><form method="dialog" class="dlg-in" id="desForm" novalidate></form></dialog>`); dlg = document.getElementById('dlgDes'); }
  const f = document.getElementById('desForm'), mets = metricasDe(est.fonte).filter(m => m.tipo !== 'quartil' && m.tipo !== 'texto');
  f.innerHTML = `<header class="cab-card"><span class="icb">${G.ic('target')}</span><div><h2>Metas · ${esc(est.fonte)}</h2><p>Meta mensal por consultor. Deixe em branco para não usar meta. Aparece como % de atingimento ao lado do valor.</p></div></header>
    <div class="linhas">${mets.map(mt => { const m = D.metas[mt.rotulo] || {}; return `<div class="linha ds-meta" data-rot="${esc(mt.rotulo)}"><b>${esc(rotCurto(mt))}</b><input class="mt-v" placeholder="${ehTempo(mt.tipo) ? 'hh:mm:ss' : mt.tipo === 'pct' ? '% (ex.: 30)' : 'valor'}" value="${esc(m.valor ?? '')}"><select class="mt-s"><option value="maior"${m.sentido !== 'menor' ? ' selected' : ''}>quanto maior, melhor</option><option value="menor"${m.sentido === 'menor' ? ' selected' : ''}>quanto menor, melhor</option></select></div>`; }).join('')}</div>
    <div class="dlg-rod"><small class="msg"></small><span><button class="btn btn-sec" value="cancelar" formnovalidate>Cancelar</button> <button type="button" class="btn btn-pri" id="mtSalvar">${G.ic('check')}Salvar metas</button></span></div>`;
  G.icones(f); dlg.showModal();
  document.getElementById('mtSalvar').onclick = () => {
    $$('.ds-meta', f).forEach(el => {
      const rot = el.dataset.rot, v = $('.mt-v', el).value.trim(), mt = mets.find(x => x.rotulo === rot);
      if (!v) delete D.metas[rot]; else D.metas[rot] = { valor: mt && mt.tipo === 'pct' ? num(v) / 100 : ehTempo(mt && mt.tipo) ? v : num(v), sentido: $('.mt-s', el).value, tipoTempo: ehTempo(mt && mt.tipo) };
    });
    salvar(); dlg.close(); render(); toast('Metas salvas');
  };
}

/* bloco da ficha do consultor (Buscar) */
A.blocoDesempenho = p => {
  const DD = ler(KEY, {}) || {}, d = DD.dados || [], mods = DD.modelos || {};
  const meus = d.filter(x => (p.matricula && x.mat && String(x.mat) === String(p.matricula)) || norm(x.nome) === norm(p.nome)).sort((a, b) => b.mes.localeCompare(a.mes));
  if (!meus.length) return '';
  const porFonte = {}; meus.forEach(x => (porFonte[x.fonte] = porFonte[x.fonte] || []).push(x));
  const rot = m => rotCurto(m); // "ABS" em vez de "Ponto · ABS", "C-SAT final" em vez de "C-SAT · C-SAT final"
  return `<article class="cartao"><header class="cab-card"><span class="icb">${G.ic('trophy')}</span><div><h2>Desempenho</h2><p>Mês mais recente em destaque · comparado com o mês anterior</p></div></header>
    ${Object.entries(porFonte).map(([f, xs]) => { const md = mods[f] || {}, todasF = comIndice(md), mets = md.consolidado ? resumoDe(todasF) : todasF;
      const x0 = xs[0], x1 = xs[1] && xs[1].mes < x0.mes ? xs[1] : null;
      const tiles = mets.filter(m => { const v = V(x0, m); return v !== null && v !== undefined && v !== ''; }).map(m => { const v = V(x0, m), va = x1 ? V(x1, m) : null;
        return `<div class="rx2-tile${m.tipo === 'quartil' ? ' des-fq' : ''}"><span title="${esc(rot(m))}">${esc(rot(m))}</span><b>${celula(m, v)}</b>${x1 ? `<small>${mesTxt(x1.mes)}: ${va === null || va === undefined || va === '' ? '—' : celula(m, va)}</small>` : ''}</div>`; }).join('');
      return `<h3 class="sub-titulo">${esc(f)} · ${mesTxt(x0.mes)}</h3>${tiles ? `<div class="rx2-tiles des-ficha">${tiles}</div>` : ''}
      ${xs.length > 1 ? `<details class="des-hist"><summary>Ver histórico (${Math.min(6, xs.length)} meses)</summary>` : ''}<div class="tabela-wrap"><table class="tabela des-tab"><thead><tr><th>Mês</th>${mets.map(m => `<th class="dir">${esc(rot(m))}</th>`).join('')}</tr></thead><tbody>${xs.slice(0, 6).map(x => `<tr><td>${mesTxt(x.mes)}</td>${mets.map(m => `<td class="dir">${celula(m, V(x, m))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${xs.length > 1 ? '</details>' : ''}`; }).join('')}</article>`;
};
/* resumo para a Minha área: último mês importado */
A.pulsoDesempenho = () => {
  const DD = ler(KEY, {}) || {};
  const f = Object.keys(DD.modelos || {}).find(k => DD.modelos[k].consolidado); if (!f) return null;
  const md = DD.modelos[f], ms = comIndice(md);
  // Admissão e Serviços têm critérios diferentes: um pulso para cada operação, cada um no seu último mês
  const ops = ['Admissão', 'Serviços'].map(op => {
    const meses = [...new Set((DD.dados || []).filter(d => d.fonte === f && opDaLinha(d) === op).map(d => d.mes))].sort(); const mes = meses[meses.length - 1]; if (!mes) return null;
    const ls = DD.dados.filter(d => d.fonte === f && d.mes === mes && opDaLinha(d) === op), ant = DD.dados.filter(d => d.fonte === f && d.mes === meses[meses.length - 2] && opDaLinha(d) === op);
    const item = (r, mt) => { if (!mt) return null; const v = agregar(mt, ls, ms); return v === null ? null : { r, txt: valorTxt(mt, v), delta: typeof DB !== 'undefined' ? DB.delta(v, agregar(mt, ant, ms), mt.sentido ?? 1, mt.tipo === 'pct' ? 'pct' : 'n') : '' }; };
    const comuns = [['Aderência', 'aderencia', 'Aderência'], ['Ponto', 'abs', 'ABS'], ['C-SAT', 'c-sat final', 'C-SAT'], ['Qualidade', 'nota monitor', 'Nota monitor']];
    let itens;
    if (op === 'Serviços') {
      const rv = achar(ms, 'Retenção', 'revertidos'), cc = achar(ms, 'Retenção', 'cancelados');
      const taxa = xs => { const a = rv ? agregar(rv, xs, ms) : null, b = cc ? agregar(cc, xs, ms) : null; return a !== null && b !== null && a + b > 0 ? a / (a + b) : null; };
      const tx = taxa(ls), txA = taxa(ant);
      itens = [item('Aceites reingresso', achar(ms, 'Aceite reingresso', 'aceites reingresso - total')), item('Matrículas reingresso', achar(ms, 'Matrícula reingresso', 'matricula reingresso - total')), item('Revertidos', rv),
        tx === null ? null : { r: 'Taxa de reversão', txt: fmt(tx * 100, 1) + '%', delta: typeof DB !== 'undefined' ? DB.delta(tx, txA, 1, 'pct') : '' }]
        .concat(comuns.map(([g, s_, r]) => item(r, achar(ms, g, s_)))).filter(Boolean);
    } else itens = [['Aceite', 'total', 'Aceites'], ['Matrícula', 'total', 'Matrículas']].concat(comuns).map(([g, s_, r]) => item(r, achar(ms, g, s_))).filter(Boolean);
    const qg = ms.find(m => m.tipo === 'quartil' && m.grupo === 'Geral');
    const q = [1, 2, 3, 4].map(n => qg ? ls.filter(d => String(V(d, qg) || '').includes(String(n))).length : 0);
    const qCols = ms.filter(m => m.tipo === 'quartil' && m.grupo !== 'Geral');
    // detalhe: em quais indicadores está no Q4, quantos são e o quartil geral; supervisor com o turno que está cobrindo
    const supTxt = n => { const m = /^(.*?)\s+-\s+(.+)$/.exec(String(n || '')); return m ? `${tituloN(m[1])} (cobrindo ${m[2].toLowerCase()})` : tituloN(n || 'Sem supervisor'); };
    const alerta = ls.map(d => ({ d, q4: qCols.filter(m => String(V(d, m) || '').includes('4')).map(m => (m.ref || m.grupo || '').replace(/^Ponto$/, 'ABS')) }))
      .filter(x => x.q4.length >= 2).sort((a, b) => b.q4.length - a.q4.length || cmpTxt(a.d.supervisor, b.d.supervisor) || cmpTxt(a.d.nome, b.d.nome))
      .map(({ d, q4 }) => ({ nome: d.nome, sup: d.supervisor, q4, geral: qg ? String(V(d, qg) || '').replace(/\D/g, '') : '', info: `${supTxt(d.supervisor)} · Q4 em ${q4.length}: ${[...new Set(q4)].join(', ')}${qg && V(d, qg) ? ` · geral Q${String(V(d, qg)).replace(/\D/g, '')}` : ''}` }));
    return { op, mes, n: ls.length, itens, q, alerta };
  }).filter(Boolean);
  if (!ops.length) return null;
  return { ...ops[0], ops };
};
/* para o relatório mensal e o painel */
A.indicadorMes = (mes, grupo, sub) => {
  const DD = ler(KEY, {}) || {};
  for (const [f, md] of Object.entries(DD.modelos || {})) {
    if (!md.consolidado) continue;
    comIndice(md); const mt = achar(md.metricas, grupo, sub); if (!mt) continue;
    const ls = (DD.dados || []).filter(d => d.fonte === f && d.mes === mes); if (!ls.length) continue;
    const v = agregar(mt, ls, md.metricas); if (v !== null) return { v, mt, n: ls.length, fonte: f, txt: valorTxt(mt, v) };
  }
  return null;
};
A.relatorioDesempenho = mes => {
  const DD = ler(KEY, {}) || {}; let html = '';
  const rot = m => /reingresso/i.test(m.grupo) ? m.grupo : m.grupo === 'Retenção' ? m.sub : rotCurto(m); // "ABS" em vez de "Ponto · ABS", "C-SAT final" em vez de "C-SAT · C-SAT final"
  for (const [f, md] of Object.entries(DD.modelos || {})) {
    const dd = (DD.dados || []).filter(d => d.fonte === f && d.mes === mes); if (!dd.length) continue;
    comIndice(md);
    if (md.consolidado) {
      // Admissão e Serviços são analisados separados: indicadores diferentes
      const qg = md.metricas.find(m => m.tipo === 'quartil' && m.grupo === 'Geral');
      for (const op of ['Admissão', 'Serviços']) {
        const dOp = dd.filter(d => opDaLinha(d) === op); if (!dOp.length) continue;
        const temV = m => dOp.some(d => { const v = V(d, m); return v !== null && v !== undefined && v !== ''; });
        const serv = op === 'Serviços';
        const extra = serv ? md.metricas.filter(m => m.tipo !== 'quartil' && (m.grupo === 'Retenção' || (/reingresso/i.test(m.grupo) && /total/.test(norm(m.sub))))) : [];
        const res = [...new Set([...resumoDe(md.metricas).filter(m => m.tipo !== 'quartil' && !(serv && ['Aceite', 'Matrícula'].includes(m.grupo))), ...extra])].filter(temV);
        const GR = serv ? ['Chamadas', 'Ponto', 'C-SAT', 'Aceite reingresso', 'Matrícula reingresso', 'Retenção', 'Aderência'] : ['Chamadas', 'Ponto', 'C-SAT', 'Aceite', 'Matrícula', 'Aderência'];
        const col = res.filter(m => GR.includes(m.grupo) && !/efetividade/.test(norm(m.sub)));
        const sups = {}; dOp.forEach(d => (sups[d.supervisor || '—'] = sups[d.supervisor || '—'] || []).push(d));
        html += `<h3>${serv ? 'Serviços · Permanência' : 'Admissão · Captação'} · ${dOp.length} consultor(es)</h3>
        <div class="rel-2"><div><table class="tabela">${res.map(m => `<tr><td>${esc(rot(m))}</td><td class="dir"><b>${valorTxt(m, agregar(m, dOp, md.metricas))}</b></td></tr>`).join('')}</table></div>
        <div>${qg ? `<table class="tabela"><thead><tr><th>Quartil geral</th><th class="dir">Consultores</th></tr></thead><tbody>${[1, 2, 3, 4].map(n => `<tr><td>Q${n}</td><td class="dir">${dOp.filter(d => String(V(d, qg) || '').includes(String(n))).length}</td></tr>`).join('')}</tbody></table>` : ''}</div></div>
        <table class="tabela"><thead><tr><th>Supervisor</th><th class="dir">Consultores</th>${col.map(m => `<th class="dir">${esc(rot(m))}</th>`).join('')}</tr></thead><tbody>${Object.entries(sups).sort((x, y) => cmpTxt(x[0], y[0])).map(([sp, xs]) => `<tr><td>${esc(sp)}</td><td class="dir">${xs.length}</td>${col.map(m => `<td class="dir">${valorTxt(m, agregar(m, xs, md.metricas))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
      }
    } else {
      const m0 = md.metricas[0]; if (!m0) continue;
      const top = [...dd].sort((a, b) => (V(b, m0) || 0) - (V(a, m0) || 0)).slice(0, 5);
      html += `<h3>${esc(f)} · ${dd.length} consultor(es)</h3><table class="tabela"><thead><tr><th>Top 5 por ${esc(rotCurto(m0))}</th><th>Supervisor</th>${md.metricas.slice(0, 4).map(m => `<th class="dir">${esc(rotCurto(m))}</th>`).join('')}</tr></thead><tbody>${top.map(d => `<tr><td>${esc(d.nome)}</td><td>${esc(d.supervisor)}</td>${md.metricas.slice(0, 4).map(m => `<td class="dir">${valorTxt(m, V(d, m))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    }
  }
  return html ? `<section><h2>Desempenho</h2>${html}</section>` : '';
};

document.addEventListener('aba-aberta', e => { if (e.detail === 'desempenho') render(); });
window.addEventListener('dados-atualizados', () => { if (document.getElementById('aba-desempenho').classList.contains('ativo') && !(dlg && dlg.open)) render(); });
let cacheRes = { t: null, v: null };
const lerRes = () => { const t = localStorage.getItem(KEY) || ''; if (t !== cacheRes.t) { let v = {}; try { v = JSON.parse(t || '{}') || {}; } catch (e) { /* vazio */ } cacheRes = { t, v: Object.assign(vazio(), v) }; } return cacheRes.v; };
window.DES_MESES = () => { try { return [...new Set((lerRes().dados || []).map(d => d.mes))].filter(Boolean).sort().reverse(); } catch (e) { return []; } };
// série macro para o Resumo executivo: últimos meses por operação, equipes (supervisor) e IES do mês escolhido
window.DES_SERIE = (mesFim, nMeses = 6) => {
  try {
    const D0 = lerRes(), fontes = Object.keys(D0.modelos);
    const peso = f => D0.dados.filter(d => d.fonte === f && d.op).length * 10 + D0.dados.filter(d => d.fonte === f).length;
    const fonte = fontes.filter(f => D0.modelos[f].consolidado).sort((a, b) => peso(b) - peso(a))[0] || fontes[0];
    if (!fonte) return null;
    const dadosF = D0.dados.filter(d => d.fonte === fonte), all = comIndice(D0.modelos[fonte]);
    const todosMeses = [...new Set(dadosF.map(d => d.mes))].filter(Boolean).sort();
    const fim = mesFim && todosMeses.includes(mesFim) ? mesFim : todosMeses[todosMeses.length - 1];
    const meses = todosMeses.filter(m => m <= fim).slice(-nMeses);
    const idx = indiceCache(), iesLinha = d => iesDe(d.ies || ((identificar(d.mat, idx) || identificar(d.nome, idx) || {}).ies) || '');
    const supK = t => String(t || '').replace(/\s+-\s+.*$/, '').trim();
    const ops = {}, porSup = {}, porIes = {};
    ['Admissão', 'Serviços'].forEach(op => {
      const lsOp = dadosF.filter(d => opDaLinha(d) === op); if (!lsOp.length) return;
      const todas = all.filter(m => lsOp.some(d => { const v = V(d, m); return v !== null && v !== undefined && v !== ''; }));
      const M = (g, s_) => achar(todas, g, s_);
      const reA = M('Aceite reingresso', 'aceites reingresso - total'), reM = M('Matrícula reingresso', 'matricula reingresso - total'), serv = op === 'Serviços' || (!M('Aceite', 'total') && reA);
      const mt = { cham: M('Chamadas', 'total'), aceite: (serv && reA) || M('Aceite', 'total'), matr: (serv && reM) || M('Matrícula', 'total'), rev: M('Retenção', 'revertidos'), canc: M('Retenção', 'cancelados'), abs: M('Ponto', 'abs'), csat: M('C-SAT', 'c-sat final'), nota: M('Qualidade', 'nota monitor'), efet: M('Chamadas', 'efetividade') };
      const QDEF = quartisDef(M), qg = todas.find(m => m.tipo === 'quartil' && m.grupo === 'Geral');
      const quart = ls => { if (QDEF.length) calcQuartis(ls, QDEF, d => d.ies || ''); const at = ls.filter(ativoDes); return [1, 2, 3, 4].map(n => at.filter(d => { const k = qg ? String(V(d, qg) || '').match(/[1-4]/) : null; const v = k ? +k[0] : ((QMAP.get(qChave(d)) || {}).q || {}).geral || 0; return v === n; }).length); };
      const ag = (k, ls) => mt[k] ? agregar(mt[k], ls, todas) : null;
      const pack = ls => ({ n: ls.length, cham: ag('cham', ls), aceite: ag('aceite', ls), matr: ag('matr', ls), rev: ag('rev', ls), canc: ag('canc', ls), abs: ag('abs', ls), csat: ag('csat', ls), nota: ag('nota', ls), efet: ag('efet', ls) });
      ops[op] = { rotAceite: serv && reA ? 'Aceite reingresso' : 'Aceite', rotMatr: serv && reM ? 'Matrícula reingresso' : 'Matrícula', tem: Object.fromEntries(Object.entries(mt).map(([k, v]) => [k, !!v])), meses: meses.map(m => { const ls = lsOp.filter(d => d.mes === m); return { mes: m, ...pack(ls), q: ls.length ? quart(ls) : [0, 0, 0, 0] }; }) };
      ops[op]._pack = pack;
      // segmentos (operação × IES) no mês escolhido e no anterior, para a visão compacta
      const mAnt = meses[meses.indexOf(fim) - 1];
      // quartil calculado com a operação inteira do mês (como no relatório) e depois contado por IES
      const marcaQ = m => { const ls = lsOp.filter(d => d.mes === m); if (QDEF.length) calcQuartis(ls, QDEF, d => d.ies || ''); ls.forEach(d => { const k = qg ? String(V(d, qg) || '').match(/[1-4]/) : null; d._qs = k ? +k[0] : ((QMAP.get(qChave(d)) || {}).q || {}).geral || 0; }); };
      marcaQ(fim); if (mAnt) { const qsAnt = lsOp.filter(d => d.mes === mAnt); if (qsAnt.length) marcaQ(mAnt); }
      const segDe = ls => { const at = ls.filter(ativoDes).filter(d => d._qs), tq = at.length; return { ...pack(ls), q1: tq ? at.filter(d => d._qs === 1).length / tq : null, q4: tq ? at.filter(d => d._qs === 4).length / tq : null }; };
      ops[op].segs = {};
      ['UVA', 'UJ'].forEach(i => { const cur = lsOp.filter(d => d.mes === fim && iesLinha(d) === i), an = mAnt ? lsOp.filter(d => d.mes === mAnt && iesLinha(d) === i) : []; if (cur.length) ops[op].segs[i] = { cur: segDe(cur), ant: an.length ? segDe(an) : null }; });
      // equipes e IES no mês escolhido (quartil do cálculo acima, refeito para o mês final)
      const lsFim = lsOp.filter(d => d.mes === fim); if (!lsFim.length) return;
      if (QDEF.length) calcQuartis(lsFim, QDEF, d => d.ies || '');
      const qDe = d => { const k = qg ? String(V(d, qg) || '').match(/[1-4]/) : null; return k ? +k[0] : ((QMAP.get(qChave(d)) || {}).q || {}).geral || 0; };
      const grupo = (alvo, chave) => lsFim.forEach(d => { const k = chave(d); if (!k) return; const x = alvo[k] = alvo[k] || { ls: [], ops: new Set() }; x.ls.push(d); x.ops.add(op); });
      grupo(porSup, d => supK(d.supervisor) && !/deslig|^sem\b/i.test(d.supervisor) ? supK(d.supervisor) : '');
      grupo(porIes, d => { const i = iesLinha(d); return i === 'UVA' || i === 'UJ' ? i : ''; });
      Object.values(porSup).concat(Object.values(porIes)).forEach(x => { x.lsOp = x.lsOp || {}; x.lsOp[op] = x.ls.filter(d => opDaLinha(d) === op); });
      lsFim.forEach(d => { d._q = qDe(d); });
    });
    const resumir = obj => Object.entries(obj).map(([k, x]) => {
      // média ponderada simples entre as operações (cada operação agrega com as regras dela)
      const partes = Object.entries(x.lsOp || {}).filter(([, ls]) => ls.length).map(([op, ls]) => ({ op, n: ls.length, ...ops[op]._pack(ls), q4: ls.filter(ativoDes).filter(d => d._q === 4).length, qn: ls.filter(ativoDes).filter(d => d._q).length }));
      const med = c => { const ps = partes.filter(p => p[c] !== null && p[c] !== undefined); const t = ps.reduce((a, p) => a + p.n, 0); return t ? ps.reduce((a, p) => a + p[c] * p.n, 0) / t : null; };
      const soma = c => partes.reduce((a, p) => a + (p[c] || 0), 0);
      return { k, ops: [...x.ops], n: soma('n'), abs: med('abs'), csat: med('csat'), nota: med('nota'), efet: med('efet'), cham: soma('cham'), q4: soma('qn') ? soma('q4') / soma('qn') : null };
    });
    const rS = resumir(porSup), rI = resumir(porIes);
    Object.values(ops).forEach(o => { delete o._pack; });
    return { meses, fim, ops, porSup: rS, porIes: rI };
  } catch (e) { console.error(e); return null; }
};
// resultado de uma pessoa, mês a mês (aba Meu resultado do consultor): só as linhas dela
/* posição no ranking da operação (mesmo relatório, mês e operação) pelo indicador a que cada quartil se refere.
   Empate divide a posição (1, 2, 2, 4). O servidor manda pronto (d.pos) para quem só recebe a própria linha. */
/* ranking de um grupo (mesmo relatório, mês e operação), calculado UMA vez para todas as linhas:
   valores ordenados + busca binária (rápido mesmo com milhares de consultores). Empate divide a posição. */
function rankear(mets, linhas, V) {
  const num = v => { if (typeof v === 'number') return isFinite(v) ? v : null; const t = String(v ?? '').trim().replace('%', ''); const h = t.match(/^(\d+):(\d{2}):(\d{2})$/); if (h) return +h[1] * 3600 + +h[2] * 60 + +h[3]; const n = Number(t.replace(/\./g, '').replace(',', '.')); return t && isFinite(n) ? n : null; };
  const quartis = mets.filter(m => m.tipo === 'quartil');
  const refDe = qm => mets.find(m => m.tipo !== 'quartil' && m.grupo === qm.grupo && m.sub === qm.ref) || (qm.grupo === 'Geral' ? null : mets.find(m => m.tipo !== 'quartil' && m.tipo !== 'texto' && m.grupo === qm.grupo && linhas.some(x => num(V(x, m)) !== null))) || null;
  const refs = new Map(quartis.map(qm => [qm, refDe(qm)]));
  // quantos valores em "vs" (ordenado crescente) são menores que v / maiores que v
  const menores = (vs, v) => { let lo = 0, hi = vs.length; while (lo < hi) { const m = (lo + hi) >> 1; if (vs[m] < v) lo = m + 1; else hi = m; } return lo; };
  const maiores = (vs, v) => { let lo = 0, hi = vs.length; while (lo < hi) { const m = (lo + hi) >> 1; if (vs[m] <= v) lo = m + 1; else hi = m; } return vs.length - lo; };
  const colunas = [...new Set([...refs.entries()].filter(([qm, r]) => r && qm.grupo !== 'Geral').map(([, r]) => r))].map(r => ({ r, vs: linhas.map(x => num(V(x, r))).filter(v => v !== null).sort((a, b) => a - b) }));
  // geral sem coluna de pontuação: média do percentil em cada indicador com quartil
  const comp = new Map(linhas.map(x => { const ps = colunas.map(({ r, vs }) => { const v = num(V(x, r)); if (v === null || !vs.length) return null; return (r.sentido === -1 ? maiores(vs, v) : menores(vs, v)) / vs.length; }).filter(p => p !== null); return [x, ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : null]; }));
  const out = new Map(linhas.map(x => [x, {}]));
  quartis.forEach(qm => {
    const ref = refs.get(qm), sentido = ref && ref.sentido === -1 ? -1 : 1;
    const valor = ref ? (x => num(V(x, ref))) : (x => comp.get(x));
    const vals = linhas.map(valor), vs = vals.filter(v => v !== null).sort((a, b) => a - b);
    linhas.forEach((x, i) => { const v = vals[i]; if (v === null || v === undefined) return; out.get(x)[qm.rotulo] = [1 + (sentido === 1 ? maiores(vs, v) : menores(vs, v)), vs.length]; });
  });
  return out;
}
let cacheRank = { t: null, m: new Map() };
function posicoesGrupo(D0, d) {
  if (cacheRank.t !== cacheRes.t) cacheRank = { t: cacheRes.t, m: new Map(), porGrupo: null };
  if (!cacheRank.porGrupo) { cacheRank.porGrupo = new Map(); (D0.dados || []).forEach(x => { const k = x.fonte + '|' + x.mes + '|' + opDaLinha(x); (cacheRank.porGrupo.get(k) || cacheRank.porGrupo.set(k, []).get(k)).push(x); }); }
  const k = d.fonte + '|' + d.mes + '|' + opDaLinha(d);
  if (!cacheRank.m.has(k)) cacheRank.m.set(k, rankear(comIndice(D0.modelos[d.fonte]) || [], cacheRank.porGrupo.get(k) || [d], V));
  return cacheRank.m.get(k).get(d) || {};
}
/* consultores do relatório mais recente de cada operação (para a lista de conquistas em Configuração) */
// exportação para o Power Apps: indicadores (definição) e resultados (consultor × mês × indicador), sem dados pessoais
window.DES_EXPORTAR = () => {
  const D0 = lerRes(), tipoTxt = t => t === 'pct' ? 'Percentual' : t === 'tempo' ? 'Tempo' : t === 'quartil' ? 'Quartil' : t === 'texto' ? 'Texto' : 'Número';
  const indicadores = [], resultados = [], ops = {};
  (D0.dados || []).forEach(d => { (ops[d.fonte] = ops[d.fonte] || new Set()).add(opDaLinha(d)); });
  Object.keys(D0.modelos || {}).filter(f => D0.modelos[f].consolidado || (D0.dados || []).some(d => d.fonte === f)).forEach(f => {
    const ms = comIndice(D0.modelos[f]);
    ms.forEach((m, i) => indicadores.push({ nome: m.rotulo, grupo: m.grupo || '', coluna: m.sub || '', operacao: [...(ops[f] || [])].sort().join(', '), tipo: tipoTxt(m.tipo), soma: m.tipo === 'somar' || m.tipo === 'contar' ? 'Soma' : 'Média', sentido: m.sentido > 0 ? 'Sim' : m.sentido < 0 ? 'Não' : 'Neutro', ordem: i + 1, fonte: f }));
    (D0.dados || []).filter(d => d.fonte === f).forEach(d => {
      const op = opDaLinha(d);
      ms.forEach(m => { const v = V(d, m); if (v === null || v === undefined || v === '') return;
        const n = typeof v === 'number' ? v : (typeof v === 'string' && /^-?\d+([.,]\d+)?$/.test(v.trim()) ? +v.replace(',', '.') : null);
        resultados.push({ mat: d.mat || '', nome: d.nome || '', supervisor: d.supervisor || '', operacao: op, mes: d.mes, indicador: m.rotulo, valor: n, texto: n === null ? String(v) : '', fonte: f }); });
    });
  });
  return { indicadores, resultados, importacoes: (D0.importacoes || []).length };
};
window.DES_CONSULTORES = () => { try { const D0 = lerRes(), ult = {}; (D0.dados || []).forEach(d => { const op = opDaLinha(d); if (!ult[op] || d.mes > ult[op]) ult[op] = d.mes; });
  const vistos = new Set(); return (D0.dados || []).filter(d => d.mes === ult[opDaLinha(d)]).map(d => ({ mat: d.mat || '', nome: d.nome, supervisor: d.supervisor || '', op: opDaLinha(d), mes: d.mes })).filter(x => { const k = x.mat || norm(x.nome); if (vistos.has(k)) return false; vistos.add(k); return true; }); } catch (e) { return []; } };
window.DES_PESSOA = quem => {
  try {
    const D0 = lerRes(), alvoM = String((quem && quem.mat) || '').trim(), alvoN = norm((quem && quem.nome) || '');
    if (!alvoM && !alvoN) return { meses: [] };
    // índice por matrícula e nome (feito uma vez por versão dos dados): a lista de conquistas consulta centenas de pessoas
    if (cacheRank.t !== cacheRes.t) cacheRank = { t: cacheRes.t, m: new Map(), porGrupo: null };
    if (!cacheRank.idx) { const im = new Map(), inn = new Map(); (D0.dados || []).forEach(d => { const m = String(d.mat || '').trim(); if (m) (im.get(m) || im.set(m, []).get(m)).push(d); const n = norm(d.nome || ''); if (n) (inn.get(n) || inn.set(n, []).get(n)).push(d); }); cacheRank.idx = { im, inn }; }
    const minhas = [...new Set([...(alvoM ? cacheRank.idx.im.get(alvoM) || [] : []), ...(alvoN ? cacheRank.idx.inn.get(alvoN) || [] : [])])];
    const porMes = {}; minhas.forEach(d => { (porMes[d.mes] = porMes[d.mes] || []).push(d); });
    const meses = Object.keys(porMes).filter(Boolean).sort().reverse().map(mes => {
      const d = porMes[mes].sort((a, b) => (D0.modelos[b.fonte] && D0.modelos[b.fonte].consolidado ? 1 : 0) - (D0.modelos[a.fonte] && D0.modelos[a.fonte].consolidado ? 1 : 0))[0];
      const mets = comIndice(D0.modelos[d.fonte]) || [];
      const tem = m => { const v = V(d, m); return v !== null && v !== undefined && v !== '' && !(m.tipo === 'quartil' && /^na$/i.test(String(v))); };
      const ind = resumoDe(mets).filter(m => m.tipo !== 'quartil' && tem(m)).map(m => { const v = V(d, m); return { rot: rotCurto(m), grupo: m.grupo, tipo: m.tipo, sentido: m.sentido, v, txt: valorTxt(m, v), ating: atingimento(m.rotulo, v, D0.metas) }; });
      // posição: do servidor (quem só recebe a própria equipe/linha) ou calculada com o relatório inteiro
      const pos = d.pos || posicoesGrupo(D0, d);
      // Retenção: o quartil da taxa de revertido mede o mesmo que o da retenção — fica um só
      const quartis = mets.filter(m => m.tipo === 'quartil' && tem(m)).filter((m, i, arr) => !/retenc/i.test(norm(m.grupo)) || arr.findIndex(x => norm(x.grupo) === norm(m.grupo)) === i).map(m => ({ rot: m.grupo === 'Geral' ? 'Geral' : m.grupo, ref: m.grupo === 'Geral' ? '' : (m.ref || String(m.sOrig || m.sub || '').replace(/^quartil\s*/i, '').trim().toLowerCase().replace(/^./, c => c.toUpperCase())), chave: m.rotulo, q: +((String(V(d, m)).match(/[1-4]/) || [0])[0]), pos: (pos[m.rotulo] || [])[0] || null, tot: (pos[m.rotulo] || [])[1] || null })).filter(x => x.q);
      return { mes, op: opDaLinha(d), supervisor: d.supervisor || '', ind, quartis };
    });
    return { meses };
  } catch (e) { console.error(e); return { meses: [] }; }
};
// resumo por operação (Admissão / Serviços) para a aba Resumo executivo
window.DES_RESUMO = mesPed => {
  try {
    const D0 = lerRes();
    const fontes = Object.keys(D0.modelos);
    const peso = f => D0.dados.filter(d => d.fonte === f && d.op).length * 10 + D0.dados.filter(d => d.fonte === f).length;
    const fonte = fontes.filter(f => D0.modelos[f].consolidado).sort((a, b) => peso(b) - peso(a))[0] || fontes[0];
    if (!fonte) return { meses: [], ops: [] };
    const dadosF = D0.dados.filter(d => d.fonte === fonte), meses = [...new Set(dadosF.map(d => d.mes))].filter(Boolean).sort().reverse();
    const mes = mesPed && meses.includes(mesPed) ? mesPed : meses[0];
    const all = comIndice(D0.modelos[fonte]);
    const ops = ['Admissão', 'Serviços'].map(op => {
      const lsOp = dadosF.filter(d => opDaLinha(d) === op); if (!lsOp.length) return null;
      const todas = all.filter(m => lsOp.some(d => { const v = V(d, m); return v !== null && v !== undefined && v !== ''; }));
      const M = (g, s) => achar(todas, g, s);
      const reA = M('Aceite reingresso', 'aceites reingresso - total'), reM = M('Matrícula reingresso', 'matricula reingresso - total');
      const serv = op === 'Serviços' || (!M('Aceite', 'total') && reA);
      const ind = [['Chamadas', M('Chamadas', 'total')], ['Efetividade', M('Chamadas', 'efetividade')], [serv && reA ? 'Aceite reingresso' : 'Aceite', (serv && reA) || M('Aceite', 'total')], [serv && reM ? 'Matrícula reingresso' : 'Matrícula', (serv && reM) || M('Matrícula', 'total')], ['ABS', M('Ponto', 'abs')], ['C-SAT', M('C-SAT', 'c-sat final')], ['Aderência', M('Aderência', 'aderencia')], ['Nota monitor', M('Qualidade', 'nota monitor')], ['TMA', M('TMA', 'outbound')], ['Revertidos', M('Retenção', 'revertidos')], ['Cancelados', M('Retenção', 'cancelados')]].filter(x => x[1]);
      const doMes = lsOp.filter(d => d.mes === mes), mAnt = meses[meses.indexOf(mes) + 1], dAnt = mAnt ? lsOp.filter(d => d.mes === mAnt) : [];
      const QDEF = quartisDef(M); let qd = [0, 0, 0, 0];
      const qg = todas.find(m => m.tipo === 'quartil' && m.grupo === 'Geral');
      if (QDEF.length || qg) {
        if (QDEF.length) calcQuartis(doMes, QDEF, d => d.ies || '');
        qd = [1, 2, 3, 4].map(n => doMes.filter(ativoDes).filter(d => { const k = qg ? String(V(d, qg) || '').match(/[1-4]/) : null; const v = k ? +k[0] : ((QMAP.get(qChave(d)) || {}).q || {}).geral || 0; return v === n; }).length);
      }
      const sups = {}; doMes.forEach(d => { const k = d.supervisor || '—'; (sups[k] = sups[k] || []).push(d); });
      return {
        op, consultores: doMes.length, ativos: doMes.filter(ativoDes).length, quartis: qd,
        ind: ind.map(([rot, mt]) => { const v = agregar(mt, doMes, todas), a = dAnt.length ? agregar(mt, dAnt, todas) : null; return { rot, tipo: mt.tipo, sentido: mt.sentido, v, ant: a, txt: valorTxt(mt, v), antTxt: a === null ? '' : valorTxt(mt, a), ating: ['somar', 'contar', 'contarSe', 'tempo'].includes(mt.tipo) ? null : atingimento(mt.rotulo, v, D0.metas) }; }), // meta individual não vale para a soma da equipe
        equipes: Object.keys(sups).length,
        // Serviços: quanto dos pedidos de cancelamento foi revertido (revertidos ÷ revertidos + cancelados)
        taxaRev: (() => { const rv = M('Retenção', 'revertidos'), cc = M('Retenção', 'cancelados'); if (!rv || !cc) return null; const tx = ls => { const r = agregar(rv, ls, todas) || 0, c = agregar(cc, ls, todas) || 0; return r + c ? r / (r + c) : null; }; return { v: tx(doMes), ant: dAnt.length ? tx(dAnt) : null }; })()
      };
    }).filter(Boolean);
    return { meses, mes, ops, fonte };
  } catch (e) { console.error(e); return { meses: [], ops: [] }; }
};
A.desConfig = {
  importar: () => abrirImportacao(),
  metas: () => { if (!est.fonte) render(); if (!est.fonte) { A.toast('Importe um relatório de desempenho antes de definir as metas.', 'erro'); return; } abrirMetas(); }
};
if (document.getElementById('aba-desempenho').classList.contains('ativo')) render();
})();
