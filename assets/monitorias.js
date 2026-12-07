/* =========================================================
   Painel de Controle · Monitorias de qualidade
   Checklist por critério com peso, falha crítica que zera a nota,
   feedback ao consultor e visão dos critérios mais fracos da equipe.
   ========================================================= */
(function () {
'use strict';
const A = window.APP;
const { $, $$, norm, fmt, esc, uid, hoje, dataBR, cmpTxt, toast, ler, gravar } = A;
const KEY = 'inovacao_treinamento_monitorias_v1';
let lista = ler(KEY, []) || [];
// o texto da base é grande (MB): lido do navegador uma vez e reaproveitado; qualquer gravação ou sincronização invalida
let txtK = { t: null, at: 0 };
const textoKEY = () => { const agora = performance.now(); if (txtK.t !== null && agora - txtK.at < 2000) return txtK.t; txtK = { t: localStorage.getItem(KEY) || '', at: agora }; return txtK.t; };
const invalidarK = () => { txtK = { t: null, at: 0 }; };
window.addEventListener('dados-atualizados', invalidarK);
const salvar = () => { gravar(KEY, lista); invalidarK(); };
const META = 85;
const CRITERIOS = [
  ['abertura', 'Abertura e identificação', 10, 'Cumprimenta, se apresenta, confirma o nome e o motivo do contato'],
  ['sondagem', 'Sondagem da necessidade', 20, 'Faz perguntas para entender curso, objetivo, momento e condição do aluno'],
  ['oferta', 'Apresentação da oferta', 20, 'Liga benefícios, condições e diferenciais ao que o aluno precisa'],
  ['objecoes', 'Contorno de objeções', 15, 'Acolhe a objeção e responde com argumento, sem desistir na primeira'],
  ['fechamento', 'Fechamento e próximo passo', 15, 'Conduz para inscrição/matrícula ou combina retorno com data'],
  ['registro', 'Registro no HubSpot', 10, 'Tabulação, etapa e observações corretas no negócio'],
  ['postura', 'Postura e linguagem', 10, 'Cordialidade, clareza, sem gírias, escuta ativa']
];
const CRITICAS = ['Informação incorreta ao aluno', 'Falta de respeito ou atendimento grosseiro', 'Exposição de dados pessoais (LGPD)', 'Promessa que não pode ser cumprida'];
const RESP = [['A', 'Atende', 1], ['P', 'Parcial', .5], ['N', 'Não atende', 0], ['NA', 'N/A', null]];
const FATOR = Object.fromEntries(RESP.map(r => [r[0], r[2]]));
const pode = x => !window.NUVEM || !NUVEM.pode || NUVEM.pode(x);
const MESES = COMUM.MESES_CURTOS;
const mesTxt = m => COMUM.mes(m, 'curto');
function notaDe(resp, criticas) {
  if ((criticas || []).length) return 0;
  let s = 0, p = 0; CRITERIOS.forEach(([k, , peso]) => { const f = FATOR[resp[k]]; if (f === null || f === undefined) return; s += peso * f; p += peso; });
  return p ? Math.round(s / p * 1000) / 10 : null;
}
const tagNota = n => n === null || n === undefined ? '—' : `<span class="tag ${n >= 95 ? 'bom' : n >= META ? 'meta' : n >= 70 ? 'alerta' : 'ruim'}">${fmt(n, 1)}%</span>`; // verde só ≥95; na meta = azul
const vigentes = () => { const q = ler('inovacao_treinamento_quadro_v1', { itens: [] }) || { itens: [] }; return (q.itens || []).filter(c => c.status !== 'Desligado' && !c.supForaQuadro); };

const raiz = document.getElementById('monRaiz');
const est = { mes: hoje().slice(0, 7), sup: '', q: '', editando: null, form: false };

/* ---------- leitura do que veio da planilha ---------- */
const KEY_DES = 'inovacao_treinamento_desempenho_v1';
/* PEC (Tabela3 do Dash Qualidade): cada item de falha pertence a um PEC.
   Na base, a coluna do PEC vem com Sim / Não / Não se aplica e cada item vem 1 quando aconteceu. */
const PEC_GRUPOS = [
  ['Qualidade', ['Escuta ativa', 'Gestão de espera', 'Iniciou chamada após 5 seg', 'Não iniciou chamada', 'Não ofereceu a pesquisa de satisfação', 'Não personalizou atendimento', 'Não reformulou atendimento', 'Não solicitou e-mail / tel para atualização cadastral', 'Sorriso na voz / Tom / Ritmo', 'Utilizou Gírias / Pronuncia Incorreta', 'Atribui corretamente a interação (midias)']],
  ['Condução', ['Executa corretamente as tags (midias)', 'Se expressa com boa ortografia', 'Atraso na tipificação', 'Identifica consulta / solicitação / requerimento e motivo (midia)', 'Não deu continuidade ao atendimento', 'Não negociou retorno corretamente (data/hora)', 'Não negociou retorno dentro da escala', 'Não orientou aluno quanto as formas de acesso', 'Não solicitou comprovante de pagamento', 'Não seguiu script', 'Protocolo prenchido incompletamente', 'Protocolo prenchido incorreto', 'Tranferiu incorretamente']],
  ['Negócio', ['Não agregou valor a oferta', 'Não criou LEAD corretamente', 'Não gerou compromisso de pagamento', 'Não ofertou EAD', 'Não ofertou pós graduação', 'Não ofertou segunda graduação', 'Tipificação incorreta']],
  ['Negócio Crítico', ['Cancelou direto', 'Não contorna objeções', 'Não criou LEAD', 'Não demonstrou conhecimento do produto', 'Não ofertou campanha vigente', 'Não realizou consulta sistêmica', 'Não realizou sondagem', 'Não solicitou dados para criação de LEAD']],
  ['Informação', ['Abriu solicitação incorretamente', 'Cadastrou curso incorreto', 'Confirmação de dados', 'Informação incompleta', 'Informação incorreta', 'Informou % da bolsa incorreto', 'Informou passo a passo para solicitação incorreto', 'Informou prazo incorreto', 'Não abriu solicitação conforme acertado', 'Não esclareceu / informou sobre corte CR', 'Não gerou protocolo', 'Não informou passo a passo para solicitação', 'Não informou sobre reajuste anual']],
  ['Não Conformidade Grave', ['Abandonou de contato', 'Desconexão', 'Destratou aluno', 'Falou mal do colega / instituição', 'Lançou aceite quando aluno/candidaro se negou', 'Lançou inscrição fantasma', 'Realizou aceite pelo aluno']]
];
const chPec = t => norm(t).replace(/[^a-z0-9%]+/g, ' ').trim();
const PEC_ITEM = new Map(); PEC_GRUPOS.forEach(([g, its]) => its.forEach(i => PEC_ITEM.set(chPec(i), g)));
// "Não contorna objeções de forma oportuna..." também é do Negócio Crítico: casa pelo começo do nome
const pecDoItem = k => { const c = chPec(k); if (PEC_ITEM.has(c)) return PEC_ITEM.get(c); for (const [i, g] of PEC_ITEM) if (c.startsWith(i) && i.length >= 12) return g; return ''; };
const PEC_COLS = PEC_GRUPOS.map(([g]) => [g, chPec(g)]).concat([['Negócio Crítico', 'negocio critico']]);
const COR_SUP = 'var(--g-sup)', COR_MON = 'var(--g-mon)', COR_FB = 'var(--g-fb)', COR_LANC = 'var(--g-lanc)', COR_META = 'var(--g-meta)';
const COR_PEC = { 'Qualidade': '#2a78d6', 'Condução': '#3a9e9e', 'Negócio': '#eda100', 'Negócio Crítico': '#eb6834', 'Informação': '#8e44c9', 'Não Conformidade Grave': '#d03b3b', 'Outros': '#8a96a8' };
/* histórico de papéis: o BD exato de um mês (sem cair para outro mês) e os papéis definidos à mão por mês */
function bdExatoDoMes(mes) {
  const q = ler('inovacao_treinamento_quadro_v1', {}) || {}, bds = Object.values(q.bds || {}).filter(b => b && b.periodo === mes && Array.isArray(b.itens)).sort((a, b) => String(a.em || '').localeCompare(String(b.em || '')));
  return bds.length ? bds[bds.length - 1] : null;
}
function bdDoMes(mes) {
  const q = ler('inovacao_treinamento_quadro_v1', {}) || {}, bds = Object.values(q.bds || {}).filter(b => b && b.periodo && b.periodo <= mes && Array.isArray(b.itens)).sort((a, b) => a.periodo.localeCompare(b.periodo) || String(a.em || '').localeCompare(String(b.em || '')));
  return bds.length ? bds[bds.length - 1] : null;
}
// "KELLY DOS SANTOS - TARDE" e "Kelly dos Santos" são a mesma supervisora
// "DESLIGADO", "SEM SUPERVISOR", "-"… na coluna de supervisor não são pessoas
const supValido = n => { const x = norm(String(n || '')).trim(); return !!x && !/deslig|^sem\b|^nao |^n\/a$|^-+$|^#|inativ|afastad|^ferias$/.test(x); };
const baseSup = n => String(n || '').replace(/\s+-\s+.*$/, '').trim();
// férias que pegam pelo menos 15 dias do mês (sem datas na aba: vale o mês do BD)
function feriasNoMes(f, mes) {
  if (!f.inicio && !f.fim) return true;
  const ini = new Date(mes + '-01T12:00:00'), fim = new Date(ini.getFullYear(), ini.getMonth() + 1, 0, 12);
  const a = f.inicio ? new Date(f.inicio + 'T12:00:00') : ini, b = f.fim ? new Date(f.fim + 'T12:00:00') : fim;
  const x = Math.max(a, ini), y = Math.min(b, fim); return y >= x && (y - x) / 864e5 + 1 >= 15;
}
// aba META gravada para o mês: só vale se o arquivo de origem é desse mês (pelo nome). Importações antigas, que
// gravavam a META no mês com mais monitorias, ficam de fora e não misturam metas de um mês em outro
const metaPlanilha = mes => { const pl = (((((ler(KEY_DES, {}) || {}).metasMon) || {}).planilha) || {})[mes] || null; return pl && mesDoNomeArq(pl.arquivo, [mes]) === mes ? pl : null; };
/* aba META da planilha de monitorias: tabelas "Nome supervisor" / "Nome monitor" com Operação, Qtd, Meta, Redução, Feitas e Feedback
   (podem estar lado a lado na mesma aba) */
function lerAbaMeta(aba) {
  const L = aba.linhas || [], out = { sup: [], mon: [] };
  const tx = v => String(v ?? '').replace(/\s+/g, ' ').trim(), nn = v => norm(tx(v)), numero = v => { if (v === null || v === undefined || tx(v) === '' || tx(v) === '-') return null; const x = typeof v === 'number' ? v : A.num(tx(v).replace('%', '')); return isFinite(x) ? x : null; };
  for (let i = 0; i < L.length; i++) {
    const c = (L[i] || []).map(nn);
    const nomes = c.map((x, k) => /^nome\b/.test(x) || /^(monitor|supervisor|monitores|supervisores)$/.test(x) ? k : -1).filter(k => k >= 0);
    nomes.forEach((iN, z) => {
      const fim = nomes[z + 1] ?? c.length, col = re => { for (let k = iN + 1; k < fim; k++) if (re.test(c[k])) return k; return -1; };
      const iQ = col(/^qtd|^quantidade|^qt\b|ativos/), iM = col(/^meta\b/), iO = col(/opera|organiza|celula|produto|fila/), iR = col(/redu/), iF = col(/feitas|realizad|^m\.? ?feit|monitorias$/), iB = col(/feedback/);
      if (iQ < 0 && iM < 0) return;
      const acima = [1, 2, 3].map(k => (L[i - k] || []).slice(Math.max(0, iN - 2), fim).map(nn).join(' ')).join(' ');
      const tipo = /monitor|qualidade/.test(c[iN]) ? 'mon' : /supervis/.test(c[iN]) ? 'sup' : /monitor/.test(acima) && !/supervis/.test(acima) ? 'mon' : /supervis/.test(acima) ? 'sup' : null;
      if (!tipo) return;
      for (let j = i + 1; j < L.length; j++) {
        const l = L[j] || [], nome = tx(l[iN]);
        if (!nome) { if (!tx((L[j + 1] || [])[iN])) break; continue; }
        if (/^total|^meta |^nome\b/i.test(norm(nome)) || !isNaN(+nome) || nome.split(' ').length < 2) { if (/^total|^nome\b/.test(norm(nome))) break; continue; }
        out[tipo].push({ nome: nome.toUpperCase(), op: iO >= 0 ? tx(l[iO]) : '', qtd: iQ >= 0 ? numero(l[iQ]) : null, meta: iM >= 0 ? numero(l[iM]) : null, red: iR >= 0 ? numero(l[iR]) || 0 : 0, feitas: iF >= 0 ? numero(l[iF]) : null, fb: iB >= 0 ? numero(l[iB]) : null });
      }
    });
  }
  // "METAS MANUAIS | SUPER / MONI / TOTAL": só quando preenchidas substituem as somas da tabela (como no dashboard)
  out.tot = {};
  L.forEach((l, i) => (l || []).forEach((v, k) => { const h = nn(v); if (!/^metas manuais/.test(h)) return; const t = /super/.test(h) ? 'sup' : /moni/.test(h) ? 'mon' : /total|geral/.test(h) ? 'geral' : ''; if (!t || out.tot[t] != null) return; for (let j = i + 1; j <= i + 3; j++) { const x = numero((L[j] || [])[k]); if (x != null && x > 0) { out.tot[t] = x; break; } } }));
  // mesma pessoa + operação lida duas vezes: fica a primeira
  ['sup', 'mon'].forEach(t => { const v = new Set(); out[t] = out[t].filter(r => { const k = norm(r.nome) + '|' + norm(r.op); if (v.has(k)) return false; v.add(k); return true; }); });
  return out;
}
/* papel da pessoa num mês pelo BD (cruzamento BD × base de monitorias, mês a mês):
   - BD daquele mês: cargo no BD ADM do mês; ou é supervisor de alguém no BD GERAL → Supervisor; senão → Monitor
   - mês sem BD: antes do primeiro BD em que a pessoa aparece como supervisora → Monitor (ex.: Ana Julia até setembro);
     depois de um BD em que já era supervisora → Supervisor */
let cachePapelBD = { txt: null, m: new Map() }, papelLidoEm = 0;
function papelBD(mes, a) {
  // o BD tem vários MB: só relê do navegador a cada 2 s (antes era lido uma vez por monitoria e travava a tela)
  const ag = Date.now(); let t = cachePapelBD.txt;
  if (t === null || ag - papelLidoEm > 2000) { t = localStorage.getItem('inovacao_treinamento_quadro_v1') || ''; papelLidoEm = ag; }
  if (cachePapelBD.txt !== t) cachePapelBD = { txt: t, m: new Map(), bds: null };
  const k = mes + '|' + limpaAval(a); if (cachePapelBD.m.has(k)) return cachePapelBD.m.get(k);
  if (!cachePapelBD.bds) { let q = {}; try { q = JSON.parse(t || '{}') || {}; } catch (e) { /* segue */ }
    cachePapelBD.bds = Object.values(q.bds || {}).filter(b => b && b.periodo && Array.isArray(b.itens)).sort((x, y) => x.periodo.localeCompare(y.periodo) || String(x.em || '').localeCompare(String(y.em || '')))
      .map(b => ({ periodo: b.periodo, sups: [...new Set(b.itens.filter(c => c.status !== 'Desligado').map(c => baseSup(c.supervisor)).filter(Boolean))], gest: b.gestao || [], cons: b.itens.concat(b.desl || []).map(c => c.nome).filter(Boolean) }));
    // saídas do quadro de consultores (inclui quem foi promovido a monitor): nome e mês em que saiu
    cachePapelBD.gestAtual = q.gestao || [];
    cachePapelBD.saidas = (q.saidas || []).map(x => ({ nome: x.nome, mes: String(x.desligamento || x.detectadoEm || '').slice(0, 7) })).filter(x => x.nome && x.mes); }
  // quem estava no BD como consultor (ou saiu do quadro de consultores) e depois avalia monitorias foi promovido a monitor
  // consultor: nome completo igual (sem "de/da/dos"), para não confundir xarás (ex.: Paula … da Silva × outra Paula … Silva)
  const chN = t => limpaAval(t).split(' ').filter(x => x.length > 1 && !['de', 'da', 'do', 'dos', 'das', 'e'].includes(x)).join(' '), eu = chN(a);
  const igual = n => { const o = chN(n); return o === eu || (eu.split(' ').length >= 3 && o.startsWith(eu + ' ')) || (o.split(' ').length >= 3 && eu.startsWith(o + ' ')); };
  const ehCons = b => b.cons.some(igual), consAte = m => bds.some(b => b.periodo <= m && ehCons(b)) || (cachePapelBD.saidas || []).some(x => x.mes <= m && igual(x.nome));
  const bds = cachePapelBD.bds, ehSup = b => b.sups.some(n => casaPessoa(a, { nome: n })) || b.gest.some(g => /supervis/i.test(g.cargo || '') && !/deslig/i.test(g.status || '') && casaPessoa(a, { nome: g.nome }));
  // nunca foi consultor no BD e já é (ou foi) supervisor: sempre supervisor (ex.: Paula, Cleide). Quem foi consultor e
  // passou a avaliar foi promovido a monitor até virar supervisor no BD (ex.: Ana Julia; Iris e Lidiane nunca viraram)
  const everSup = bds.some(ehSup) || (cachePapelBD.gestAtual || []).some(g => /supervis/i.test(g.cargo || '') && casaPessoa(a, { nome: g.nome }));
  const everCons = bds.some(b => ehCons(b) && !ehSup(b)) || (cachePapelBD.saidas || []).some(x => igual(x.nome));
  let r = '';
  const ex = bds.filter(b => b.periodo === mes).pop();
  if (ex) {
    const g = ex.gest.find(x => casaPessoa(a, { nome: x.nome }));
    const depois = bds.find(b => b.periodo > mes && ehSup(b));
    r = g && /supervis/i.test(g.cargo || '') ? 'Supervisor' : g && /monitor|qualidade|auditor/i.test(g.cargo || '') ? 'Monitor' : ehSup(ex) ? 'Supervisor' : everSup && !everCons ? 'Supervisor' : everCons && (depois || consAte(mes)) ? 'Monitor' : '';
  } else {
    const antes = bds.filter(b => b.periodo < mes).pop(), prim = bds.find(ehSup);
    r = everSup && !everCons ? 'Supervisor' : antes && ehSup(antes) ? 'Supervisor' : everCons && (consAte(mes) || (prim && prim.periodo > mes)) ? 'Monitor' : '';
  }
  cachePapelBD.m.set(k, r); return r;
}
// multiplicador de cada pessoa pela última aba META importada (até o mês): a regra do dashboard continua valendo
// nos meses seguintes só com a Fonte (ex.: Kelly ×2, Michelle ×4, monitores ×2)
function nDaPlanilha(tipo, nome, op, mes) {
  const todasPl = Object.entries((((ler(KEY_DES, {}) || {}).metasMon) || {}).planilha || {}).filter(([k, v]) => v && mesDoNomeArq(v.arquivo, [k]) === k);
  // a mais recente até o mês; se não houver, a mais próxima depois
  const pls = todasPl.filter(([k]) => k <= mes).sort((a, b) => b[0].localeCompare(a[0])).concat(todasPl.filter(([k]) => k > mes).sort((a, b) => a[0].localeCompare(b[0])));
  for (const [, v] of pls) {
    const r = (tipo === 'sup' ? v.sup : v.mon || []).find(x => mesmoNome(x.nome, nome) && (tipo === 'sup' || !op || chaveOp(x.op) === chaveOp(op)));
    if (r && r.qtd && r.meta != null) return Math.max(1, Math.round((r.meta + (r.red || 0)) / r.qtd));
  }
  return null;
}
/* ---------- feedbacks (formulário de feedback da Qualidade) ----------
   Cruzam com a monitoria pelo ID Monitoria = ID Ligação da monitoria. Vêm do lançamento na plataforma ou da aba
   Feedback da Fonte (consolidado de todos os meses e anos). */
const idKey = v => String(v ?? '').replace(/\.0+$/, '').replace(/\D/g, '').replace(/^0+/, '');
let cacheFb = { t: null, map: new Map(), lista: [] };
function feedbacks() {
  const t = textoKEY();
  if (cacheFb.t === t) return cacheFb;
  let raw = []; try { raw = JSON.parse(t || '[]') || []; } catch (e) { /* segue vazio */ }
  const lista = [];
  raw.forEach(r => {
    if (r.tipo === 'feedback') lista.push(r);
    else if (r.tipo === 'lotefb') (r.linhas || []).forEach(l => lista.push({ idMonitoria: l[0], dataMonitoria: l[1], dataFeedback: l[2], concorda: l[3], nota: l[4], comentario: l[5], nome: l[6], origem: 'importada' }));
  });
  // feedback lançado na plataforma que depois chegou pela Fonte (mesmo ID e mesma data do feedback) conta uma vez
  const imp = new Set(lista.filter(f => f.origem === 'importada').map(f => idKey(f.idMonitoria) + '|' + f.dataFeedback));
  for (let i = lista.length - 1; i >= 0; i--) if (lista[i].origem !== 'importada' && imp.has(idKey(lista[i].idMonitoria) + '|' + lista[i].dataFeedback)) lista.splice(i, 1);
  // a mesma devolutiva repetida na base (ou importada duas vezes) conta uma vez só
  const map = new Map(), vistosFb = new Set(); lista.forEach(f => { const k = idKey(f.idMonitoria); if (!k) return; const d = k + '|' + (f.dataFeedback || '') + '|' + String(f.concorda || '').trim().toLowerCase() + '|' + String(f.comentario || '').trim().toLowerCase(); if (vistosFb.has(d)) return; vistosFb.add(d); if (!map.has(k)) map.set(k, []); map.get(k).push(f); });
  cacheFb = { t, map, lista }; return cacheFb;
}
const fbDaMonitoria = m => { const k = idKey(m && (m.atendimento || (m.campos || {})['ID Ligação'])); return k ? feedbacks().map.get(k) || null : null; };
const papeisFaixa = () => ((((ler(KEY_DES, {}) || {}).metasMon) || {}).papelFaixa) || [];
const papeisManuais = () => ((((ler(KEY_DES, {}) || {}).metasMon) || {}).papel) || {};
let perfilMemo = { xs: null, p: null };
function perfilBase(xs) {
  if (perfilMemo.xs === xs && perfilMemo.p) return perfilMemo.p;
  const p = perfilBaseCalc(xs); perfilMemo = { xs, p }; return p;
}
function perfilBaseCalc(xs) {
  // colunas extras: tipo de avaliador, operação/organização, monitor responsável, feedback e PEC
  const chaves = {}; xs.forEach(m => Object.keys(m.campos || {}).forEach(k => { chaves[k] = chaves[k] || new Map(); const v = String(m.campos[k]); chaves[k].set(v, (chaves[k].get(v) || 0) + 1); }));
  const ks = Object.keys(chaves);
  const tipoK = ks.find(k => { const vs = [...chaves[k].keys()].map(norm); return vs.length <= 8 && vs.some(v => v.includes('supervis')) && vs.some(v => v.includes('monitor') || v.includes('qualidade') || v.includes('analista')); });
  // operação/organização: a coluna cujos valores parecem operação (Admissão/Serviços, UVA/UJ…), nunca Sim/Não
  // coluna de operação/célula: a maioria das MONITORIAS (não dos valores distintos) tem cara de operação; poucas linhas tortas não derrubam
  const reOp = /admiss|servic|uva|\buj\b|unijorge|capta|perman|receptivo|posvenda|pos venda|retenc/;
  const valOp = k => { const ent_ = [...chaves[k].entries()], vs = ent_.map(([v]) => norm(v)), tot = ent_.reduce((a, [, n]) => a + n, 0), ok = ent_.reduce((a, [v, n]) => a + (reOp.test(norm(v)) ? n : 0), 0), dist = vs.filter(v => reOp.test(v)).length;
    return dist >= (/celula|operac|organiza/.test(norm(k)) ? 1 : 2) && dist <= 14 && tot && ok / tot >= .8 && !vs.every(v => /^(sim|nao|s|n|ok)$/.test(v)); };
  const prodK = ks.find(k => k !== tipoK && valOp(k) && /organiza|celula|operac|produto|fila|campanha|segmento|unidade/.test(norm(k))) || ks.find(k => k !== tipoK && valOp(k));
  const respK = ks.find(k => k !== tipoK && /monitor respons|responsavel|monitor$/.test(norm(k)) && chaves[k].size <= 20);
  const fbK = ks.find(k => /feedback realizado|feedback aplicado/.test(norm(k))) || ks.find(k => /feedback|devolutiva/.test(norm(k)) && chaves[k].size <= 6);
  const pecK = ks.filter(k => /^pec/.test(norm(k)) && [...chaves[k].keys()].some(v => !isNaN(A.num(String(v).replace('%', '')))));
  // critérios: os que quase sempre valem 0 são marcas de falha (1 = aconteceu); os demais são conformidade (1 = atendeu)
  const critT = {}; xs.forEach(m => Object.entries(m.crit || {}).forEach(([k, v]) => { if (v === null || v === undefined) return; const c = critT[k] = critT[k] || { s: 0, n: 0 }; c.s += v; c.n++; }));
  if (fbK) delete critT[fbK];
  // colunas do PEC (Sim / Não / Não se aplica): viram o indicador do PEC, não critério
  Object.keys(critT).forEach(k => { if (/ nota$|^nota /.test(chPec(k))) delete critT[k]; }); // "Qualidade Nota"… são notas, não falhas
  const pecCols = []; Object.keys(critT).forEach(k => { const c = chPec(k), p = PEC_COLS.find(([, x]) => x === c); if (p) { pecCols.push([p[0], k]); delete critT[k]; } });
  const notaPec = {}; ks.forEach(k => { const c = chPec(k).replace(/ nota$/, ''); if (/ nota$/.test(chPec(k))) { const p = PEC_COLS.find(([, x]) => x === c); if (p) notaPec[p[0]] = k; } });
  const falha = Object.keys(critT).filter(k => pecDoItem(k) || critT[k].s / critT[k].n < .5 || /^(nao|não|atraso|erro|falta|faltou|deixou|tranferiu|transferiu|protocolo prenchido|protocolo preenchido inc|utilizou|interrompeu)/.test(norm(k)));
  const conf = Object.keys(critT).filter(k => !falha.includes(k));
  const q = ler('inovacao_treinamento_quadro_v1', {}) || {};
  const supsBD = [...new Set((q.itens || []).filter(c => c.status !== 'Desligado' && !c.supForaQuadro).map(c => c.supervisor).filter(supValido))];
  // supervisores do BD e do BD ADM: quem avaliou e é supervisor → Supervisor; os demais avaliadores → Monitor
  const gestS = ((ler('inovacao_treinamento_gestao_v1', {}) || {}).itens || q.gestao || []).filter(g => /supervis/i.test(g.cargo || '')).map(g => ({ nome: g.nome, login: g.login, mat: g.mat }));
  const supsP0 = gestS.concat(supsBD.filter(n => !gestS.some(g => mesmoNome(g.nome, n))).map(n => ({ nome: n })));
  const monsG = ((ler('inovacao_treinamento_gestao_v1', {}) || {}).itens || q.gestao || []).filter(g => /monitor|qualidade|auditor/i.test(g.cargo || '') && !/supervis|coorden|gerent/i.test(g.cargo || '')).map(g => ({ nome: g.nome, login: g.login, mat: g.mat }));
  const cacheT = new Map();
  const pessoaTipo = a => { const k = limpaAval(a); if (cacheT.has(k)) return cacheT.get(k); const t = monsG.some(s => casaPessoa(a, s)) ? 'Monitor' : supsP0.some(s => casaPessoa(a, s)) ? 'Supervisor' : ''; cacheT.set(k, t); return t; };
  // papel de cada pessoa em cada mês, pela coluna "Monitoria" da base (ex.: Ana Julia monitora em setembro e supervisora em outubro)
  const papelMes = new Map();
  if (tipoK) xs.forEach(m => { const v = norm(m.campos[tipoK] || ''); if (!v || !m.avaliador) return; const k = String(m.data || '').slice(0, 7) + '|' + limpaAval(m.avaliador); const o = papelMes.get(k) || { S: 0, M: 0 }; if (v.includes('supervis')) o.S++; else o.M++; papelMes.set(k, o); });
  // "Monitor responsável" da base em cada mês: quem aparece ali era monitor naquele mês
  const respMes = new Map();
  if (respK) xs.forEach(m => { const v = limpaAval(m.campos[respK] || ''); if (!v || !pareceNome(v)) return; const k = String(m.data || '').slice(0, 7); if (!respMes.has(k)) respMes.set(k, new Set()); respMes.get(k).add(v); });
  // supervisores de cada mês pelo BD daquele mês (quem tinha equipe; e o BD ADM do mês, se foi guardado)
  const supsMesC = new Map();
  const supsDoMes = mes => { if (supsMesC.has(mes)) return supsMesC.get(mes); const bd = bdExatoDoMes(mes); const r = bd ? [...new Set(bd.itens.filter(c => c.status !== 'Desligado').map(c => c.supervisor).filter(Boolean).concat((bd.gestao || []).filter(g => /supervis/i.test(g.cargo || '') && !/deslig/i.test(g.status || '')).map(g => g.nome)))] : null; supsMesC.set(mes, r); return r; };
  const papelMan = papeisManuais(), papelFx = papeisFaixa(), manC = new Map();
  const manualDe = (mes, a) => { const k = mes + '|' + limpaAval(a); if (manC.has(k)) return manC.get(k); const pm = papelMan[mes] || {}; const e = Object.entries(pm).find(([n]) => casaPessoa(a, { nome: n })); let t = e ? e[1] : '';
    // faixa: "foi monitora até setembro" / "supervisora a partir de outubro"
    if (!t) { const f = papelFx.filter(x => casaPessoa(a, { nome: x.nome }) && (x.ate ? mes <= x.ate : mes >= x.de)).sort((x, y) => String(y.ate || y.de).localeCompare(String(x.ate || x.de)))[0]; if (f) t = f.papel; }
    manC.set(k, t); return t; };
  const tipoDe = m => {
    // 0) papel definido à mão para a pessoa naquele mês; 1) a coluna "Monitoria" da própria linha; 2) o papel da pessoa naquele mês na base;
    // 3) o BD daquele mês (tinha equipe = supervisor); 4) citado como monitor responsável no mês; 5) o cargo atual no BD ADM / BD
    const a = m.avaliador, mes = String(m.data || '').slice(0, 7);
    if (a && String(a).trim()) { const t = manualDe(mes, a); if (t) return t; }
    // o BD do mês (ou a linha do tempo dos BDs) manda: quem não era supervisor naquele mês avaliava como monitor
    if (a && String(a).trim() && pareceNome(limpaAval(a))) { const t = papelBD(mes, a); if (t) return t;
      // sem BD que responda: se a base do mês tem supervisores e a pessoa não é supervisora de nenhum consultor, era monitora
    }
    if (tipoK) { const v = norm(m.campos[tipoK] || ''); if (v) return v.includes('supervis') ? 'Supervisor' : 'Monitor'; }
    if (!a || !String(a).trim()) return '';
    const o = papelMes.get(mes + '|' + limpaAval(a)); if (o && (o.S || o.M)) return o.S > o.M ? 'Supervisor' : 'Monitor';
    const sm = supsDoMes(mes); if (sm && sm.some(n => casaPessoa(a, { nome: n }))) return 'Supervisor';
    const rs = respMes.get(mes); if (rs && [...rs].some(r => r === limpaAval(a) || mesmoNome(r, limpaAval(a)))) return 'Monitor';
    const atual = pessoaTipo(a);
    // hoje é supervisor, mas no BD daquele mês não tinha equipe: naquele mês avaliava como monitor

    return atual || 'Monitor';
  };
  const fbDe = m => { const fx = fbDaMonitoria(m); if (fx) return true; if (!fbK) return null; const v = m.campos[fbK]; if (v === undefined || v === null || v === '') return false; const c = confDe(v); return c === undefined ? true : c === null ? null : c > 0; };
  const fbN = m => { const fx = fbDaMonitoria(m); if (fx) return fx.length; if (!fbK) return 0; const v = m.campos[fbK]; if (typeof v === 'number') return v; return fbDe(m) ? 1 : 0; };
  // célula válida: nome de operação (Admissão/Serviços…); e-mail, número ou nome de pessoa em linha torta da base não vira operação
  const opDe = m => { const v = prodK && m.campos[prodK]; const t = norm(String(v || '')); return v && !/@|\d{3,}/.test(t) && /admiss|servic|capta|perman|receptivo|pos ?venda|retenc/.test(t) ? v : ''; };
  // coluna "Meta" da base de monitorias: número da monitoria do consultor no mês (1ª, 2ª… = semana). O maior número que a pessoa
  // lança no mês é o multiplicador dela (ex.: supervisor vai até 4 = uma por semana; monitor até 2)
  const metaK = ks.find(k => /^meta\b|^n.? ?da monitoria|^semana$/.test(norm(k)) && [...chaves[k].keys()].filter(v => /\d/.test(String(v))).length >= Math.max(1, chaves[k].size * .6) && chaves[k].size <= 12);
  const metaN = m => { if (!metaK) return null; const v = m.campos[metaK]; if (v === null || v === undefined || v === '') return null; const x = typeof v === 'number' ? v : +((String(v).match(/\d+/) || [])[0]); return isFinite(x) && x >= 1 && x <= 8 ? Math.round(x) : null; };
  return { tipoK, prodK, respK, fbK, pecK, pecCols, notaPec, falha, conf, tipoDe, fbDe, fbN, opDe, metaK, metaN, supsBD, quadro: q };
}
// no máximo uma letra a mais, a menos ou trocada
function dist1(a, b) { if (a === b) return true; if (Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, d = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++d > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } } return d + (a.length - i) + (b.length - j) <= 1; }
// "Kelly" / "KELLY DOS SANTOS" / "Kelly Santos" são a mesma pessoa
const memoNome = new Map();
function mesmoNome(a, b) { const k = a + '\u0001' + b; let r = memoNome.get(k); if (r === undefined) { if (memoNome.size > 50000) memoNome.clear(); r = mesmoNomeCalc(a, b); memoNome.set(k, r); } return r; }
function mesmoNomeCalc(a, b) {
  const x = norm(a).split(' ').filter(t => t.length > 1 && !['de', 'da', 'do', 'dos', 'das', 'e'].includes(t)), y = norm(b).split(' ').filter(t => t.length > 1 && !['de', 'da', 'do', 'dos', 'das', 'e'].includes(t));
  if (!x.length || !y.length) return false;
  if (x[0] !== y[0]) {
    // grafia diferente do primeiro nome (Michele/Michelle, Debora/Débora já some no norm): aceita 1 letra de diferença
    // desde que outro nome também bata (evita juntar pessoas diferentes)
    if (!(x[0].length >= 4 && y[0].length >= 4 && dist1(x[0], y[0]) && (x.length === 1 || y.length === 1 || x.slice(1).some(t => t.length > 2 && y.slice(1).includes(t))))) return false;
    return true;
  }
  if (x.length === 1 || y.length === 1) return true;
  return x[x.length - 1] === y[y.length - 1] || y.includes(x[x.length - 1]) || x.includes(y[y.length - 1]);
}
const media_ = xs => { const v = xs.filter(x => x !== null && x !== undefined && isFinite(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const curto = n => { const p = String(n || '—').split(' '); return p.length > 1 ? p[0] + ' ' + p[p.length - 1][0] + '.' : p[0]; };
const tituloNome = COMUM.tit;
const iniciais = n => String(n || '?').split(' ').filter(Boolean).map(p => p[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('').toUpperCase();
const corNota = n => n === null || n === undefined ? '#8a96a8' : n >= 95 ? '#0f8a4c' : n >= 85 ? '#2a78d6' : n >= 70 ? '#c98700' : '#d03b3b'; // verde só para nota de excelência (≥95); na meta = azul

/* ---------- metas (quantidade de monitorias por consultor no mês) ---------- */
const DEF_METAS = { n: {}, red: {}, op: {}, qtd: {}, extra: [], fora: [], nota: META, totSup: null, totMon: null };
// como na planilha META: supervisor = Qtd × 4 − redução; monitor = Qtd × 2 − redução (o número é ajustável por pessoa)
const PADRAO_N = { sup: 4, mon: 2 };
/* metas por mês: cada mês guarda as suas (multiplicador, redução, Qtd, operação, exclusões, totais).
   Mês sem metas próprias usa as do último mês anterior que tiver; sem nenhum, as antigas (de antes de existir por mês). */
function metasDoMes(mes) {
  const base = ((ler(KEY_DES, {}) || {}).metasMon) || {}, pm = base.porMes || {};
  const legado = Object.assign({}, base); delete legado.porMes; delete legado.resp;
  let de = '', esc_ = legado;
  if (mes && pm[mes]) { de = mes; esc_ = pm[mes]; }
  else { const ks = Object.keys(pm).filter(k => !mes || k < mes).sort(); if (ks.length) { de = ks[ks.length - 1]; esc_ = pm[de]; }
    else if (mes) {
      // metas antigas (de antes de existir meta por mês) foram feitas para o quadro atual: não valem para meses passados.
      // Mês anterior ao primeiro mês com metas próprias (ou ao BD atual) usa o padrão (×4 supervisor, ×2 monitor)
      const q = ler('inovacao_treinamento_quadro_v1', {}) || {}, prim = Object.keys(pm).sort()[0] || q.periodo || '';
      if (prim && mes < prim) esc_ = { nota: legado.nota };
    } }
  return Object.assign({}, DEF_METAS, JSON.parse(JSON.stringify(esc_ || {})), { resp: base.resp || {}, _de: de, _mes: mes });
}
const metasMon = () => metasDoMes(est.mes);
// consultores ativos do BD do mês consultado (o BD daquele mês; sem ele, o último anterior; sem nenhum, o BD atual)
function bdItensDoMes(mes) {
  const q = ler('inovacao_treinamento_quadro_v1', {}) || {}, bds = Object.values(q.bds || {}).filter(b => b && b.periodo && Array.isArray(b.itens)).sort((a, b) => a.periodo.localeCompare(b.periodo) || String(a.em || '').localeCompare(String(b.em || '')));
  const ok = bds.filter(b => !mes || b.periodo <= mes), bd = ok.length ? ok[ok.length - 1] : null;
  return bd ? bd.itens : (q.itens || []);
}
function operacaoBD(c) {
  // operação do consultor no BD: Captação → Admissão, Permanência → Serviços; IES UVA/Unijorge
  const o = norm(c.operacao || c.grupo || ''), i = norm(c.ies || '');
  const a = o.includes('capta') || o.includes('admiss') ? 'Admissão' : o.includes('perman') || o.includes('servic') ? 'Serviços' : '';
  const b = i.includes('uva') ? 'UVA' : i.includes('unijorge') || i === 'uj' ? 'UJ' : '';
  return a && b ? `${a} ${b}` : '';
}
const chaveOp = COMUM.memo(s => norm(s).replace(/[^a-z0-9]+/g, ' ').replace(/\bunijorge\b/g, 'uj').trim());
// a coluna de avaliador pode ter nome, e-mail, login ou matrícula
const limpaAval = COMUM.memo(t => norm(String(t || '')).replace(/@.*$/, '').replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim());
function casaPessoa(txt, p) {
  const t = limpaAval(txt); if (!t) return false;
  if (p.mat && t === norm(String(p.mat))) return true;
  if (p.login && t === limpaAval(p.login)) return true;
  if (/^\d+$/.test(t)) return false;
  return mesmoNome(t, p.nome);
}
const pareceNome = t => { const x = String(t || '').trim(); return /^[A-Za-zÀ-ú]+( [A-Za-zÀ-ú]+){1,6}$/.test(x) && !/^(gravacao|lado a lado|redes sociais|ligacao|audio|whatsapp)$/i.test(norm(x)); };
/* monitor responsável por célula (Admissão UJ, Serviços Uva…), mês a mês:
   o que for definido num mês vale dali para a frente, até ser trocado de novo; os meses anteriores não mudam */
function respCelula(mt, mes, cel, doMes, P) {
  const k = chaveOp(cel), r = mt.resp || {};
  const ms = Object.keys(r).filter(m => m <= mes && r[m] && Object.prototype.hasOwnProperty.call(r[m], k)).sort();
  if (ms.length && r[ms[ms.length - 1]][k] && r[ms[ms.length - 1]][k] !== '*auto') { const m = ms[ms.length - 1]; return { nome: r[m][k], de: m, auto: false }; }
  // automático: quem mais monitorou a célula no mês (só monitor)
  const c = {}; (doMes || []).filter(m => m._t === 'Monitor' && chaveOp(P.opDe(m) || '') === k && m.avaliador).forEach(m => { const n = tituloNome(limpaAval(m.avaliador)); c[n] = (c[n] || 0) + 1; });
  const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
  return top ? { nome: top[0], auto: true } : null;
}
/* com filtro de supervisor ou consultor, as metas acompanham: Qtd passa a ser só os consultores filtrados
   (meta = Qtd filtrada × monitorias por consultor − redução proporcional) e as feitas são só as do filtro */
function metasDoFiltro(M) {
  const q = norm(est.q || '').trim(); if (!est.sup && !q) return M;
  let C = M.vig.slice();
  if (est.sup) C = C.filter(c => c.supervisor && (norm(c.supervisor) === norm(est.sup) || mesmoNome(c.supervisor, est.sup)));
  if (q) {
    // consultor exato (nome completo, matrícula, login) ou palavras que começam cada parte do nome
    const um = A.identificarConsultor ? A.identificarConsultor(est.q.trim()) : null;
    const pp = q.split(/\s+/); const x = um ? C.filter(c => norm(c.nome) === norm(um.nome)) : C.filter(c => { const ts = norm([c.nome, c.mat, c.login].join(' ')).split(/\s+/); return pp.every(w => ts.some(t => t === w || (w.length > 2 && t.startsWith(w)))); });
    C = x.length ? x : (est.sup ? C : null);
  }
  // as feitas já vêm só do filtro: as metas são montadas com as monitorias filtradas
  const ajusta = (l, qtdF) => { const red = l.qtd ? Math.round((l.red || 0) * qtdF / l.qtd) : 0; return { ...l, qtd: qtdF, red, meta: l.n ? Math.max(0, qtdF * l.n - red) : 0 }; };
  let sup, mon;
  if (C) {
    const nomesC = new Set(C.map(c => norm(c.nome)));
    sup = M.linhasSup.map(l => ajusta(l, (l.eq || []).filter(c => nomesC.has(norm(c.nome))).length)).filter(l => l.qtd || l.feitas);
    mon = M.linhasMon.map(l => ajusta(l, C.filter(c => chaveOp(M.opDeCons(c) || '') === chaveOp(l.op || '')).length)).filter(l => l.qtd || l.feitas);
  } else {
    // a busca é por um avaliador: ficam só as linhas dele
    sup = M.linhasSup.filter(l => casaPessoa(est.q, l) || l.feitas); mon = M.linhasMon.filter(l => casaPessoa(est.q, l) || l.feitas);
  }
  return { ...M, linhasSup: sup, linhasMon: mon, filtrado: true, consFiltro: C ? C.length : null };
}
let M_opM = null;
function montarMetas(P, doMes, todasMon) {
  const mt = metasMon(), q = P.quadro;
  const gest = ((ler('inovacao_treinamento_gestao_v1', {}) || {}).itens || q.gestao || []).filter(g => !/deslig/i.test(g.status || ''));
  // consultores ativos no mês: o BD daquele mês (ou o último anterior). Mês sem BD importado (ex.: janeiro):
  // os consultores monitorados no próprio mês, com o supervisor que a base registrou
  const bdRef = bdDoMes(est.mes);
  const vig = bdRef ? bdRef.itens.filter(c => c.status !== 'Desligado' && !c.supForaQuadro) : (() => { const mp = new Map(); todasMon.forEach(m => { if (String(m.data || '').slice(0, 7) !== est.mes || !m.nome) return; const k = norm(m.nome); const sp = m.supervisor && papelBD(est.mes, m.supervisor) === 'Monitor' ? '' : m.supervisor || ''; if (!mp.has(k)) mp.set(k, { nome: m.nome, mat: m.matricula, supervisor: sp, status: 'Ativo', daBase: true }); else if (!mp.get(k).supervisor && sp) mp.get(k).supervisor = sp; }); return [...mp.values()]; })();
  const qtdOrigem = bdRef ? (bdRef.periodo === est.mes ? 'BD de ' + mesTxt(est.mes) : 'BD de ' + mesTxt(bdRef.periodo) + ' (último antes deste mês)') : 'consultores monitorados no mês (não há BD importado até ' + mesTxt(est.mes) + ')';
  // operação de cada consultor: a mais frequente na base de qualidade; sem monitoria, a do BD
  const opCons = {}; todasMon.forEach(m => { const o = P.opDe(m); if (!o) return; const k = norm(m.nome); const c = opCons[k] = opCons[k] || {}; c[o] = (c[o] || 0) + 1; });
  const opDeCons = c => { const x = opCons[norm(c.nome)]; if (x) return Object.entries(x).sort((a, b) => b[1] - a[1])[0][0]; return operacaoBD(c); };
  // célula da monitoria: a da base; se vier vazia, a do consultor no BD (Captação/Permanência + IES)
  const bdNome = new Map(); (q.itens || []).concat(q.saidas || []).forEach(c => { if (c && c.nome) bdNome.set(norm(c.nome), c); if (c && c.mat) bdNome.set('m:' + c.mat, c); });
  const opM = m => P.opDe(m) || (() => { const c = bdNome.get('m:' + m.matricula) || bdNome.get(norm(m.nome)); return c ? operacaoBD(c) : ''; })();
  const opsNome = {}; todasMon.forEach(m => { const o = P.opDe(m); if (o) opsNome[chaveOp(o)] = opsNome[chaveOp(o)] || o; });
  const consPorOp = {}; vig.forEach(c => { const o = opDeCons(c); if (o) { const k = chaveOp(o); opsNome[k] = opsNome[k] || o; consPorOp[k] = (consPorOp[k] || 0) + 1; } });
  // supervisores e monitores: BD ADM (cargo); sem BD ADM, o que aparece na base
  let supsP = gest.filter(g => /supervis/i.test(g.cargo || '')).map(g => ({ nome: g.nome, login: g.login, mat: g.mat, ies: g.ies, grupo: g.grupo }));
  if (!supsP.length) supsP = [...new Set(vig.map(c => c.supervisor).filter(supValido))].map(n => ({ nome: n }));
  // nome de equipe/setor no BD ADM (ex.: "Qualidade Unijorge e UVA") não é pessoa
  const naoPessoa = n => /qualidade|unijorge|\buva\b|\buj\b|equipe|setor|geral|time /i.test(n || '');
  let monsP = gest.filter(g => /monitor|qualidade|auditor/i.test(g.cargo || '') && !/supervis|coorden|gerent/i.test(g.cargo || '') && !naoPessoa(g.nome)).map(g => ({ nome: g.nome, login: g.login, mat: g.mat }));
  if (!monsP.length) { const vistos = new Map(); todasMon.filter(m => m._t === 'Monitor' && pareceNome(m.avaliador) && !supsP.some(s => casaPessoa(m.avaliador, s))).forEach(m => { const k = limpaAval(m.avaliador); if (!vistos.has(k)) vistos.set(k, { nome: tituloNome(m.avaliador) }); }); monsP = [...vistos.values()]; }
  // supervisores com equipe no BD do mês que não estão no BD ADM atual (ex.: quem saiu depois); nomes repetidos em formatos diferentes viram um só
  vig.forEach(c => { const n = baseSup(c.supervisor); if (n && supValido(n) && !naoPessoa(n) && !supsP.some(p => mesmoNome(baseSup(p.nome), n))) supsP.push({ nome: n }); });
  { const u = []; supsP.forEach(p => { if (!u.some(x => mesmoNome(baseSup(x.nome), baseSup(p.nome)))) u.push(p); }); supsP = u; }
  // papel no mês consultado pelo que a pessoa lançou na base: quem era monitor naquele mês fica em monitores, mesmo que hoje seja supervisor
  const papelNoMes = p => { let s = 0, mo = 0; doMes.forEach(m => { if (m.avaliador && casaPessoa(m.avaliador, p)) { if (m._t === 'Supervisor') s++; else if (m._t === 'Monitor') mo++; } }); return !(s + mo) ? '' : s > mo ? 'Supervisor' : 'Monitor'; };
  const supsPap = supsP.map(p => [p, papelNoMes(p)]), monsPap = monsP.map(p => [p, papelNoMes(p)]);
  supsP = supsPap.filter(([, r]) => r !== 'Monitor').map(([p]) => p).concat(monsPap.filter(([, r]) => r === 'Supervisor').map(([p]) => p));
  monsP = monsPap.filter(([, r]) => r !== 'Supervisor').map(([p]) => p).concat(supsPap.filter(([, r]) => r === 'Monitor').map(([p]) => p));
  // quem avaliou no mês e não está no BD ADM (ex.: monitor que saiu da empresa): entra pelo papel da base
  { const vistos = new Map(); doMes.forEach(m => { if (!pareceNome(m.avaliador) || (m._t !== 'Monitor' && m._t !== 'Supervisor')) return; if (supsP.some(p => casaPessoa(m.avaliador, p)) || monsP.some(p => casaPessoa(m.avaliador, p))) return; const k = limpaAval(m.avaliador); const o = vistos.get(k) || { nome: tituloNome(k), S: 0, M: 0 }; if (m._t === 'Supervisor') o.S++; else o.M++; vistos.set(k, o); });
    vistos.forEach(o => { if (naoPessoa(o.nome)) return; (o.S > o.M ? supsP : monsP).push({ nome: o.nome, daBase: true }); }); }
  // monitores do mês = quem lançou monitorias como MONITOR naquele mês (histórico real da base), nunca o quadro de hoje.
  // O BD ADM / cadastro só serve para reconhecer o nome. Quem foi monitor em setembro aparece em setembro, mesmo sendo supervisor hoje.
  { const cad = monsP.concat(supsP), mes_ = new Map();
    doMes.forEach(m => { if (m._t !== 'Monitor' || !pareceNome(limpaAval(m.avaliador)) && !cad.some(p => casaPessoa(m.avaliador, p))) return; const p = cad.find(x => casaPessoa(m.avaliador, x)) || { nome: tituloNome(limpaAval(m.avaliador)), daBase: true }; if (naoPessoa(p.nome)) return; const k = [...mes_.keys()].find(n => mesmoNome(n, p.nome)) || p.nome; if (!mes_.has(k)) mes_.set(k, p); });
    monsP = [...mes_.values()];
    // quem foi monitor neste mês não entra como supervisor neste mês (a não ser que também tenha lançado como supervisor e com mais monitorias)
    supsP = supsP.filter(p => papelBD(est.mes, p.nome) !== 'Monitor' && (!monsP.some(x => mesmoNome(x.nome, p.nome)) || papelNoMes(p) === 'Supervisor'));
    monsP = monsP.filter(p => !supsP.some(x => mesmoNome(x.nome, p.nome))); }
  // monitor acrescentado à mão só vale no mês em que foi salvo
  if (mt._de === est.mes) (mt.extra || []).forEach(x => { if (!monsP.some(p => mesmoNome(p.nome, x.nome))) monsP.push({ nome: x.nome, manual: true, opManual: x.op }); });
  // pessoas excluídas da tela de metas (continuam na base; só saem das metas e do dashboard)
  const fora = new Set(mt.fora || []);
  supsP = supsP.filter(p => !fora.has('sup:' + norm(p.nome)));
  monsP = monsP.filter(p => !fora.has('mon:' + norm(p.nome)));
  const dele = (p, xs) => xs.filter(m => casaPessoa(m.avaliador, p));
  // multiplicador pela coluna Meta da base: o maior número lançado pela pessoa no mês; vale o que foi salvo à mão para este mês
  const nDaBase = xs => { const v = xs.map(m => P.metaN(m)).filter(x => x); return v.length ? Math.max(...v) : null; };
  const nFinal = (k, nBase, padrao, nPl) => { const own = mt._de === est.mes, set = (mt.n || {})[k]; return own && set != null ? set : nBase ?? nPl ?? set ?? padrao; };
  // como no Dash Qualidade: meta de supervisor conta só monitorias do tipo Supervisor e a de monitor só as do tipo Monitor
  // (linhas com a coluna Monitoria vazia ficam fora, como na planilha)
  // como na tabela dinâmica do Dash Qualidade (Nome × Célula): conta todas as monitorias lançadas pela pessoa, sem filtrar o tipo
  const doTipo = xs => xs;
  let linhasSup = supsP.map(p => {
    const eq = vig.filter(c => c.supervisor && (norm(c.supervisor) === norm(p.nome) || mesmoNome(c.supervisor, p.nome)));
    const opsEq = {}; eq.forEach(c => { const o = opDeCons(c); if (o) opsEq[o] = (opsEq[o] || 0) + 1; });
    // operação do supervisor: a da equipe no BD; sem equipe, a célula onde ele mais monitorou (como na planilha)
    const celsDele = {}; dele(p, todasMon).forEach(m => { const o = opM(m); if (o) celsDele[o] = (celsDele[o] || 0) + 1; });
    const k = 'sup:' + norm(p.nome), opAuto = Object.entries(opsEq).sort((a, b) => b[1] - a[1])[0]?.[0] || Object.entries(celsDele).sort((a, b) => b[1] - a[1])[0]?.[0] || operacaoBD(p), op = (mt.op || {})[k] || opAuto;
    const nSet = (mt.n || {})[k], nBase = nDaBase(dele(p, doMes)), n = nFinal(k, nBase, PADRAO_N.sup, nDaPlanilha('sup', p.nome, '', est.mes)), red = (mt.red || {})[k] || 0, qtdBD = eq.length, qtd = (mt.qtd || {})[k] ?? qtdBD, meta = n ? Math.max(0, qtd * n - red) : 0;
    const minhas = doTipo(dele(p, doMes), 'Supervisor'), daEquipe = doMes.filter(m => norm(m.supervisor) === norm(p.nome) || mesmoNome(m.supervisor || '', p.nome) || eq.some(c => norm(c.nome) === norm(m.nome)));
    const consM = new Set(minhas.map(m => norm(m.nome))).size;
    return { tipo: 'sup', nBase, consM, porCons: consM ? Math.round(minhas.length / consM) : null, chave: k, nome: p.nome, op, opAuto, eq, qtd, qtdBD, n, nPadrao: nSet === undefined || nSet === null, red, meta, feitas: minhas.length, fb: minhas.reduce((a, m) => a + (m._fbN || 0), 0), notaDada: media_(minhas.map(m => m.nota)), mediaEquipe: media_(daEquipe.map(m => m.nota)), equipe: daEquipe };
  }).filter(l => bdRef ? l.qtdBD || l.feitas || (mt._de === est.mes && (mt.qtd || {})[l.chave] != null) : l.feitas).sort((a, b) => cmpTxt(a.op || 'zz', b.op || 'zz') || cmpTxt(a.nome, b.nome));
  // férias: pelo BD do mês (status no BD ADM ou aba de férias). Supervisor de férias fica sem meta
  { const bdM = bdDoMes(est.mes), gestM = bdM && bdM.gestao && bdM.gestao.length ? bdM.gestao : (!q.periodo || q.periodo <= est.mes ? gest : []);
    const ferM = bdM && bdM.periodo === est.mes ? bdM.ferias || [] : [];
    const gDe = n => gestM.find(g => mesmoNome(g.nome, baseSup(n)));
    linhasSup.forEach(l => { const g = gDe(l.nome); l.ferias = !!(g && /ferias|afast|licen/.test(norm(g.status || ''))) || ferM.some(f => mesmoNome(f.nome, baseSup(l.nome)) && feriasNoMes(f, est.mes)); });
    // a equipe de quem está de férias é a que o BD do mês define: os consultores já vêm com o supervisor que assumiu.
    // O supervisor de férias só fica sem meta (se ainda tiver consultores no BD, avisa)
    linhasSup.filter(l => l.ferias).forEach(l => { l.n = 0; l.meta = 0; });
    // "KELLY DOS SANTOS - TARDE" no BD: Kelly cobre a equipe da tarde; quem tinha essa equipe no BD anterior é o substituído
    const cobs = bdRef && A.coberturasBD ? A.coberturasBD(est.mes) : [];
    linhasSup.forEach(l => { const c = cobs.filter(x => mesmoNome(baseSup(x.sup), baseSup(l.nome))); if (c.length) l.cobre = c; const por = cobs.find(x => x.substituido && mesmoNome(baseSup(x.substituido), baseSup(l.nome))); if (por) l.cobertoPor = por; });
  }
  // metas antigas (de antes de existir meta por mês) valem para todos os meses: num mês passado, monitor acrescentado à mão
  // que não monitorou nada naquele mês não entra (ex.: quem só chegou depois)
  const herdaAntigo = !mt._de && est.mes < hoje().slice(0, 7);
  let linhasMon = [];
  monsP.forEach(p => {
    // células do mês em que a pessoa monitorou (mais as acrescentadas à mão); célula sem monitoria no mês não vira linha
    const todasDele = dele(p, doMes), porOp = {};
    todasDele.forEach(m => { const o = opM(m); if (o) porOp[chaveOp(o)] = porOp[chaveOp(o)] || o; });
    // operações acrescentadas à mão para este monitor (ex.: Brenda em Admissão UJ e Admissão Uva)
    (mt._de === est.mes ? mt.extra || [] : []).filter(x => x.op && mesmoNome(x.nome, p.nome)).forEach(x => { porOp[chaveOp(x.op)] = porOp[chaveOp(x.op)] || x.op; });
    if (p.opManual) porOp[chaveOp(p.opManual)] = porOp[chaveOp(p.opManual)] || p.opManual;
    if ((herdaAntigo || mt._de !== est.mes) && !todasDele.length && !(mt.extra || []).some(x => mesmoNome(x.nome, p.nome) && mt._de === est.mes)) return; // só quem estava ativo (monitorou) no mês
    const ops = Object.values(porOp); if (!ops.length && p.manual) ops.push('');
    ops.forEach(o => {
      const k = 'mon:' + norm(p.nome) + '|' + chaveOp(o); if (fora.has(k)) return;
      if (herdaAntigo && o && !todasDele.some(m => chaveOp(opM(m)) === chaveOp(o))) return;
      const opEf = o || (mt.op || {})[k] || ''; // a célula das monitorias manda; a digitada só vale para linha sem célula
      const nSet = (mt.n || {})[k], nBase = nDaBase(dele(p, doMes).filter(m => !o || chaveOp(opM(m)) === chaveOp(o))), n = nFinal(k, nBase, PADRAO_N.mon, nDaPlanilha('mon', p.nome, o, est.mes)), red = (mt.red || {})[k] || 0, qtdBD = opEf ? consPorOp[chaveOp(opEf)] || 0 : 0, qtd = (mt.qtd || {})[k] ?? qtdBD, meta = n ? Math.max(0, qtd * n - red) : 0;
      const minhas = doTipo(dele(p, doMes), 'Monitor').filter(m => !o || chaveOp(opM(m)) === chaveOp(o));
      const consM = new Set(minhas.map(m => norm(m.nome))).size;
      linhasMon.push({ tipo: 'mon', nBase, consM, porCons: consM ? Math.round(minhas.length / consM) : null, chave: k, nome: p.nome, op: opEf, opAuto: o, manual: !!p.manual, qtd, qtdBD, n, nPadrao: nSet === undefined || nSet === null, red, meta, feitas: minhas.length, fb: minhas.reduce((a, m) => a + (m._fbN || 0), 0), notaDada: media_(minhas.map(m => m.nota)), minhas });
    });
  });
  // monitor responsável da célula (definido na tela de metas) sem monitoria no mês: entra com 0 feitas
  Object.values(opsNome).forEach(cel => {
    const r = respCelula(mt, est.mes, cel, doMes, P); if (!r || r.auto) return;
    if (linhasMon.some(l => chaveOp(l.op) === chaveOp(cel) && mesmoNome(l.nome, r.nome))) return;
    const p = monsP.find(x => mesmoNome(x.nome, r.nome)); if (!p) return;
    const k = 'mon:' + norm(p.nome) + '|' + chaveOp(cel); if (fora.has(k)) return;
    const nSet = (mt.n || {})[k], n = nSet ?? PADRAO_N.mon, red = (mt.red || {})[k] || 0, qtdBD = consPorOp[chaveOp(cel)] || 0, qtd = (mt.qtd || {})[k] ?? qtdBD;
    linhasMon.push({ tipo: 'mon', chave: k, nome: p.nome, op: cel, opAuto: cel, qtd, qtdBD, n, nPadrao: nSet === undefined || nSet === null, red, meta: n ? Math.max(0, qtd * n - red) : 0, feitas: 0, fb: 0, notaDada: null, minhas: [] });
  });
  linhasMon.sort((a, b) => cmpTxt(a.op || 'zz', b.op || 'zz') || cmpTxt(a.nome, b.nome));
  // aba META importada com a base do mês: ela define quem estava ativo, a Qtd, a meta e a redução daquele mês
  // (o que for salvo em ⚙ Metas para o mesmo mês continua valendo por cima); as feitas vêm das monitorias
  const pl = metaPlanilha(est.mes), bdExato = !!bdExatoDoMes(est.mes);
  if (pl && (pl.sup.length || pl.mon.length)) {
    const own = mt._de === est.mes;
    const mk = (tipo, r) => {
      const p = { nome: r.nome }, todasP = dele(p, doMes), comCel = todasP.some(m => opM(m));
      const minhas = tipo === 'mon' && r.op && comCel ? todasP.filter(m => chaveOp(opM(m)) === chaveOp(r.op)) : todasP;
      const k = tipo === 'sup' ? 'sup:' + norm(r.nome) : 'mon:' + norm(r.nome) + '|' + chaveOp(r.op || '');
      const ant = tipo === 'sup' ? linhasSup.find(x => mesmoNome(baseSup(x.nome), r.nome)) : null;
      // supervisor com BD do mês: a Qtd é a equipe no BD daquele mês (a planilha só dá o multiplicador)
      // a aba META do dashboard é a referência do mês: Qtd e Meta dela (o BD só completa quando a planilha não traz a Qtd)
      const qtd = own && (mt.qtd || {})[k] != null ? mt.qtd[k] : r.qtd ?? (r.meta == null && ant ? ant.qtdBD : 0), red = own && (mt.red || {})[k] ? mt.red[k] : r.red || 0;
      const nSet = own ? (mt.n || {})[k] : null, n = nSet ?? (r.qtd && r.meta != null ? Math.round((r.meta + (r.red || 0)) / r.qtd) : tipo === 'sup' ? PADRAO_N.sup : PADRAO_N.mon);
      const semMeta = r.qtd == null && r.meta == null && !(own && (mt.qtd || {})[k] != null); // linha da aba META sem Qtd e sem Meta: sem meta no mês
      const meta = semMeta ? 0 : nSet != null || r.meta == null ? Math.max(0, qtd * n - red) : r.meta;
      const consM = new Set(minhas.map(m => norm(m.nome))).size, feitas = todasP.length ? minhas.length : r.feitas || 0;
      const daEquipe = tipo === 'sup' ? doMes.filter(m => mesmoNome(m.supervisor || '', r.nome) || (ant && ant.eq.some(c => norm(c.nome) === norm(m.nome)))) : [];
      return { ...(ant || {}), tipo, chave: k, nome: tituloNome(r.nome), // o nome como está na aba META do mês
        op: r.op || (own && (mt.op || {})[k]) || (ant && ant.op) || '', opAuto: r.op || (ant && ant.opAuto) || '', eq: ant ? ant.eq : [], qtd, qtdBD: qtd, n, nPadrao: nSet == null, red, meta: ant && ant.ferias ? 0 : meta,
        feitas, fb: minhas.length ? minhas.reduce((a, m) => a + (m._fbN || 0), 0) : r.fb || 0, notaDada: media_(minhas.map(m => m.nota)), mediaEquipe: tipo === 'sup' ? media_(daEquipe.map(m => m.nota)) : undefined, equipe: daEquipe, minhas, consM, porCons: consM ? Math.round(minhas.length / consM) : null, planilha: true };
    };
    const fora = new Set(mt.fora || []);
    // com o BD do mês, só fica quem era supervisor nele (tinha equipe) ou lançou monitorias como supervisor no mês
    const supCalc = linhasSup;
    linhasSup = pl.sup.map(r => mk('sup', r)).filter(l => !fora.has(l.chave)).sort((a, b) => cmpTxt(a.op || 'zz', b.op || 'zz') || cmpTxt(a.nome, b.nome));
    linhasSup.sort((a, b) => cmpTxt(a.op || 'zz', b.op || 'zz') || cmpTxt(a.nome, b.nome));
    linhasMon = pl.mon.map(r => mk('mon', r)).filter(l => !fora.has(l.chave)).sort((a, b) => cmpTxt(a.op || 'zz', b.op || 'zz') || cmpTxt(a.nome, b.nome));
  }
  // avaliadores da base que não batem com ninguém (aparecem como aviso)
  const todosP = supsP.concat(monsP), naoId = {};
  doMes.forEach(m => { if (m.avaliador && !todosP.some(p => casaPessoa(m.avaliador, p))) naoId[m.avaliador] = (naoId[m.avaliador] || 0) + 1; });
  M_opM = opM;
  // supervisor de férias que ainda tem equipe no BD: quem cobre é o supervisor da MESMA organização que assumiu a equipe
  // (na aba META a Qtd dele = equipe própria + a de quem está de férias; sem META, o único da mesma organização)
  linhasSup.filter(l => l.ferias && !l.cobertoPor && (l.eq || []).length).forEach(l => {
    const n = l.eq.length, cands = linhasSup.filter(x => x !== l && !x.ferias && chaveOp(x.op) === chaveOp(l.op));
    const x = cands.find(c => c.planilha && c.qtd - (c.eq || []).length === n) || (cands.length === 1 ? cands[0] : null);
    if (!x) return;
    l.cobertoPor = { sup: x.nome, sufixo: '', n, motivo: 'férias' };
    x.cobre = (x.cobre || []).concat({ sup: x.nome, sufixo: '', n, substituido: l.nome, motivo: 'férias' });
    if (!x.planilha && (mt.qtd || {})[x.chave] == null) { x.eq = x.eq.concat(l.eq); x.qtdBD += n; x.qtd += n; x.meta = x.n ? Math.max(0, x.qtd * x.n - x.red) : 0; }
    l.meta = 0;
  });
  return { mt, vig, qtdOrigem: pl && (pl.sup.length || pl.mon.length) ? 'aba META de ' + (pl.arquivo || 'arquivo importado') : qtdOrigem, planilha: pl || null, opDeCons, consPorOp, opM, linhasSup, linhasMon, opsNome, naoId: Object.entries(naoId).sort((a, b) => b[1] - a[1]), temADM: gest.length > 0 };
}

/* ---------- desenho ---------- */
function trilha(rot, feitas, meta, cor, ritmo) {
  const p = meta ? feitas / meta : 0;
  return `<div class="q-trilha" style="--c:${cor}"><div class="q-tr-cab"><span>${esc(rot)}</span><b>${feitas.toLocaleString('pt-BR')}<small> / ${meta ? meta.toLocaleString('pt-BR') : 'sem meta'}</small></b><em>${meta ? fmt(p * 100, 1) + '%' : '—'}</em></div>
    <div class="q-tr-barra"><i style="--w:${Math.min(100, p * 100)}%"></i>${meta && ritmo ? `<u style="left:${Math.min(100, ritmo * 100)}%" data-tip="Ritmo esperado para hoje: ${fmt(ritmo * 100, 0)}% da meta"></u>` : ''}</div>
    ${meta ? `<small class="q-tr-rod">${feitas >= meta ? '✓ meta batida' : `faltam ${(meta - feitas).toLocaleString('pt-BR')}`}${ritmo ? ` · ${p >= ritmo ? 'no ritmo' : 'abaixo do ritmo do mês'}` : ''}</small>` : '<small class="q-tr-rod">defina a quantidade de monitorias por consultor em ⚙ Metas</small>'}</div>`;
}
function halter(cats, a, b, nomes, cores) {
  // gráfico de halteres: duas notas por operação na mesma régua
  const vals = cats.flatMap((_, i) => [a[i], b[i]]).filter(v => v !== null);
  if (!vals.length) return '<p class="dica">Sem notas.</p>';
  const mn = Math.max(0, Math.floor(Math.min(...vals) / 5) * 5 - 5), mx = 100;
  const x = v => (v - mn) / (mx - mn) * 100;
  return `<div class="q-halter"><div class="q-h-esc"><span style="left:0">${mn}%</span><span style="left:50%">${(mn + mx) / 2}%</span><span style="left:100%">100%</span></div>
    ${cats.map((c, i) => { const va = a[i], vb = b[i]; const l = Math.min(x(va ?? vb), x(vb ?? va)), r = Math.max(x(va ?? vb), x(vb ?? va)); return `<div class="q-h-l"><span class="q-h-rot">${esc(c)}</span><div class="q-h-trilho"><i class="q-h-ligacao" style="left:${l}%;width:${r - l}%"></i>
      ${va !== null ? `<b class="q-h-pt" style="left:${x(va)}%;--c:${cores[0]}" data-tip="${esc(nomes[0])}: ${fmt(va, 2)}%"><em>${fmt(va, 1)}</em></b>` : ''}${vb !== null ? `<b class="q-h-pt" style="left:${x(vb)}%;--c:${cores[1]}" data-tip="${esc(nomes[1])}: ${fmt(vb, 2)}%"><em>${fmt(vb, 1)}</em></b>` : ''}</div></div>`; }).join('')}
    <div class="g-leg"><span><i style="background:${cores[0]}"></i>${esc(nomes[0])}</span><span><i style="background:${cores[1]}"></i>${esc(nomes[1])}</span></div></div>`;
}
// "ADMISSÃO - UVA", "Admissão Uva" e "admissão uva" são a mesma organização
const rotOrg = op => { const c = chaveOp(op || ''); if (!c) return '—'; const a = /admiss|capta/.test(c) ? 'Admissão' : /servic|perman/.test(c) ? 'Serviços' : ''; const i = /\buva\b/.test(c) ? 'UVA' : /\buj\b/.test(c) ? 'UJ' : ''; return a && i ? a + ' ' + i : String(op).trim(); };
function porOrganizacao(linhas, tit) {
  const o = {}; linhas.filter(l => l.meta || l.feitas).forEach(l => { const k = rotOrg(l.op); const x = o[k] = o[k] || { meta: 0, feitas: 0 }; x.meta += l.meta; x.feitas += l.feitas; });
  const tm = Object.values(o).reduce((a, x) => a + x.meta, 0), tf = Object.values(o).reduce((a, x) => a + x.feitas, 0);
  if (!Object.keys(o).length) return '';
  // ao lado da tabela, o atingimento de cada organização em barras (ocupa a largura toda do painel)
  const cor = p => p >= 1 ? '#1baf7a' : p >= .8 ? '#eda100' : '#d03b3b';
  // ao lado: outro ângulo de cada organização — cobertura dos consultores, média por consultor, nota e feedback
  const ag = {}; linhas.filter(l => l.meta || l.feitas).forEach(l => { const k = rotOrg(l.op); const x = ag[k] = ag[k] || { qtd: 0, cons: 0, feitas: 0, fb: 0, ns: 0, nn: 0, n: [] }; const q = l.ferias ? 0 : l.qtd || 0; x.qtd = l.tipo === 'sup' ? x.qtd + q : Math.max(x.qtd, q); x.cons += l.consM || 0; x.feitas += l.feitas || 0; x.fb += l.fb || 0; const nt = l.notaDada; if (nt !== null && nt !== undefined && l.feitas) { x.ns += nt * l.feitas; x.nn += l.feitas; } if (l.n) x.n.push(l.n); });
  const lin = Object.entries(ag).sort((a, b) => cmpTxt(a[0], b[0]));
  const tot = lin.reduce((t, [, x]) => ({ qtd: t.qtd + x.qtd, cons: t.cons + x.cons, feitas: t.feitas + x.feitas, fb: t.fb + x.fb, ns: t.ns + x.ns, nn: t.nn + x.nn, n: t.n.concat(x.n) }), { qtd: 0, cons: 0, feitas: 0, fb: 0, ns: 0, nn: 0, n: [] });
  const corC = p => p >= .9 ? '#2a78d6' : p >= .6 ? '#eda100' : '#d03b3b';
  const linha = (k, x, ehTot) => { const cons = Math.min(x.cons, x.qtd || x.cons), cob = x.qtd ? cons / x.qtd : null, pc = x.cons ? Math.round(x.feitas / x.cons) : null, ref = x.n.length ? Math.round(x.n.reduce((a, b) => a + b, 0) / x.n.length) : 4, nota = x.nn ? x.ns / x.nn : null, fb = x.feitas ? Math.min(1, x.fb / x.feitas) : null, B = t => ehTot ? `<b>${t}</b>` : t;
    return `<tr${ehTot ? ' class="des-tot"' : ''}><td>${B(esc(k))}</td><td><div class="q-org-c" title="${cons} de ${x.qtd || '—'} consultores monitorados"><div class="q-org-t">${cob === null ? '' : `<i style="width:${Math.min(100, cob * 100)}%;background:${corC(cob)}"></i>`}</div><b style="color:${cob === null ? 'inherit' : corC(cob)}">${cob === null ? '—' : fmt(cob * 100, 0) + '%'}</b></div></td><td class="dir"><b class="q-pc ${pc !== null && pc >= ref ? 'ok' : 'baixo'}" title="${x.feitas} monitorias em ${x.cons} consultores · referência ${ref}">${pc ?? '—'}</b></td><td class="dir">${tagNota(nota)}</td><td class="dir">${B(fb === null ? '—' : fmt(fb * 100, 0) + '%')}</td></tr>`; };
  const barras = `<table class="tabela q-org-tq"><thead><tr><th>${esc(tit)}</th><th title="Consultores monitorados no mês ÷ consultores ativos">Cobertura</th><th class="dir" title="Média de monitorias por consultor (inteiro)">Média/cons.</th><th class="dir">Nota</th><th class="dir">Feedback</th></tr></thead><tbody>${lin.map(([k, x]) => linha(k, x)).join('')}${linha('Total', tot, true)}</tbody></table>`;
  return `<div class="q-org">${barras}<table class="tabela"><thead><tr><th>${esc(tit)}</th><th class="dir">Meta</th><th class="dir">Feitas</th><th class="dir">Ating.</th></tr></thead><tbody>${Object.entries(o).sort((a, b) => cmpTxt(a[0], b[0])).map(([k, x]) => `<tr><td>${esc(k)}</td><td class="dir">${x.meta}</td><td class="dir">${x.feitas}</td><td class="dir"><b style="color:${x.meta ? (x.feitas >= x.meta ? '#1baf7a' : '#d03b3b') : 'inherit'}">${x.meta ? fmt(x.feitas / x.meta * 100, 2) + '%' : '—'}</b></td></tr>`).join('')}<tr class="des-tot"><td><b>Total</b></td><td class="dir"><b>${tm}</b></td><td class="dir"><b>${tf}</b></td><td class="dir"><b>${tm ? fmt(tf / tm * 100, 2) + '%' : '—'}</b></td></tr></tbody></table></div>`;
}
// média de monitorias por consultor (inteiro), comparada com o número por consultor da meta (normal: 4 = uma por semana)
const porConsTag = l => l.porCons === null || l.porCons === undefined ? '—' : `<b class="q-pc ${l.porCons >= (l.n || 4) ? 'ok' : 'baixo'}" title="${l.feitas} monitoria(s) em ${l.consM} consultor(es)">${l.porCons}</b>`;
function linhaMeta(l, ehSup) {
  const p = l.meta ? l.feitas / l.meta : null, ok = !l.meta || l.feitas >= l.meta;
  const nota = l.ferias ? `<small class="q-fer">férias · sem meta${l.cobertoPor ? ' · equipe com ' + esc(tituloNome(l.cobertoPor.sup).split(' ')[0]) : l.qtdBD ? ` · ainda com ${l.qtdBD} consultor(es) no BD` : ''}</small>` : l.cobre ? `<small class="q-fer cobre">${l.cobre.map(x => `cobrindo a equipe ${x.sufixo ? 'da ' + esc(x.sufixo.toLowerCase()) + ' ' : ''}${x.substituido ? 'de ' + esc(tituloNome(x.substituido).split(' ')[0]) + (x.motivo ? ' (' + esc(x.motivo) + ')' : '') : ''} · ${x.n} consultor(es)`).join(' · ')}</small>` : l.cobertoPor ? `<small class="q-fer">equipe ${l.cobertoPor.sufixo ? 'da ' + esc(l.cobertoPor.sufixo.toLowerCase()) + ' ' : ''}com ${esc(tituloNome(l.cobertoPor.sup).split(' ')[0])}${l.cobertoPor.motivo ? ' (' + esc(l.cobertoPor.motivo) + ')' : ''}</small>` : '';
  if (l.ferias) return `<tr class="q-ferias"><td><b>${esc(tituloNome(l.nome))}</b>${nota}</td><td>${esc(l.op || '—')}</td><td class="dir">${l.qtd || 0}</td><td class="dir">—</td><td class="dir"></td><td class="dir">${l.feitas || 0}</td><td class="dir">${porConsTag(l)}</td><td class="dir">${l.fb || 0}</td><td></td><td><span class="q-st fer">FÉRIAS</span></td><td class="dir">${ehSup ? tagNota(l.mediaEquipe) : tagNota(l.notaDada)}</td></tr>`;
  return `<tr><td><b>${esc(tituloNome(l.nome))}</b>${nota}</td><td>${esc(l.op || '—')}</td><td class="dir">${l.qtd || 0}</td><td class="dir">${l.meta ? `<b>${l.meta}</b>` : '—'}</td><td class="dir">${l.red || ''}</td><td class="dir">${l.feitas || 0}</td><td class="dir">${porConsTag(l)}</td><td class="dir">${l.fb || 0}</td>
    <td class="q-ent">${p === null ? '' : `<div class="q-ent-b"><i style="width:${Math.min(100, p * 100)}%;background:${p >= 1 ? '#1baf7a' : p >= .7 ? '#eda100' : '#d03b3b'}"></i></div><b>${fmt(p * 100, 2)}%</b>`}</td>
    <td><span class="q-st ${ok ? 'ok' : 'nao'}">${ok ? 'OK' : 'NÃO ENTREGOU'}</span></td><td class="dir">${ehSup ? tagNota(l.mediaEquipe) : tagNota(l.notaDada)}</td></tr>`;
}
function totMeta(ls, metaTot) {
  if (!ls.length) return '';
  const q = ls.reduce((a, l) => a + (l.ferias ? 0 : l.qtd || 0), 0), m = metaTot || ls.reduce((a, l) => a + (l.meta || 0), 0), r = ls.reduce((a, l) => a + (l.red || 0), 0), f = ls.reduce((a, l) => a + (l.feitas || 0), 0), fb = ls.reduce((a, l) => a + (l.fb || 0), 0), p = m ? f / m : null;
  return `<tr class="des-tot"><td><b>Total</b></td><td></td><td class="dir"><b>${q}</b></td><td class="dir"><b>${m || '—'}</b></td><td class="dir"><b>${r || ''}</b></td><td class="dir"><b>${f}</b></td><td class="dir"><b>${(() => { const c = ls.reduce((a, l) => a + (l.consM || 0), 0); return c ? Math.round(f / c) : '—'; })()}</b></td><td class="dir"><b>${fb}</b></td><td class="q-ent">${p === null ? '' : `<div class="q-ent-b"><i style="width:${Math.min(100, p * 100)}%;background:${p >= 1 ? '#1baf7a' : p >= .7 ? '#eda100' : '#d03b3b'}"></i></div><b>${fmt(p * 100, 2)}%</b>`}</td><td><span class="q-st ${!m || f >= m ? 'ok' : 'nao'}">${!m || f >= m ? 'OK' : 'NÃO ENTREGOU'}</span></td><td></td></tr>`;
}
const cabMeta = (t, ehSup) => `<thead><tr><th>${t}</th><th>Operação</th><th class="dir">Qtd</th><th class="dir">Meta</th><th class="dir">Redução</th><th class="dir">M. feitas</th><th class="dir" title="Média de monitorias por consultor monitorado (número inteiro). O normal é 4: uma por semana">Média/consultor</th><th class="dir">Feedback</th><th>Entrega</th><th>Status</th><th class="dir">${ehSup ? 'Média equipe' : 'Nota média'}</th></tr></thead>`;

// sugestões da busca: só os consultores do BD do mês consultado (o BD daquele mês; sem ele, o último BD anterior)
function consultoresDoMes(mes) {
  const q = ler('inovacao_treinamento_quadro_v1', {}) || {}, bds = Object.values(q.bds || {}).filter(b => b && b.periodo).sort((a, b) => a.periodo.localeCompare(b.periodo) || String(a.em || '').localeCompare(String(b.em || '')));
  const doMes = bds.filter(b => b.periodo === mes), antes = bds.filter(b => b.periodo <= mes);
  const bd = doMes.length ? doMes[doMes.length - 1] : antes.length ? antes[antes.length - 1] : null;
  // só os consultores ativos do BD do mês (mesma regra do BD: não desligado e supervisor no quadro de gestão)
  const lista = (bd ? bd.itens || [] : q.itens || []).filter(c => c && !/deslig/i.test(c.status || '') && !c.supForaQuadro);
  const vistos = new Set(); return lista.filter(c => c && c.nome && !vistos.has(norm(c.nome)) && vistos.add(norm(c.nome))).sort((a, b) => cmpTxt(a.nome, b.nome));
}
function dashboardMon(filtro, ant, mesesAsc, porMes) {
  const tudo = todas();
  const P = perfilBase(tudo);
  const marcar = xs => xs.forEach(m => { if (m._t === undefined) { m._t = P.tipoDe(m); m._fb = P.fbDe(m); m._fbN = P.fbN(m); } });
  marcar(tudo); marcar(filtro); marcar(ant);
  const M0 = montarMetas(P, filtro, tudo), M = metasDoFiltro(M0), mt = M.mt, metaN = mt.nota || META;
  M.mes = est.mes; M.doMes = filtro; M.P = P;
  // tabela Nome × Célula (pessoa reconhecida pelo BD ADM/BD; se não, o texto da base)
  const pessoasM = M0.linhasSup.map(l => ({ nome: l.nome, tipo: 'Supervisor' })).concat(M0.linhasMon.map(l => ({ nome: l.nome, tipo: 'Monitor' })));
  const quem = {}; const quemDe = a => { const k = limpaAval(a); if (k in quem) return quem[k]; const p = pessoasM.find(x => casaPessoa(a, x)); return (quem[k] = p ? { nome: tituloNome(p.nome), tipo: p.tipo } : { nome: tituloNome(limpaAval(a)), tipo: '' }); };
  const agA = {}; filtro.forEach(m => { if (!m.avaliador || !String(m.avaliador).trim()) return; const q = quemDe(m.avaliador), cel = (M0.opM ? M0.opM(m) : P.opDe(m)) || ''; const k = q.nome + '|' + chaveOp(cel); const x = agA[k] = agA[k] || { nome: q.nome, tipo: q.tipo || m._t, cel, n: 0, fb: 0, notas: [] }; x.n++; x.fb += m._fbN || 0; if (m.nota !== null && m.nota !== undefined) x.notas.push(m.nota); });
  const tabAval = Object.values(agA).map(x => ({ ...x, nota: media_(x.notas) })).sort((a, b) => cmpTxt(a.nome, b.nome) || cmpTxt(a.cel || 'zz', b.cel || 'zz'));
  // ---------- análise da qualidade ----------
  // cobertura: consultores ativos do BD (no filtro de supervisor) com pelo menos 1 monitoria no mês
  const alvoQ = est.q && A.identificarConsultor ? A.identificarConsultor(est.q.trim()) : null;
  const vigF = M0.vig.filter(c => (!est.sup || (c.supervisor && (norm(c.supervisor) === norm(est.sup) || mesmoNome(c.supervisor, est.sup)))) && (!alvoQ || norm(c.nome) === norm(alvoQ.nome)));
  const monitorados = new Set(filtro.map(m => norm(m.nome)));
  const cobertos = vigF.filter(c => monitorados.has(norm(c.nome))), semMon = vigF.filter(c => !monitorados.has(norm(c.nome))).sort((a, b) => cmpTxt(a.supervisor, b.supervisor) || cmpTxt(a.nome, b.nome));
  const porCons = {}; filtro.forEach(m => { const k = norm(m.nome); porCons[k] = (porCons[k] || 0) + 1; });
  const qtdPorCons = Object.values(porCons), mediaPorCons = qtdPorCons.length ? qtdPorCons.reduce((a, b) => a + b, 0) / qtdPorCons.length : null;
  // distribuição das notas
  const FAIXAS = [['< 70%', 0, 70], ['70–80%', 70, 80], ['80–85%', 80, 85], ['85–90%', 85, 90], ['90–95%', 90, 95], ['95–99%', 95, 99.995], ['100%', 99.995, 101]];
  const notasF = filtro.map(m => m.nota).filter(v => v !== null && v !== undefined && isFinite(v));
  const distN = FAIXAS.map(([t, a, b]) => notasF.filter(v => v >= a && v < b).length);
  // ritmo do mês: lançadas por dia (acumulado) × meta distribuída nos dias úteis
  const [ano_, mes_] = String(est.mes || '').split('-').map(Number), diasMesA = ano_ ? new Date(ano_, mes_, 0).getDate() : 30;
  const uteis = []; for (let d = 1; d <= diasMesA; d++) { const w = new Date(ano_, mes_ - 1, d).getDay(); if (w !== 0) uteis.push(d); }
  const porDia = Array(diasMesA + 1).fill(0); filtro.forEach(m => { const d = +String(m.data || '').slice(8, 10); if (d) porDia[d]++; });
  const acum = []; let s_ = 0; for (let d = 1; d <= diasMesA; d++) { s_ += porDia[d]; acum.push(s_); }
  const metaTot = (M.linhasSup.reduce((a, l) => a + l.meta, 0) + M.linhasMon.reduce((a, l) => a + l.meta, 0)) || null;
  const metaAc = metaTot ? Array.from({ length: diasMesA }, (_, i) => metaTot * uteis.filter(d => d <= i + 1).length / uteis.length) : null;
  const hojeD = new Date(), ehMesAtual = ano_ === hojeD.getFullYear() && mes_ === hojeD.getMonth() + 1, ateDia = ehMesAtual ? hojeD.getDate() : diasMesA;
  // por tipo de monitoria (Gravação, Online, Lado a lado…)
  const porCanal = {}; filtro.forEach(m => { const c = m.canal || 'Não informado'; const x = porCanal[c] = porCanal[c] || { n: 0, notas: [], fb: 0 }; x.n++; if (isFinite(m.nota)) x.notas.push(m.nota); x.fb += m._fbN || 0; });
  const canais = Object.entries(porCanal).map(([c, x]) => ({ c, n: x.n, nota: media_(x.notas), fb: x.fb })).sort((a, b) => b.n - a.n);
  // calibração: mesmo consultor avaliado por supervisor e por monitor no mês
  const calib = {}; filtro.forEach(m => { if (!isFinite(m.nota) || (m._t !== 'Supervisor' && m._t !== 'Monitor')) return; const k = norm(m.nome); const x = calib[k] = calib[k] || { sup: m.supervisor, S: [], Mo: [] }; (m._t === 'Supervisor' ? x.S : x.Mo).push(m.nota); });
  const calEq = {}; Object.values(calib).filter(x => x.S.length && x.Mo.length).forEach(x => { const k = x.sup || '—'; const e = calEq[k] = calEq[k] || { n: 0, s: [], mo: [] }; e.n++; e.s.push(media_(x.S)); e.mo.push(media_(x.Mo)); });
  const calib_ = Object.entries(calEq).map(([sup, e]) => ({ sup, n: e.n, s: media_(e.s), mo: media_(e.mo) })).map(x => ({ ...x, dif: x.s - x.mo })).sort((a, b) => Math.abs(b.dif) - Math.abs(a.dif));
  // evolução dos últimos meses
  const ult = mesesAsc.slice(-6), evo = ult.map(k => { const xs = porMes[k] || []; marcar(xs); const ns = xs.map(m => m.nota).filter(v => isFinite(v)); return { k, n: xs.length, nota: media_(ns), fb: xs.length ? xs.filter(m => (m._fbN || 0) > 0).length / xs.length * 100 : null }; });
  const respOp = o => { const r = respCelula(mt, est.mes, o, filtro, P); return r ? r.nome : ''; };
  const sup = filtro.filter(m => m._t === 'Supervisor'), mon = filtro.filter(m => m._t === 'Monitor');
  const notas = filtro.map(m => m.nota), md = media_(notas), mdAnt = media_(ant.map(m => m.nota));
  // atingimento como na planilha META: feitas das pessoas listadas ÷ meta (o total pode ser digitado à mão)
  // como no Dash Qualidade: atingimento de supervisores e monitores = feitas ÷ soma das metas da tabela; geral = todas as monitorias ÷ META GERAL
  const ptot = (M0.planilha && M0.planilha.tot) || {};
  const metaSup = (!M.filtrado && +mt.totSup) || M.linhasSup.reduce((a, l) => a + l.meta, 0), metaMon = (!M.filtrado && +mt.totMon) || M.linhasMon.reduce((a, l) => a + l.meta, 0);
  const metaGeral = (!M.filtrado && (ptot.geral || (ptot.sup || ptot.mon ? (ptot.sup || metaSup) + (ptot.mon || metaMon) : 0))) || metaSup + metaMon;
  const feitasSup = M.linhasSup.reduce((a, l) => a + l.feitas, 0), feitasMon = M.linhasMon.reduce((a, l) => a + l.feitas, 0);
  const hojeISO = hoje(), mesSel = (filtro[0] || {}).data ? filtro[0].data.slice(0, 7) : hojeISO.slice(0, 7);
  const diasMes = new Date(+mesSel.slice(0, 4), +mesSel.slice(5, 7), 0).getDate();
  const ritmo = mesSel === hojeISO.slice(0, 7) ? +hojeISO.slice(8, 10) / diasMes : mesSel < hojeISO.slice(0, 7) ? 1 : 0;
  const ultima = filtro.reduce((a, m) => m.data > a ? m.data : a, '');
  const lotes = (ler(KEY, []) || []).filter(x => x.tipo === 'lote'); const impEm = lotes.reduce((a, x) => (x.importadoEm || '') > a ? x.importadoEm : a, '');
  const fbs = filtro.filter(m => m._fb !== null), fbOk = fbs.filter(m => m._fb).length;
  const consAval = new Set(filtro.map(m => norm(m.nome))).size;
  // operações
  const ops = [...new Set(tudo.map(m => P.opDe(m)).filter(Boolean).map(rotOrg))].sort(cmpTxt); // grafias diferentes da mesma célula viram um cartão só
  const ano = mesSel.slice(0, 4);
  const opCard = o => {
    const xs = filtro.filter(m => rotOrg(P.opDe(m)) === o);
    const ns = media_(xs.filter(m => m._t === 'Supervisor').map(m => m.nota)), nm = media_(xs.filter(m => m._t === 'Monitor').map(m => m.nota));
    const serie = mesesAsc.map(k => media_((porMes[k] || []).filter(m => rotOrg(P.opDe(m)) === o).map(m => m.nota)));
    const notaAno = media_(tudo.filter(m => rotOrg(P.opDe(m)) === o && (m.data || '').startsWith(ano)).map(m => m.nota));
    const tri = mesesAsc.slice(-3);
    return `<div class="q-op"><div class="q-op-cab"><b>${esc(o)}${respOp(o) ? `<small class="q-op-resp">${G.ic('headset', '')} ${esc(respOp(o))}</small>` : ''}</b><span class="q-op-ano" style="--c:${corNota(notaAno)}" title="Nota média de qualidade de todas as monitorias de ${ano} nesta operação"><small>Nota de qualidade ${ano}</small>${notaAno === null ? '—' : fmt(notaAno, 1) + '%'}</span></div>
      <div class="q-op-num"><div><small>Mês</small><b style="color:${corNota(media_(xs.map(m => m.nota)))}">${xs.length ? fmt(media_(xs.map(m => m.nota)), 1) + '%' : '—'}</b><em>${xs.length} monitoria(s)</em></div><div>${DB.spark(serie, '#2a78d6')}<em>últimos ${serie.filter(v => v !== null).length} meses</em></div></div>
      <table class="q-tri"><thead><tr><th></th>${tri.map(k => `<th>${mesTxt(k)}</th>`).join('')}</tr></thead><tbody>${[['Supervisor', 'Supervisor'], ['Monitor', 'Monitor']].map(([t, r]) => `<tr><td>${r}</td>${tri.map(k => { const v = media_((porMes[k] || []).filter(m => rotOrg(P.opDe(m)) === o && m._t === t).map(m => m.nota)); return `<td><span style="--c:${v === null ? '#8a96a8' : corNota(v)}" class="q-cel${v === null ? ' q-cel-sem' : ''}" title="${v === null ? `Nenhuma monitoria de ${t.toLowerCase()} nesta célula em ${mesTxt(k)}` : `Nota média das monitorias de ${t.toLowerCase()} em ${mesTxt(k)}`}">${v === null ? 'sem' : fmt(v, 1)}</span></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
  };
  // falhas (ofensores)
  // ofensores: itens de falha (1 = aconteceu) agrupados no PEC, filtrando quem avaliou
  const ofT = est.ofT || 'todos', baseOf = filtro.filter(m => ofT === 'todos' || m._t === ofT);
  const falhas = P.falha.map(k => { const xs = baseOf.filter(m => (m.crit || {})[k] !== undefined); const oc = xs.filter(m => m.crit[k] >= .5); return { k, pec: pecDoItem(k) || 'Outros', n: xs.length, oc }; }).filter(f => f.oc.length).sort((a, b) => b.oc.length - a.oc.length);
  const totOc = falhas.reduce((a, f) => a + f.oc.length, 0);
  const pecOf = {}; falhas.forEach(f => { const x = pecOf[f.pec] = pecOf[f.pec] || { pec: f.pec, oc: 0, itens: [], mons: new Set() }; x.oc += f.oc.length; x.itens.push(f); f.oc.forEach(m => x.mons.add(m.id)); });
  const pecLista = Object.values(pecOf).sort((a, b) => b.oc - a.oc);
  if (!est.pecSel || !pecOf[est.pecSel]) est.pecSel = pecLista[0] ? pecLista[0].pec : '';
  const itensSel = pecOf[est.pecSel] ? pecOf[est.pecSel].itens : [];
  if (!est.falha || !itensSel.some(f => f.k === est.falha)) est.falha = itensSel[0] ? itensSel[0].k : '';
  const fSel = itensSel.find(f => f.k === est.falha);
  const confs = P.conf.map(k => { const xs = filtro.map(m => (m.crit || {})[k]).filter(v => v !== null && v !== undefined); return { k, v: media_(xs), n: xs.length }; }).filter(c => c.v !== null).sort((a, b) => a.v - b.v);
  // PEC (regra do Dash Qualidade): média da nota final das monitorias com o PEC = "Sim"; sem nenhuma, 100%
  const pecs = P.pecCols.length ? P.pecCols.map(([g, k]) => { const xs = filtro.filter(m => (m.crit || {})[k] === 1); const v = media_(xs.map(m => m.nota)); const nk = P.notaPec[g]; const np = nk ? media_(filtro.map(m => m.campos[nk]).filter(v_ => typeof v_ === 'number')) : null; return { k: g, v: v === null ? 1 : v / 100, n: xs.length, nao: filtro.filter(m => (m.crit || {})[k] === 0).length, np: np === null ? null : np > 1.5 ? np / 100 : np }; })
    : P.pecK.map(k => { const xs = filtro.map(m => m.campos[k]).map(v => typeof v === 'number' ? v : A.num(String(v ?? '').replace('%', ''))).filter(v => v !== null && isFinite(v)); const v = media_(xs); return v === null ? null : { k, v: v > 1.5 ? v / 100 : v }; }).filter(Boolean);
  // histórico trimestral dos ofensores: só monitor, uma vez por ligação e PEC (como na planilha)
  const tri3 = mesesAsc.slice(-3);
  const histTri = {}; tri3.forEach(k => (porMes[k] || []).forEach(m => { if (m._t === undefined) { m._t = P.tipoDe(m); m._fb = P.fbDe(m); m._fbN = P.fbN(m); } if (m._t !== 'Monitor') return; const vistos = new Set(); P.falha.forEach(f => { if ((m.crit || {})[f] >= .5) { const g = pecDoItem(f) || 'Outros'; if (vistos.has(g)) return; vistos.add(g); const x = histTri[g] = histTri[g] || {}; x[k] = (x[k] || 0) + 1; } }); }));
  // reincidentes: mesmo item de falha em 2+ monitorias do consultor nos últimos 3 meses
  const rein = {}; tri3.forEach(k => (porMes[k] || []).forEach(m => P.falha.forEach(f => { if ((m.crit || {})[f] >= .5) { const c = norm(m.nome) + '|' + f; const x = rein[c] = rein[c] || { m, f, n: 0, meses: new Set() }; x.n++; x.meses.add(k); } })));
  const reinc = Object.values(rein).filter(x => x.n >= 2).sort((a, b) => b.n - a.n || cmpTxt(a.m.nome, b.m.nome));
  // ranking de consultores
  const pc = {}; filtro.forEach(m => { const k = norm(m.nome); (pc[k] = pc[k] || []).push(m); });
  const rk = Object.values(pc).map(xs => ({ nome: xs[0].nome, sup: xs[0].supervisor, op: P.opDe(xs[0]), resp: respOp(P.opDe(xs[0])) ? String(respOp(P.opDe(xs[0]))).split(' ')[0] : P.respK ? xs[0].campos[P.respK] : String(tituloNome(limpaAval((xs.find(m => m._t === 'Monitor') || {}).avaliador || ''))).split(' ')[0], v: media_(xs.map(m => m.nota)), q: xs.length })).filter(x => x.v !== null);
  const cem = rk.filter(x => x.v >= 99.995), top = cem.length >= 15 ? [...cem].sort((a, b) => b.q - a.q || cmpTxt(a.nome, b.nome)) : [...rk].sort((a, b) => b.v - a.v || b.q - a.q).slice(0, 15), ofe = [...rk].sort((a, b) => a.v - b.v || b.q - a.q).slice(0, 15);
  const pessoa = (x, i, ruim) => `<li data-nome="${esc(x.nome)}"><span class="q-pos ${ruim ? 'r' : ''}">${i + 1}</span><span class="q-av" style="--c:${corNota(x.v)}">${esc(iniciais(x.nome))}</span><div><b>${esc(tituloNome(x.nome))}</b><small>${esc(tituloNome(x.sup))}${x.op ? ' · ' + esc(x.op) : ''}${x.resp ? ' · ' + esc(tituloNome(x.resp)) : ''}</small></div><em style="--c:${corNota(x.v)}">${fmt(x.v, 1)}%</em></li>`;
  const html = `
  <div class="q-topo"><span>${G.ic('clock', '')} Último lançamento: <b>${ultima ? dataBR(ultima) : '—'}</b>${impEm ? ` · base importada em ${new Date(impEm).toLocaleDateString('pt-BR')} ${new Date(impEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}</span>
    </div>
  ${M.filtrado ? `<p class="q-filtro-meta">${G.ic('search', '')} Metas e números do filtro${est.sup ? ` · equipe ${esc(tituloNome(est.sup))}` : ''}${est.q ? ` · “${esc(est.q)}”` : ''}${M.consFiltro !== null && M.consFiltro !== undefined ? ` · ${M.consFiltro} consultor(es) no BD` : ''} — meta = consultores do filtro × monitorias por consultor</p>` : ''}
  <section class="q-placar">
    ${trilha('Geral', M0.planilha && !M.filtrado ? filtro.length : feitasSup + feitasMon, metaGeral, '#f5c542', ritmo)}
    ${trilha('Supervisores', feitasSup, metaSup, COR_SUP, ritmo)}
    ${trilha('Monitores', feitasMon, metaMon, COR_MON, ritmo)}
  </section>
  ${(() => { // feedbacks das monitorias do mês (lançados na plataforma ou da aba Feedback da Fonte), cruzados pelo ID
    const lig = filtro.map(m => ({ m, fx: fbDaMonitoria(m) || [] })), fxs = lig.flatMap(x => x.fx);
    const com = lig.filter(x => x.fx.length || x.m._fb).length, pend = lig.length - com, semBase = !feedbacks().lista.length;
    const conc = fxs.filter(f => /^sim/i.test(String(f.concorda || '').trim())).length, nao = fxs.filter(f => /^n[aã]o/i.test(String(f.concorda || '').trim()));
    const dias = fxs.map(f => f.dataMonitoria && f.dataFeedback ? (new Date(f.dataFeedback + 'T12:00:00') - new Date(f.dataMonitoria + 'T12:00:00')) / 864e5 : null).filter(d => d !== null && d >= 0 && d < 120);
    if (!lig.length) return '';
    return `<section class="q-fbres"><div class="q-fbk"><small>Monitorias com feedback</small><b>${com}<span> de ${lig.length}</span></b><em>${fmt(lig.length ? com / lig.length * 100 : 0, 1)}%</em></div>
      <div class="q-fbk${pend ? ' alerta' : ''}"><small>Sem feedback</small><b>${pend}</b><em>${pend ? 'aguardando devolutiva' : 'tudo devolvido'}</em></div>${semBase ? `<p class="q-fbaviso">${G.ic('alert', '')} Contagem pela coluna “Feedback realizado” da Form1. Importe a Fonte de novo para trazer a guia <b>Feedback</b> (concordância, comentários e prazo).</p>` : ''}
      <div class="q-fbk"><small>Colaborador concorda</small><b>${fxs.length ? fmt(conc / fxs.length * 100, 1) + '%' : '—'}</b><em>${nao.length} não concorda(m)</em></div>
      <div class="q-fbk"><small>Prazo médio do feedback</small><b>${dias.length ? fmt(dias.reduce((a, b) => a + b, 0) / dias.length, 1) : '—'}<span> dia(s)</span></b><em>da monitoria até a devolutiva</em></div>
      ${nao.length ? `<details class="q-fbnao"><summary>${nao.length} feedback(s) em que o colaborador não concorda</summary><ul>${nao.slice(0, 20).map(f => { const m = lig.find(x => x.fx.includes(f)).m; return `<li><b>${esc(tituloNome(m.nome))}</b> · ${dataBR(f.dataFeedback)} · nota ${f.nota != null ? fmt(f.nota <= 1 ? f.nota * 100 : f.nota, 1) + '%' : '—'}<br><small>${esc(f.comentario || 'sem comentário')}</small></li>`; }).join('')}</ul></details>` : ''}</section>`; })()}
  <div class="q-kpis">
    <div><small>Nota média</small><b style="color:${corNota(md)}">${md === null ? '—' : fmt(md, 2) + '%'}</b>${DB.delta(md === null ? null : md / 100, mdAnt === null ? null : mdAnt / 100, 1, 'pct')}</div>
    <div><small>Nota supervisores</small><b style="color:${corNota(media_(sup.map(m => m.nota)))}">${sup.length ? fmt(media_(sup.map(m => m.nota)), 2) + '%' : '—'}</b><span class="db-delta neutro">${sup.length} monitorias</span></div>
    <div><small>Nota monitores</small><b style="color:${corNota(media_(mon.map(m => m.nota)))}">${mon.length ? fmt(media_(mon.map(m => m.nota)), 2) + '%' : '—'}</b><span class="db-delta neutro">${mon.length} monitorias</span></div>
    <div><small>Feedback realizado</small><b>${fbs.length ? fmt(fbOk / fbs.length * 100, 0) + '%' : '—'}</b><span class="db-delta neutro">${fbOk} de ${fbs.length}</span></div>
    <div><small>Consultores avaliados</small><b>${consAval}</b><span class="db-delta neutro">${notas.filter(n => n !== null && n >= metaN).length} monitorias ≥ ${metaN}%</span></div>
  </div>
  ${ops.length ? `<article class="cartao"><header class="cab-card"><span class="icb">${G.ic('layers')}</span><div><h2>Operações</h2><p>Nota do mês, nota do ano, tendência e os últimos 3 meses de supervisor e monitor</p></div></header>
    <div class="q-ops">${ops.map(opCard).join('')}</div>
    <h3 class="db-h3">Supervisor × monitor no mês · nota média por operação</h3><div class="db-graf q-supmon" id="qSupMon"></div>
    <div class="q-supmon-dif">${ops.map(o => { const a = media_(sup.filter(m => rotOrg(P.opDe(m)) === o).map(m => m.nota)), b = media_(mon.filter(m => rotOrg(P.opDe(m)) === o).map(m => m.nota)); const d = a !== null && b !== null ? a - b : null; return `<span><small>${esc(o)}</small><b class="${d === null ? '' : Math.abs(d) >= 5 ? 'alto' : 'ok'}">${d === null ? '—' : (d > 0 ? 'Supervisor +' : d < 0 ? 'Monitor +' : 'iguais ') + fmt(Math.abs(d), 1) + ' p.p.'}</b></span>`; }).join('')}</div></article>` : ''}
  <article class="cartao q-sec q-sec-sup"><header class="cab-card"><span class="icb">${G.ic('users')}</span><div><h2>Supervisores</h2><p>Monitorias feitas pelo supervisor · meta = consultores da equipe × monitorias por consultor${M.linhasSup.length ? '' : ' · sem equipes no BD'}</p></div></header>
    <div class="pn-grade"><div><h3 class="db-h3">Monitorias lançadas × feedback realizado</h3><div id="qSupFb"></div></div><div><h3 class="db-h3">Média da equipe (todas as monitorias dos consultores)</h3><div id="qSupEq"></div></div></div>
    ${porOrganizacao(M.linhasSup, 'Organização')}
    <div class="tabela-wrap"><table class="tabela q-meta"><caption class="q-cap q-mm-sup">Meta supervisores</caption>${cabMeta('Nome supervisor', true)}<tbody>${M.linhasSup.length ? M.linhasSup.map(l => linhaMeta(l, true)).join('') + totMeta(M.linhasSup, metaSup) : '<tr><td colspan="11" class="dica">Importe o BD (com o BD ADM) para montar os supervisores.</td></tr>'}</tbody></table></div></article>
  <article class="cartao q-sec q-sec-mon"><header class="cab-card"><span class="icb">${G.ic('headset')}</span><div><h2>Monitores</h2><p>Monitorias feitas pela qualidade · meta = consultores da operação × monitorias por consultor</p></div></header>
    <div class="pn-grade"><div><h3 class="db-h3">Monitorias lançadas × feedback realizado</h3><div id="qMonFb"></div></div><div><h3 class="db-h3">Nota dada pelos monitores a cada equipe</h3><div id="qMonEq"></div></div></div>
    ${porOrganizacao(M.linhasMon, 'Organização')}
    <div class="tabela-wrap"><table class="tabela q-meta"><caption class="q-cap q-mm-mon">Meta monitores</caption>${cabMeta('Nome monitor', false)}<tbody>${M.linhasMon.length ? M.linhasMon.map(l => linhaMeta(l, false)).join('') + totMeta(M.linhasMon, metaMon) : '<tr><td colspan="11" class="dica">Nenhum monitor encontrado no BD ADM nem na base.</td></tr>'}</tbody></table></div></article>
  <section class="q-sec q-ana">
    <h2 class="q-sec-t">${G.ic('search', '')} Análise da qualidade · ${mesTxt(est.mes)}</h2>
    <div class="q-ana-kpis">
      <div><small>Cobertura do mês</small><b>${vigF.length ? fmt(cobertos.length / vigF.length * 100, 0) + '%' : '—'}</b><em>${cobertos.length} de ${vigF.length} consultores ativos monitorados</em></div>
      <div><small>Monitorias por consultor</small><b>${mediaPorCons === null ? '—' : fmt(mediaPorCons, 1)}</b><em>média entre os monitorados · máx. ${qtdPorCons.length ? Math.max(...qtdPorCons) : 0}</em></div>
      <div><small>Abaixo da meta de nota</small><b>${notasF.length ? fmt(notasF.filter(v => v < metaN).length / notasF.length * 100, 0) + '%' : '—'}</b><em>${notasF.filter(v => v < metaN).length} monitorias abaixo de ${fmt(metaN, 0)}%</em></div>
      <div><small>Notas 100%</small><b>${notasF.length ? fmt(distN[6] / notasF.length * 100, 0) + '%' : '—'}</b><em>${distN[6]} monitorias sem nenhum erro</em></div>
      ${metaAc ? `<div><small>Ritmo até ${ateDia}/${String(mes_).padStart(2, '0')}</small><b class="${acum[ateDia - 1] >= metaAc[ateDia - 1] ? 'b' : 'r'}">${fmt(metaAc[ateDia - 1] ? acum[ateDia - 1] / metaAc[ateDia - 1] * 100 : 0, 0)}%</b><em>${acum[ateDia - 1]} lançadas · esperado ${fmt(metaAc[ateDia - 1], 0)} até o dia</em></div>` : ''}
    </div>
    <div class="pn-grade">
      <article class="cartao"><header class="cab-card"><span class="icb">${G.ic('histogram')}</span><div><h2>Distribuição das notas</h2><p>Quantas monitorias em cada faixa de nota final · meta ${fmt(metaN, 0)}%</p></div></header><div id="qDistN"></div></article>
      <article class="cartao"><header class="cab-card"><span class="icb">${G.ic('activity')}</span><div><h2>Ritmo do mês</h2><p>Monitorias lançadas acumuladas por dia${metaAc ? ' × meta distribuída nos dias úteis (seg. a sáb.)' : ''}</p></div></header><div id="qRitmo"></div></article>
    </div>
    <div class="pn-grade">
      <article class="cartao"><header class="cab-card"><span class="icb">${G.ic('chart')}</span><div><h2>Últimos ${ult.length} meses</h2><p>Volume de monitorias, nota média e % com feedback realizado</p></div></header><div id="qEvoV"></div><div id="qEvoN"></div></article>
      <div class="q-pilha">
      <article class="cartao"><header class="cab-card"><span class="icb">${G.ic('headset')}</span><div><h2>Por tipo de monitoria</h2><p>Volume, nota média e feedbacks em cada tipo (gravação, online, lado a lado…)</p></div></header>
        ${canais.length ? `<div class="tabela-wrap"><table class="tabela"><thead><tr><th>Tipo</th><th class="dir">Monitorias</th><th class="dir">% do total</th><th class="dir">Nota média</th><th class="dir">Feedbacks</th></tr></thead><tbody>${canais.map(x => `<tr><td><b>${esc(x.c)}</b></td><td class="dir">${x.n}</td><td class="dir">${fmt(x.n / (filtro.length || 1) * 100, 0)}%</td><td class="dir">${tagNota(x.nota)}</td><td class="dir">${x.fb}</td></tr>`).join('')}</tbody></table></div><div class="q-tipo-bar">${canais.map((x, k) => `<i style="flex:${x.n};background:${['#2a78d6', '#8e44c9', '#1baf7a', '#eb6834', '#eda100', '#0f9aa8'][k % 6]}" title="${esc(x.c)}: ${x.n}"></i>`).join('')}</div><div class="q-tipo-leg">${canais.map((x, k) => `<span><i style="background:${['#2a78d6', '#8e44c9', '#1baf7a', '#eb6834', '#eda100', '#0f9aa8'][k % 6]}"></i>${esc(x.c)} <b>${fmt(x.n / (filtro.length || 1) * 100, 0)}%</b></span>`).join('')}</div>` : '<p class="dica">A base não tem o tipo de monitoria.</p>'}</article>
      <article class="cartao"><header class="cab-card"><span class="icb">${G.ic('scale')}</span><div><h2>Calibração supervisor × monitor</h2><p>Consultores avaliados pelos dois no mês · diferença grande indica critérios diferentes entre quem avalia</p></div></header>
        ${calib_.length ? `<div class="tabela-wrap"><table class="tabela"><thead><tr><th>Equipe</th><th class="dir">Consultores</th><th class="dir">Nota do supervisor</th><th class="dir">Nota dos monitores</th><th class="dir">Diferença</th></tr></thead><tbody>${calib_.map(x => `<tr><td><b>${esc(tituloNome(x.sup))}</b></td><td class="dir">${x.n}</td><td class="dir">${tagNota(x.s)}</td><td class="dir">${tagNota(x.mo)}</td><td class="dir"><b class="${Math.abs(x.dif) >= 5 ? 'q-dif-r' : Math.abs(x.dif) >= 2 ? 'q-dif-a' : 'q-dif-b'}">${x.dif > 0 ? '+' : x.dif < 0 ? '−' : ''}${fmt(Math.abs(x.dif), 1)} p.p.</b></td></tr>`).join('')}</tbody></table></div><p class="dica">Positivo = o supervisor dá nota maior que os monitores para os mesmos consultores. Acima de 5 p.p. vale uma calibração.</p>` : '<p class="dica">Nenhum consultor foi avaliado por supervisor e monitor no mesmo mês.</p>'}</article>
      </div>
    </div>
      <article class="cartao q-semmon-c"><header class="cab-card"><span class="icb">${G.ic('users')}</span><div><h2>Sem monitoria no mês (${semMon.length})</h2><p>Consultores ativos no BD que ainda não foram monitorados${est.sup ? ' · equipe filtrada' : ''}</p></div></header>
        ${semMon.length ? `<ul class="q-semmon">${semMon.slice(0, 80).map(c => `<li data-nome="${esc(c.nome)}"><b>${esc(tituloNome(c.nome))}</b><small>${esc(tituloNome(c.supervisor || ''))}${c.operacao ? ' · ' + esc(c.operacao) : ''}</small></li>`).join('')}</ul>${semMon.length > 80 ? `<p class="dica">+ ${semMon.length - 80} consultores.</p>` : ''}` : '<p class="dica">Todos os consultores ativos já têm monitoria no mês.</p>'}</article>
  </section>
  ${tabAval.length ? `<article class="cartao"><header class="cab-card"><span class="icb">${G.ic('clipboard')}</span><div><h2>Monitorias por avaliador e célula · ${mesTxt(est.mes)}</h2><p>Monitorias lançadas, soma de feedback realizado e média da nota final de quem avaliou, em cada célula (mês pela data de lançamento)</p></div></header>
    <div class="tabela-wrap"><table class="tabela q-aval"><thead><tr><th>Avaliador</th><th>Célula</th><th class="dir">Monitorias lançadas</th><th class="dir">Soma de feedback realizado</th><th class="dir">% com feedback</th><th class="dir">Média de nota final</th></tr></thead>
    ${[['Supervisor', 'Supervisores', 'q-mm-sup'], ['Monitor', 'Monitores', 'q-mm-mon'], ['', 'Outros avaliadores', '']].map(([t, tit, cls]) => { const xs = tabAval.filter(x => (x.tipo || '') === t); if (!xs.length) return ''; const n = xs.reduce((a, x) => a + x.n, 0), fb = xs.reduce((a, x) => a + x.fb, 0), nt = media_(xs.flatMap(x => x.notas)); return `<tbody><tr class="q-aval-g ${cls}"><th colspan="6">${tit}</th></tr>
      ${xs.map((x, i) => `<tr${i && xs[i - 1].nome === x.nome ? ' class="q-aval-cont"' : ''}><td>${i && xs[i - 1].nome === x.nome ? '' : `<b>${esc(x.nome)}</b>`}</td><td>${x.cel ? esc(x.cel) : '<span class="dica" title="A monitoria veio sem célula e o consultor não foi achado no BD">sem célula</span>'}</td><td class="dir">${x.n}</td><td class="dir">${x.fb}</td><td class="dir">${x.n ? fmt(Math.min(1, x.fb / x.n) * 100, 0) + '%' : '—'}</td><td class="dir">${tagNota(x.nota)}</td></tr>`).join('')}
      <tr class="des-tot"><td><b>Total ${tit.toLowerCase()}</b></td><td></td><td class="dir"><b>${n}</b></td><td class="dir"><b>${fb}</b></td><td class="dir"><b>${n ? fmt(Math.min(1, fb / n) * 100, 0) + '%' : '—'}</b></td><td class="dir"><b>${nt === null ? '—' : fmt(nt, 2) + '%'}</b></td></tr></tbody>`; }).join('')}
    <tbody><tr class="des-tot q-aval-geral"><td><b>Total geral</b></td><td></td><td class="dir"><b>${tabAval.reduce((a, x) => a + x.n, 0)}</b></td><td class="dir"><b>${tabAval.reduce((a, x) => a + x.fb, 0)}</b></td><td></td><td class="dir"><b>${md === null ? '—' : fmt(md, 2) + '%'}</b></td></tr></tbody></table></div></article>` : ''}
  ${pecs.length ? `<article class="cartao"><header class="cab-card"><span class="icb">${G.ic('target')}</span><div><h2>PEC</h2><p>${P.pecCols.length ? 'Média da nota final das monitorias em que o PEC ficou "Sim" (sem nenhuma, 100%) · como no Dash Qualidade' : 'Conformidade de cada PEC'}</p></div></header>
    <div class="q-pecg">${pecs.map(p_ => `<div class="q-pecc" style="--c:${COR_PEC[p_.k] || corNota(p_.v * 100)}"><small>PEC</small><b>${esc(p_.k)}</b>${DB.anel({ pct: Math.min(1, p_.v), centro: fmt(p_.v * 100, 1) + '%', cor: corNota(p_.v * 100) })}${p_.n !== undefined ? `<em><b>${p_.n}</b> Sim · <b>${p_.nao}</b> Não</em>` : ''}</div>`).join('')}</div></article>` : ''}
  ${falhas.length || confs.length || Object.keys(histTri).length ? `<article class="cartao"><header class="cab-card"><span class="icb">${G.ic('alert')}</span><div><h2>Ofensores</h2><p>${totOc} falha(s) no mês, agrupadas no PEC · escolha o PEC, depois o item, para ver quem errou</p></div>
      <div class="q-of-t">${[['todos', 'Todos'], ['Monitor', 'Monitor'], ['Supervisor', 'Supervisor']].map(([k, t]) => `<button type="button" data-oft="${k}" class="${k === ofT ? 'on' : ''}">${t}</button>`).join('')}</div></header>
    ${falhas.length ? `<div class="q-pec-tabs">${pecLista.map(x => `<button type="button" data-pec="${esc(x.pec)}" class="${x.pec === est.pecSel ? 'on' : ''}" style="--c:${COR_PEC[x.pec] || '#8a96a8'}"><span>${esc(x.pec)}</span><b>${x.oc}</b><small>${x.mons.size} monitoria(s)</small></button>`).join('')}</div>
    <div class="q-of"><div class="q-of-l"><h3 class="db-h3">PEC ${esc(est.pecSel)} · itens</h3>${itensSel.map(f => `<button type="button" class="q-of-it${f.k === est.falha ? ' on' : ''}" data-falha="${esc(f.k)}"><span>${esc(f.k)}</span><i><b style="width:${f.oc.length / itensSel[0].oc.length * 100}%;background:${COR_PEC[f.pec] || '#d03b3b'}"></b></i><em>${f.oc.length}</em><small>${fmt(f.oc.length / (f.n || 1) * 100, 1)}%</small></button>`).join('')}</div>
      <div class="q-of-d">${fSel ? `<h3 class="db-h3">${esc(fSel.k)} · ${fSel.oc.length} vez(es)</h3><div class="q-of-pessoas">${Object.values(fSel.oc.reduce((o, m) => { const k = norm(m.nome); (o[k] = o[k] || { m, n: 0 }).n++; return o; }, {})).sort((a, b) => b.n - a.n).map(({ m, n }) => `<div data-nome="${esc(m.nome)}"><span class="q-av" style="--c:#d03b3b">${esc(iniciais(m.nome))}</span><div><b>${esc(tituloNome(m.nome))}</b><small>${esc(tituloNome(m.supervisor))}${P.opDe(m) ? ' · ' + esc(P.opDe(m)) : ''}</small></div>${n > 1 ? `<em>${n}×</em>` : ''}</div>`).join('')}</div>
        ${A.planejarReciclagem && pode('agenda') ? `<button type="button" class="btn btn-sec btn-mini" id="qRecicla">${G.ic('rocket', '')}Planejar reciclagem sobre esta falha</button>` : ''}` : ''}</div></div>` : confs.length ? `<div class="db-gauges">${confs.slice(0, 12).map(c => DB.medidor({ valor: c.v, texto: fmt(c.v * 100, 0) + '%', rotulo: c.k, razao: c.v / .9, sub: `<span class="db-meta-t">${c.n} avaliações</span>` })).join('')}</div>` : ''}
    ${Object.keys(histTri).length ? `<div class="q-of-hist"><div><h3 class="db-h3">Histórico trimestral · monitor (ligações com falha no PEC)</h3><table class="tabela"><thead><tr><th>PEC</th>${tri3.map(k => `<th class="dir">${mesTxt(k)}</th>`).join('')}<th>Tendência</th></tr></thead><tbody>${Object.entries(histTri).sort((a, b) => (b[1][tri3[tri3.length - 1]] || 0) - (a[1][tri3[tri3.length - 1]] || 0)).map(([g, x]) => { const vs = tri3.map(k => x[k] || 0), d = vs.length > 1 ? vs[vs.length - 1] - vs[vs.length - 2] : 0; return `<tr><td><i class="q-pec-dot" style="background:${COR_PEC[g] || '#8a96a8'}"></i>${esc(g)}</td>${vs.map(v => `<td class="dir">${v || '–'}</td>`).join('')}<td><span class="q-tend ${d > 0 ? 'r' : d < 0 ? 'b' : ''}">${d > 0 ? '▲ ' + d : d < 0 ? '▼ ' + -d : '='}</span></td></tr>`; }).join('')}</tbody></table></div>
      <div><h3 class="db-h3">Reincidentes · mesmo item 2+ vezes em 3 meses</h3>${reinc.length ? `<div class="q-of-pessoas q-rein">${reinc.slice(0, 24).map(x => `<div data-nome="${esc(x.m.nome)}"><span class="q-av" style="--c:${COR_PEC[pecDoItem(x.f)] || '#d03b3b'}">${esc(iniciais(x.m.nome))}</span><div><b>${esc(tituloNome(x.m.nome))}</b><small>${esc(x.f)} · ${esc(tituloNome(x.m.supervisor))}</small></div><em>${x.n}×</em></div>`).join('')}</div>` : '<p class="dica">Nenhuma reincidência no trimestre.</p>'}</div></div>` : ''}
  </article>` : ''}
  <div class="pn-grade">
    <article class="cartao"><header class="cab-card"><span class="icb">${G.ic('trophy')}</span><div><h2>Top monitorias</h2><p>${cem.length >= 15 ? `${cem.length} consultores com 100% de média no mês` : 'Maiores médias de nota final no mês'} · com o monitor responsável</p></div></header><ol class="q-rank">${top.map((x, i) => pessoa(x, i)).join('')}</ol></article>
    <article class="cartao"><header class="cab-card"><span class="icb">${G.ic('alert')}</span><div><h2>Top ofensores</h2><p>Menores médias de nota final no mês</p></div></header><ol class="q-rank">${ofe.map((x, i) => pessoa(x, i, true)).join('')}</ol></article>
  </div>`;
  const depois = () => {
    const el = id => document.getElementById(id);
    // só o primeiro nome nos gráficos; se repetir (ex.: Brenda em duas células), acrescenta só a IES
    const rotPrim = ls => { const pr = ls.map(l => tituloNome(l.nome).split(' ')[0]); return ls.map((l, i) => pr.filter(x => x === pr[i]).length > 1 && l.op ? pr[i] + ' ' + (/uva/i.test(l.op) ? 'UVA' : /uj|unijorge/i.test(l.op) ? 'UJ' : String(l.op).split(' ').pop()) : pr[i]); };
    if (el('qDistN')) DB.agrupadas(el('qDistN'), FAIXAS.map(f => f[0]), [{ nome: 'Monitorias', cor: '#2a78d6', valores: distN }], { altura: 220, fmt: v => fmt(v, 0) });
    if (el('qRitmo')) DB.linhasCat(el('qRitmo'), acum.slice(0, ateDia).map((_, i) => String(i + 1)), [{ nome: 'Lançadas (acumulado)', cor: '#2a78d6', valores: acum.slice(0, ateDia) }].concat(metaAc ? [{ nome: 'Meta até o dia', cor: '#8a96a8', valores: metaAc.slice(0, ateDia).map(v => Math.round(v)) }] : []), { altura: 220, min: 0, fmt: v => fmt(v, 0) });
    if (el('qEvoV')) DB.agrupadas(el('qEvoV'), evo.map(x => mesTxt(x.k)), [{ nome: 'Monitorias', cor: COR_LANC, valores: evo.map(x => x.n) }], { altura: 180, fmt: v => fmt(v, 0) });
    if (el('qEvoN')) { const vs = evo.flatMap(x => [x.nota, x.fb]).filter(v => v !== null && isFinite(v)); DB.linhasCat(el('qEvoN'), evo.map(x => mesTxt(x.k)), [{ nome: 'Nota média', cor: '#2a78d6', valores: evo.map(x => x.nota) }, { nome: '% com feedback', cor: COR_FB, valores: evo.map(x => x.fb) }], { altura: 240, min: vs.length ? Math.max(0, Math.floor((Math.min(...vs) - 12) / 5) * 5) : 0, fmt: v => fmt(v, 1) + '%', curto: v => fmt(v, 0) + '%', rotFora: true });
      // o cartão acompanha a altura dos cartões ao lado: o gráfico de linhas cresce para ocupar o espaço que sobrar
      requestAnimationFrame(() => { const art = el('qEvoN') && el('qEvoN').closest('article'); if (!art) return; const cs = getComputedStyle(art), usado = [...art.children].reduce((a, c) => a + c.getBoundingClientRect().height + (parseFloat(getComputedStyle(c).marginTop) || 0) + (parseFloat(getComputedStyle(c).marginBottom) || 0), 0) + (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0), sobra = Math.floor(art.getBoundingClientRect().height - usado - 6); if (sobra > 20) DB.linhasCat(el('qEvoN'), evo.map(x => mesTxt(x.k)), [{ nome: 'Nota média', cor: '#2a78d6', valores: evo.map(x => x.nota) }, { nome: '% com feedback', cor: COR_FB, valores: evo.map(x => x.fb) }], { altura: 240 + sobra, min: vs.length ? Math.max(0, Math.floor((Math.min(...vs) - 12) / 5) * 5) : 0, fmt: v => fmt(v, 1) + '%', curto: v => fmt(v, 0) + '%', rotFora: true }); }); }
    raiz.querySelectorAll('.q-semmon [data-nome]').forEach(x => x.onclick = () => A.abrirFicha && A.abrirFicha(x.dataset.nome));
    // gráficos: só quem tem monitorias lançadas no mês (quem está vazio não aparece)
    const sl = M.linhasSup.filter(l => l.feitas), se = M.linhasSup.filter(l => l.mediaEquipe !== null && l.mediaEquipe !== undefined);
    if (el('qSupFb')) DB.agrupadas(el('qSupFb'), rotPrim(sl), [{ nome: 'Lançadas', cor: COR_SUP, valores: sl.map(l => l.feitas) }, { nome: 'Feedback realizado', cor: COR_FB, valores: sl.map(l => l.fb) }, { nome: 'Meta', cor: COR_META, valores: sl.map(l => l.meta || null) }], { fmt: v => fmt(v, 0) });
    if (el('qSupMon')) { const opsG = [...new Set(filtro.map(m => P.opDe(m)).filter(Boolean).map(rotOrg))].sort(cmpTxt); DB.agrupadas(el('qSupMon'), opsG, [{ nome: 'Supervisor', cor: COR_SUP, valores: opsG.map(o => media_(filtro.filter(m => m._t === 'Supervisor' && rotOrg(P.opDe(m)) === o).map(m => m.nota))) }, { nome: 'Monitor', cor: COR_MON, valores: opsG.map(o => media_(filtro.filter(m => m._t === 'Monitor' && rotOrg(P.opDe(m)) === o).map(m => m.nota))) }], { fmt: v => fmt(v, 1) + '%', meta: metaN, max: 105 }); }
    if (el('qSupEq')) DB.agrupadas(el('qSupEq'), rotPrim(se), [{ nome: 'Média da equipe', cor: '#2a78d6', valores: se.map(l => l.mediaEquipe) }], { fmt: v => fmt(v, 1) + '%', meta: metaN, max: 105 });
    const ml = M.linhasMon.filter(l => l.feitas);
    if (el('qMonFb')) DB.agrupadas(el('qMonFb'), rotPrim(ml), [{ nome: 'Lançadas', cor: COR_MON, valores: ml.map(l => l.feitas) }, { nome: 'Feedback realizado', cor: COR_FB, valores: ml.map(l => l.fb) }, { nome: 'Meta', cor: COR_META, valores: ml.map(l => l.meta || null) }], { fmt: v => fmt(v, 0) });
    if (el('qMonEq')) { const eqs = [...new Set(mon.map(m => m.supervisor).filter(supValido))].sort(cmpTxt); DB.agrupadas(el('qMonEq'), eqs.map(s => tituloNome(s).split(' ')[0]), [{ nome: 'Nota dos monitores', cor: COR_MON, valores: eqs.map(s => media_(mon.filter(m => m.supervisor === s).map(m => m.nota))) }], { fmt: v => fmt(v, 1) + '%', meta: metaN, max: 105 }); }
    raiz.querySelectorAll('[data-falha]').forEach(x => x.onclick = () => { est.falha = x.dataset.falha; render(); });
    raiz.querySelectorAll('[data-pec]').forEach(x => x.onclick = () => { est.pecSel = x.dataset.pec; est.falha = ''; render(); });
    raiz.querySelectorAll('[data-oft]').forEach(x => x.onclick = () => { est.ofT = x.dataset.oft; render(); });
    raiz.querySelectorAll('.q-rank [data-nome], .q-of-pessoas [data-nome], .q-rein [data-nome]').forEach(x => x.onclick = () => A.abrirFicha && A.abrirFicha(x.dataset.nome));
    if (el('qRecicla') && fSel) el('qRecicla').onclick = () => A.planejarReciclagem(`Reciclagem: ${fSel.k}`, fSel.oc.map(m => m.nome));
    if (el('monMetas2')) el('monMetas2').onclick = () => abrirMetasMon(M0);
  };
  const kpi = (() => {
    const lig = filtro.map(m => fbDaMonitoria(m) || []), fxs = lig.flat();
    const dias = fxs.map(f => f.dataMonitoria && f.dataFeedback ? (new Date(f.dataFeedback + 'T12:00:00') - new Date(f.dataMonitoria + 'T12:00:00')) / 864e5 : null).filter(d => d !== null && d >= 0 && d < 120);
    return {
      mes: est.mes, total: filtro.length, nota: md, notaAnt: mdAnt, metaNota: metaN,
      geral: { feitas: M0.planilha ? filtro.length : feitasSup + feitasMon, meta: metaGeral },
      sup: { feitas: feitasSup, meta: metaSup }, mon: { feitas: feitasMon, meta: metaMon },
      ativos: vigF.length, cobertos: cobertos.length, semMon: semMon.length, consAval,
      semBaseFb: !feedbacks().lista.length, fb: { com: filtro.filter((m, i) => lig[i].length || m._fb).length, pend: filtro.filter((m, i) => !lig[i].length && !m._fb).length, n: fxs.length, conc: fxs.filter(f => /^sim/i.test(String(f.concorda || '').trim())).length, prazo: dias.length ? dias.reduce((a, b) => a + b, 0) / dias.length : null },
      ops: ops.map(o => { const xs = filtro.filter(m => rotOrg(P.opDe(m)) === o); return { o, n: xs.length, nota: media_(xs.map(m => m.nota)) }; }).filter(x => x.n),
      pecs: pecLista.slice(0, 5).map(x => ({ pec: x.pec, oc: x.oc, mons: x.mons.size })),
      abaixoMeta: M.linhasSup.concat(M.linhasMon).filter(l => l.meta && l.feitas < l.meta).map(l => ({ nome: tituloNome(l.nome), feitas: l.feitas, meta: l.meta, tipo: M.linhasSup.includes(l) ? 'Supervisor' : 'Monitor' })).sort((a, b) => a.feitas / a.meta - b.feitas / b.meta),
      faixas: distN, ofensores: ofe.slice(0, 5).map(x => ({ nome: tituloNome(x.nome), v: x.v, q: x.q })), reincidentes: reinc.length,
      evo
    };
  })();
  // dados do Dash Qualidade (guia Qualidade): mesmos números da planilha, montados em outra tela
  const opsDQ = [...new Set(filtro.map(m => P.opDe(m)).filter(Boolean).map(rotOrg))].filter(o => o !== '—').sort(cmpTxt);
  const histOf = {}; falhas.forEach(f => f.oc.forEach(m => { const k = f.pec + '|' + norm(m.nome) + '|' + f.k; const x = histOf[k] = histOf[k] || { pec: f.pec, nome: m.nome, sup: m.supervisor, cel: rotOrg(P.opDe(m)), item: f.k, n: 0 }; x.n++; }));
  // PEC por consultor: cada monitoria com os PECs sinalizados (uma vez por PEC) e os sub-PECs, nos meses do Dash
  const pecMons = []; mesesAsc.forEach(k => (porMes[k] || []).forEach(m => { if (m._t === undefined) { m._t = P.tipoDe(m); m._fb = P.fbDe(m); m._fbN = P.fbN(m); }
    const ps = {}; P.falha.forEach(f => { if ((m.crit || {})[f] >= .5) { const g = pecDoItem(f) || 'Outros'; (ps[g] = ps[g] || []).push(f); } });
    P.pecCols.forEach(([g, k2]) => { if ((m.crit || {})[k2] === 1 && !ps[g]) ps[g] = []; });
    pecMons.push({ nome: m.nome, sup: m.supervisor, cel: rotOrg(P.opDe(m)), mes: k, t: m._t, nota: m.nota, ps }); }));
  const dq = {
    pecMons, ultima, impEm, total: filtro.length, metaSup, metaMon, metaGeral, feitasSup, feitasMon, feitasGeral: M0.planilha && !M.filtrado ? filtro.length : feitasSup + feitasMon,
    somaMetaSup: M.linhasSup.reduce((a, l) => a + l.meta, 0), somaMetaMon: M.linhasMon.reduce((a, l) => a + l.meta, 0),
    md, mdAnt, notaSup: media_(sup.map(m => m.nota)), notaMon: media_(mon.map(m => m.nota)), nSup: sup.length, nMon: mon.length, metaN,
    fb: { tot: fbs.length, ok: fbOk },
    ops: opsDQ.map(o => ({ o, sup: media_(sup.filter(m => rotOrg(P.opDe(m)) === o).map(m => m.nota)), mon: media_(mon.filter(m => rotOrg(P.opDe(m)) === o).map(m => m.nota)), n: filtro.filter(m => rotOrg(P.opDe(m)) === o).length,
      serie: mesesAsc.map(k => ({ k, v: media_((porMes[k] || []).filter(m => rotOrg(P.opDe(m)) === o).map(m => m.nota)) })),
      ano: media_(tudo.filter(m => rotOrg(P.opDe(m)) === o && (m.data || '').startsWith(ano)).map(m => m.nota)),
      tri: mesesAsc.map(k => ({ k, sup: media_((porMes[k] || []).filter(m => rotOrg(P.opDe(m)) === o && m._t === 'Supervisor').map(m => m.nota)), mon: media_((porMes[k] || []).filter(m => rotOrg(P.opDe(m)) === o && m._t === 'Monitor').map(m => m.nota)) })) })),
    pecs, sl: M.linhasSup.filter(l => l.feitas), se: M.linhasSup.filter(l => l.mediaEquipe !== null && l.mediaEquipe !== undefined), ml: M.linhasMon.filter(l => l.feitas),
    eqMon: [...new Set(mon.map(m => m.supervisor).filter(supValido))].sort(cmpTxt).map(s_ => ({ s: s_, v: media_(mon.filter(m => m.supervisor === s_).map(m => m.nota)) })),
    meses: mesesAsc, top, ofe, cem: cem.length, hist: Object.values(histOf).sort((a, b) => b.n - a.n || cmpTxt(a.pec, b.pec) || cmpTxt(a.nome, b.nome)), ano
  };
  return { html, depois, M: M0, kpi, dq };
}
// monitorias e feedbacks de uma pessoa (aba Meu resultado do consultor)
window.MON_PESSOA = quem => {
  try {
    const alvoM = String((quem && quem.mat) || '').trim(), alvoN = norm((quem && quem.nome) || '');
    if (!alvoM && !alvoN) return [];
    const tudo = todas(), P = perfilBase(tudo);
    // cadastro único: a monitoria é da pessoa se a matrícula bate; sem matrícula na monitoria, vale o nome (ou a pessoa do BD achada por ele)
    const daPessoa = m => { const mm = String(m.matricula || '').trim();
      if (alvoM && mm) return mm === alvoM || (window.PESSOAS && (PESSOAS.achar({ mat: mm, nome: m.nome }) || {}).mat === alvoM);
      if (alvoN && norm(m.nome || '') === alvoN) return true;
      return !!(alvoM && window.PESSOAS && (PESSOAS.achar(m.nome) || {}).mat === alvoM); };
    return tudo.filter(daPessoa).map(m => {
      const fonte = Object.assign({}, m.campos || {}, m.crit || {});
      const falhas = Object.keys(fonte).filter(k => { const v = fonte[k]; return (v === 1 || v === 'Sim' || (typeof v === 'number' && v >= .5 && v <= 1)) && pecDoItem(k); }).map(k => ({ item: k, pec: pecDoItem(k) }));
      // itens avaliados e atendidos (respondidos com Não = sem falha) — base dos pontos fortes
      const atendidos = Object.keys(fonte).filter(k => { const v = fonte[k]; return (v === 0 || v === 'Não' || v === 'Nao') && pecDoItem(k); }).map(k => ({ item: k, pec: pecDoItem(k) }));
      const fx = fbDaMonitoria(m) || [];
      return { data: m.data, nota: m.nota, tipo: P.tipoDe(m) || '', canal: m.canal || '', id: m.atendimento || '', positivos: m.positivos || '', melhorias: m.melhorias || '', falhas, atendidos,
        feedbacks: fx.map(f => ({ data: f.dataFeedback, concorda: f.concorda, comentario: f.comentario })) };
    }).sort((a, b) => String(b.data).localeCompare(String(a.data)));
  } catch (e) { console.error(e); return []; }
};
// série macro para o Resumo executivo: monitorias por mês (meta da aba META), por equipe e por IES no mês escolhido
window.MON_SERIE = (mesFim, nMeses = 6) => {
  try {
    const tudo = todas(), P = perfilBase(tudo), porMes = {};
    tudo.forEach(m => { const k = (m.data || '').slice(0, 7); if (k) (porMes[k] = porMes[k] || []).push(m); });
    const ms = Object.keys(porMes).sort(), fim = mesFim && ms.includes(mesFim) ? mesFim : ms[ms.length - 1];
    const meses = ms.filter(k => k <= fim).slice(-nMeses);
    const fbOk = m => { if (m._fb === undefined) m._fb = P.fbDe(m); return !!m._fb; };
    const metaDe = k => { const pl = metaPlanilha(k), t = (pl && pl.tot) || {}; return t.geral || ((t.sup || 0) + (t.mon || 0)) || null; };
    const serie = meses.map(k => { const xs = porMes[k] || []; return { mes: k, n: xs.length, nota: media_(xs.map(m => m.nota)), fb: xs.length ? xs.filter(fbOk).length / xs.length * 100 : null, meta: metaDe(k) }; });
    const doMes = porMes[fim] || [], supK = t => norm(String(t || '').replace(/\s+-\s+.*$/, '').trim());
    const ativos = consultoresDoMes(fim), monit = new Set(doMes.map(m => norm(m.nome)));
    const sup = {};
    ativos.forEach(c => { const k = supK(c.supervisor); if (!k) return; const x = sup[k] = sup[k] || { ativos: 0, cob: 0, notas: [], n: 0 }; x.ativos++; if (monit.has(norm(c.nome))) x.cob++; });
    doMes.forEach(m => { const k = supK(m.supervisor); if (!k) return; const x = sup[k] = sup[k] || { ativos: 0, cob: 0, notas: [], n: 0 }; x.n++; if (isFinite(m.nota)) x.notas.push(m.nota); });
    const iesDeM = m => { const o = norm(P.opDe(m) || ''); return /uva/.test(o) ? 'UVA' : /\buj\b|unijorge|jorge/.test(o) ? 'UJ' : ''; };
    const ies = {}; doMes.forEach(m => { const k = iesDeM(m); if (!k) return; const x = ies[k] = ies[k] || { n: 0, notas: [], fb: 0 }; x.n++; if (isFinite(m.nota)) x.notas.push(m.nota); if (fbOk(m)) x.fb++; });
    // segmentos (operação × IES) no mês escolhido e no anterior
    const opIesM = m => { const o = norm(P.opDe(m) || ''); const op = /admiss|capta/.test(o) ? 'Admissão' : /servi|perman/.test(o) ? 'Serviços' : ''; const i = /uva/.test(o) ? 'UVA' : /\buj\b|unijorge|jorge/.test(o) ? 'UJ' : ''; return op && i ? op + '|' + i : ''; };
    const opIesC = c => { const o = norm((c.operacao || c.grupo || '') + ' ' + (c.ies || '')); const op = /admiss|capta/.test(o) ? 'Admissão' : /servi|perman/.test(o) ? 'Serviços' : ''; const i = /uva/.test(o) ? 'UVA' : /\buj\b|unijorge|jorge/.test(o) ? 'UJ' : ''; return op && i ? op + '|' + i : ''; };
    const segsDe = (k_, xs) => { const out = {}; xs.forEach(m => { const s_ = opIesM(m); if (!s_) return; const x = out[s_] = out[s_] || { n: 0, notas: [], fb: 0, cons: new Set() }; x.n++; if (isFinite(m.nota)) x.notas.push(m.nota); if (fbOk(m)) x.fb++; x.cons.add(norm(m.nome)); });
      const atv = {}; consultoresDoMes(k_).forEach(c => { const s_ = opIesC(c); if (!s_) return; const a = atv[s_] = atv[s_] || { t: 0, nomes: [] }; a.t++; a.nomes.push(norm(c.nome)); });
      return Object.fromEntries([...new Set(Object.keys(out).concat(Object.keys(atv)))].map(s_ => { const x = out[s_] || { n: 0, notas: [], fb: 0, cons: new Set() }, a = atv[s_]; return [s_, { n: x.n, nota: media_(x.notas), fb: x.n ? x.fb / x.n : null, ativos: a ? a.t : null, cob: a && a.t ? a.nomes.filter(nm => x.cons.has(nm)).length / a.t : null }]; })); };
    const mAntS = ms[ms.indexOf(fim) - 1];
    const segs = { cur: segsDe(fim, doMes), ant: mAntS ? segsDe(mAntS, porMes[mAntS] || []) : {} };
    return { meses, fim, serie, segs,
      porSup: Object.entries(sup).map(([k, x]) => ({ k, n: x.n, nota: media_(x.notas), cob: x.ativos ? x.cob / x.ativos : null, ativos: x.ativos })),
      porIes: Object.fromEntries(Object.entries(ies).map(([k, x]) => [k, { n: x.n, nota: media_(x.notas), fb: x.n ? x.fb / x.n : null }])) };
  } catch (e) { console.error(e); return null; }
};
/* ---------- auditoria automática (IA): base separada das monitorias humanas ----------
   linhas: [ID, arquivo, matrícula, agente, supervisor, IES, frente, score, erro crítico, data, duração(s), PECs, justificativa, modelo] */
const COLS_IA = { id: ['id'], arquivo: ['arquivo'], mat: ['matricula'], nome: ['agente', 'consultor', 'colaborador'], sup: ['supervisor'], ies: ['ies'], frente: ['frente', 'operacao'], score: ['score', 'nota'], critico: ['erro critico'], data: ['data da chamada', 'data'], dur: ['duracao (s)', 'duracao'], pecs: ['pecs'], just: ['justificativa'], modelo: ['modelo ia', 'modelo'] };
const ehArquivoIA = linhas => { const i = cabDe(linhas), c = (linhas[i] || []).map(x => norm(String(x ?? '')).trim()); return c.includes('modelo ia') || (c.includes('score') && c.includes('pecs') && (c.includes('agente') || c.includes('justificativa'))); };
function parseIA(linhas) {
  const i0 = cabDe(linhas), cab = (linhas[i0] || []).map(x => norm(String(x ?? '')).trim()), col = {};
  Object.entries(COLS_IA).forEach(([k, ns]) => { col[k] = ns.map(n => cab.indexOf(n)).find(x => x >= 0); });
  const g = (l, k) => col[k] === undefined ? '' : l[col[k]];
  return linhas.slice(i0 + 1).filter(l => l && (g(l, 'nome') || g(l, 'score') !== '')).map(l => {
    const sc = parseFloat(String(g(l, 'score') ?? '').replace(',', '.'));
    return [String(g(l, 'id') ?? '').trim(), String(g(l, 'arquivo') ?? '').trim(), String(g(l, 'mat') ?? '').replace(/\.0+$/, '').trim(), String(g(l, 'nome') ?? '').trim(), String(g(l, 'sup') ?? '').trim(), String(g(l, 'ies') ?? '').trim(), String(g(l, 'frente') ?? '').trim(),
      isFinite(sc) ? sc : null, /^s/i.test(String(g(l, 'critico') ?? '').trim()) ? 1 : 0, dataISO(g(l, 'data')), +g(l, 'dur') || null, String(g(l, 'pecs') ?? '').trim(), String(g(l, 'just') ?? '').trim().slice(0, 900), String(g(l, 'modelo') ?? '').trim()];
  }).filter(l => l[3] && l[9]);
}
const PEC_POR_NOME = n => PECS.find(p => norm(p.nome) === norm(n)) || null;
// "1.3 PEC Qualidade; 4.5 PEC Negócio Crítico" → [{ pec, item }] (o número depois do ponto é a posição do item no PEC)
const pecsDaIA = t => String(t || '').split(/[;\n]+/).map(x => x.trim()).filter(Boolean).map(x => { const m = x.match(/^(\d+)\.(\d+)\s*(?:PEC\s*)?(.+)$/i); if (!m) return { pec: 'Outros', item: x }; const pc = PEC_POR_NOME(m[3].replace(/^PEC\s*/i, '').trim()); const it = pc && pc.itens[+m[2] - 1]; return { pec: pc ? pc.nome : m[3].trim(), item: it ? it[0] : `Item ${m[1]}.${m[2]}` }; });
let cacheIA = { t: null, v: [] };
function auditoriasIA() {
  const t = textoKEY(); if (t === cacheIA.t) return cacheIA.v;
  const visto = new Map();
  (ler(KEY, []) || []).filter(r => r.tipo === 'loteia').sort((a, b) => String(a.importadoEm || '').localeCompare(String(b.importadoEm || ''))).forEach(r => (r.linhas || []).forEach(l => visto.set(l[0] || (l[1] + '|' + l[3] + '|' + l[9]), l)));
  const opDe = f => /admiss|capta/i.test(f) ? 'Admissão' : /servi|perman/i.test(f) ? 'Serviços' : (f || '');
  const v = [...visto.values()].map(l => ({ id: l[0], arquivo: l[1], mat: l[2], nome: l[3], sup: l[4], ies: /uva/i.test(l[5]) ? 'UVA' : /uj|jorge/i.test(l[5]) ? 'UJ' : l[5], op: opDe(l[6]), nota: l[7], critico: !!l[8], data: l[9], mes: String(l[9] || '').slice(0, 7), dur: l[10], pecs: pecsDaIA(l[11]), just: l[12], modelo: l[13] }));
  cacheIA = { t, v }; return v;
}
// resumo da IA × monitoria humana no mês (filtro de supervisor/consultor opcional), usado na guia e no Resumo executivo
window.IA_RESUMO = (mes, filtro) => {
  try {
    const ia = auditoriasIA(); if (!ia.length) return { meses: [], mes, ia: [] };
    const meses = [...new Set(ia.map(x => x.mes))].filter(Boolean).sort().reverse();
    let xs = ia.filter(x => x.mes === mes);
    if (filtro && filtro.sup) xs = xs.filter(x => mesmoNome(baseSup(x.sup), baseSup(filtro.sup)) || norm(baseSup(x.sup)) === norm(baseSup(filtro.sup)));
    if (filtro && filtro.alvo) xs = xs.filter(x => norm(x.nome) === norm(filtro.alvo.nome) || (filtro.alvo.mat && x.mat && String(x.mat) === String(filtro.alvo.mat)) || mesmoNome(x.nome, filtro.alvo.nome));
    const hum = todas().filter(m => (m.data || '').slice(0, 7) === mes);
    const P = perfilBase(todas());
    const humDe = nome => hum.filter(m => norm(m.nome) === norm(nome) || mesmoNome(m.nome, nome));
    const opIesM = m => { const o = norm(P.opDe(m) || ''); return { op: /admiss|capta/.test(o) ? 'Admissão' : /servi|perman/.test(o) ? 'Serviços' : '', ies: /uva/.test(o) ? 'UVA' : /\buj\b|unijorge|jorge/.test(o) ? 'UJ' : '' }; };
    // por consultor
    const porCons = {}; xs.forEach(x => { const k = norm(x.nome); const c = porCons[k] = porCons[k] || { nome: x.nome, sup: x.sup, op: x.op, ies: x.ies, notas: [], n: 0, crit: 0 }; c.n++; if (x.nota !== null) c.notas.push(x.nota); if (x.critico) c.crit++; });
    const cons = Object.values(porCons).map(c => { const h = humDe(c.nome); return { ...c, nota: media_(c.notas), nh: h.length, notaH: media_(h.map(m => m.nota)) }; }).map(c => ({ ...c, gap: c.nota !== null && c.notaH !== null ? c.nota - c.notaH : null }));
    // humanas dos mesmos consultores (comparação justa) e itens apontados
    const humMesmos = cons.flatMap(c => humDe(c.nome));
    const itensIA = {}; xs.forEach(x => new Set(x.pecs.map(p => p.pec + '|' + p.item)).forEach(k => { itensIA[k] = (itensIA[k] || 0) + 1; }));
    const itensH = {}; humMesmos.forEach(m => { const f = Object.assign({}, m.campos || {}, m.crit || {}); new Set(Object.keys(f).filter(k => { const v = f[k]; return (v === 1 || v === 'Sim' || (typeof v === 'number' && v >= .5 && v <= 1)) && pecDoItem(k); }).map(k => pecDoItem(k) + '|' + k)).forEach(k => { itensH[k] = (itensH[k] || 0) + 1; }); });
    const chI = k => norm(k.split('|')[1]).replace(/[^a-z0-9]/g, '').slice(0, 18);
    const itens = Object.entries(itensIA).map(([k, n]) => { const hk = Object.keys(itensH).find(h => chI(h) === chI(k)); return { pec: k.split('|')[0], item: k.split('|')[1], ia: n / (xs.length || 1), hum: humMesmos.length && hk ? itensH[hk] / humMesmos.length : (humMesmos.length ? 0 : null) }; }).sort((a, b) => b.ia - a.ia);
    const pecs = {}; xs.forEach(x => new Set(x.pecs.map(p => p.pec)).forEach(pc => { pecs[pc] = (pecs[pc] || 0) + 1; }));
    // por supervisor e por segmento (operação × IES)
    const agrupa = chave => { const o = {}; xs.forEach(x => { const k = chave(x); if (!k) return; const g = o[k] = o[k] || { k, xs: [] }; g.xs.push(x); }); return Object.values(o).map(g => { const nomes = new Set(g.xs.map(x => norm(x.nome))); const h = humMesmos.filter(m => nomes.has(norm(m.nome))); return { k: g.k, n: g.xs.length, cons: nomes.size, nota: media_(g.xs.map(x => x.nota)), notaH: media_(h.map(m => m.nota)), nh: h.length, baixo: g.xs.filter(x => x.nota !== null && x.nota < 70).length }; }); };
    const sups = agrupa(x => x.sup ? tituloNome(baseSup(x.sup)) : '').sort((a, b) => (a.nota ?? 999) - (b.nota ?? 999));
    const segs = agrupa(x => x.op && x.ies ? x.op + '|' + x.ies : '');
    const notaIA = media_(xs.map(x => x.nota)), notaH = media_(humMesmos.map(m => m.nota));
    const faixas = [[95, 101], [85, 95], [70, 85], [0, 70]].map(([a, b]) => xs.filter(x => x.nota !== null && x.nota >= a && x.nota < b).length);
    const durs = xs.map(x => x.dur).filter(Boolean);
    return { meses, mes, ia: xs, n: xs.length, cons: cons.sort((a, b) => (a.nota ?? 999) - (b.nota ?? 999)), notaIA, notaH, nh: humMesmos.length, gap: notaIA !== null && notaH !== null ? notaIA - notaH : null, baixo: xs.filter(x => x.nota !== null && x.nota < 70).length, critico: xs.filter(x => x.critico).length, dur: durs.length ? durs.reduce((a, b) => a + b, 0) / durs.length : null, itens, pecs: Object.entries(pecs).sort((a, b) => b[1] - a[1]), sups, segs, faixas, modelos: [...new Set(xs.map(x => x.modelo).filter(Boolean))], semNota: xs.filter(x => x.nota === null).length };
  } catch (e) { console.error(e); return { meses: [], mes, ia: [] }; }
};
// meses com monitoria (leve: sem montar o painel)
window.MON_MESES = () => [...new Set(todas().map(m => (m.data || '').slice(0, 7)).filter(Boolean))].sort().reverse();
// resumo do mês (todas as equipes) para a aba Resumo executivo
window.MON_RESUMO = mes => {
  const salvo = { mes: est.mes, sup: est.sup, q: est.q };
  try {
    lista = ler(KEY, []) || [];
    const tudo = todas(), porMes = {}; tudo.forEach(m => { const k = (m.data || '').slice(0, 7); (porMes[k] = porMes[k] || []).push(m); });
    const meses = Object.keys(porMes).filter(Boolean).sort().reverse();
    if (!mes) mes = meses[0];
    est.mes = mes; est.sup = ''; est.q = '';
    const doMes = porMes[mes] || [];
    const ant = porMes[meses[meses.indexOf(mes) + 1]] || [];
    const mesesAsc = meses.slice().reverse().filter(k => k <= mes).slice(-12), pm = {}; mesesAsc.forEach(k => { pm[k] = porMes[k]; });
    const d = doMes.length ? dashboardMon(doMes, ant, mesesAsc, pm) : null;
    return { meses, mes, kpi: d ? d.kpi : null };
  } catch (e) { console.error(e); return { meses: [], mes, kpi: null }; } finally { Object.assign(est, salvo); }
};
// metas do mês inteiro (sem filtro de supervisor/consultor), para a tela de configuração
function metasCompletas() {
  const tudo = todas(); if (!tudo.length) return null;
  const P = perfilBase(tudo);
  tudo.forEach(m => { if (m._t === undefined) { m._t = P.tipoDe(m); m._fb = P.fbDe(m); m._fbN = P.fbN(m); } });
  const doMes = tudo.filter(m => String(m.data || '').slice(0, 7) === est.mes);
  const M = montarMetas(P, doMes, tudo); M.mes = est.mes; M.doMes = doMes; M.P = P; return M;
}
// papel (monitor/supervisor) definido à mão só para o mês aberto
function definirPapel(nome, papel, faixa) {
  const D2 = ler(KEY_DES, {}) || {}, mm = D2.metasMon = D2.metasMon || {}, pp = mm.papel = mm.papel || {}, m = pp[est.mes] = pp[est.mes] || {};
  Object.keys(m).forEach(n => { if (mesmoNome(n, nome)) delete m[n]; });
  if (faixa) {
    // monitor ATÉ este mês (vale para os anteriores) ou supervisor A PARTIR deste mês (vale para os seguintes)
    mm.papelFaixa = (mm.papelFaixa || []).filter(x => !(mesmoNome(x.nome, nome) && x.papel === papel));
    if (papel === 'Monitor') mm.papelFaixa.push({ nome: tituloNome(nome), papel, ate: est.mes }); else mm.papelFaixa.push({ nome: tituloNome(nome), papel, de: est.mes });
  } else if (papel) m[tituloNome(nome)] = papel;
  if (!Object.keys(m).length) delete pp[est.mes];
  gravar(KEY_DES, D2); cacheTxt = null; // refaz o tipo de cada monitoria
  if (window.NUVEM && NUVEM.ativo && NUVEM.ativo()) NUVEM.publicarAgora();
}
function abrirMetasMon(M) {
  M = metasCompletas() || M;
  if (!M) { toast('Importe a base de qualidade para montar as metas'); return; }
  const mt = metasDoMes(M.mes || est.mes);
  if (!document.getElementById('dlgMetaMon')) document.body.insertAdjacentHTML('beforeend', `<dialog class="dlg dlg-grande" id="dlgMetaMon"><form method="dialog" class="dlg-in" id="mmForm"></form></dialog>`);
  const f = document.getElementById('mmForm'), opsK = Object.keys(M.opsNome).sort();
  const multSel = (v, sup, nb) => `<select class="mm-n">${[['', nb ? `da base (×${nb})` : `padrão (×${sup ? PADRAO_N.sup : PADRAO_N.mon})`], ['1', '× 1'], ['2', '× 2'], ['3', '× 3'], ['4', '× 4']].map(([k, t]) => `<option value="${k}"${String(v ?? '') === k ? ' selected' : ''}>${t}</option>`).join('')}${v !== undefined && v !== null && !['1', '2', '3', '4'].includes(String(v)) ? `<option value="${v}" selected>× ${v}</option>` : ''}</select>`;
  const linha = (l, sup) => `<tr data-k="${esc(l.chave)}" data-pk="${esc(l.chave)}" data-tipo="${sup ? 'sup' : 'mon'}" data-nome="${esc(l.nome)}" data-op0="${esc(l.opAuto || '')}"${l.manual ? ' data-manual="1"' : ''} data-q="${l.qtdBD}" data-p="${l.ferias ? 0 : l.nBase || (sup ? PADRAO_N.sup : PADRAO_N.mon)}" data-f="${l.feitas}"${l.ferias ? ' class="q-ferias"' : ''}><td><b>${esc(tituloNome(l.nome))}</b>${l.ferias ? `<small class="q-fer">férias no BD · sem meta${l.cobertoPor ? ' · equipe com ' + esc(tituloNome(l.cobertoPor.sup).split(' ')[0]) : l.qtdBD ? ` · ainda com ${l.qtdBD} consultor(es) no BD` : ''}</small>` : l.cobre ? `<small class="q-fer cobre">${l.cobre.map(x => `cobrindo a equipe ${x.sufixo ? 'da ' + esc(x.sufixo.toLowerCase()) + ' ' : ''}${x.substituido ? 'de ' + esc(tituloNome(x.substituido).split(' ')[0]) + (x.motivo ? ' (' + esc(x.motivo) + ')' : '') : ''} · ${x.n} consultor(es)`).join(' · ')} (Qtd inclui)</small>` : ''}</td>
    <td><input class="mm-op" list="mmOps" value="${esc((mt.op || {})[l.chave] || '')}" placeholder="${esc(l.opAuto || l.op || 'escolha a operação')}"></td>
    <td class="dir mm-qtd"><input type="number" min="0" class="mm-q" value="${(mt.qtd || {})[l.chave] ?? ''}" placeholder="${l.qtdBD}" title="Consultores ativos no BD: ${l.qtdBD}. Digite só se quiser outro número."></td>
    <td>${multSel(mt._de === mt._mes || !l.nBase ? (mt.n || {})[l.chave] : undefined, sup, l.nBase)}</td>
    <td><input type="number" min="0" class="mm-r" value="${(mt.red || {})[l.chave] || ''}" placeholder="0" title="Monitorias a menos (ex.: consultor desligado no mês)"></td>
    <td class="dir"><b class="mm-final">${l.meta || ''}</b></td><td class="dir">${l.feitas || ''}</td><td class="dir">${porConsTag(l)}</td><td class="dir">${l.fb || ''}</td><td class="dir mm-ent"></td><td class="mm-st"></td>
    <td class="mm-acoes"><button type="button" class="mm-papel" data-para="${sup ? 'Monitor' : 'Supervisor'}" title="Em ${mesTxt(M.mes)}, ${esc(tituloNome(l.nome).split(' ')[0])} era ${sup ? 'monitor' : 'supervisor'}: mover para ${sup ? 'monitores' : 'supervisores'} só neste mês">${G.ic(sup ? 'down' : 'up', '')}</button><button type="button" class="mm-del" title="Excluir ${sup ? 'supervisor' : 'monitor'} das metas">${G.ic('trash', '')}</button></td></tr>`;
  const cab = t => `<thead><tr><th>${t}</th><th>Operação</th><th class="dir" title="Consultores ativos no BD">Qtd</th><th title="Meta = Qtd × este número − redução">Multiplicador</th><th title="Monitorias a menos, ex.: consultor desligado no mês">Redução</th><th class="dir">Meta</th><th class="dir">M. feitas</th><th class="dir" title="Média de monitorias por consultor monitorado (inteiro)">Média/cons.</th><th class="dir">Feedback</th><th class="dir">Entrega</th><th>Status</th><th></th></tr></thead>`;
  f.innerHTML = `<header class="cab-card"><span class="icb">${G.ic('target')}</span><div><h2>Metas de monitoria · ${mesTxt(mt._mes || est.mes)}</h2><p>${mt._de && mt._de !== mt._mes ? `<b>Este mês ainda não tem metas próprias:</b> mostrando as de ${mesTxt(mt._de)}. Ao salvar, ficam gravadas só para ${mesTxt(mt._mes)}. ` : mt._de ? 'Metas gravadas para este mês (os outros meses não mudam). ' : ''}Qtd deste mês vem de: <b>${esc(M.qtdOrigem || 'BD')}</b>. Só aparecem monitores e supervisores ativos em ${mesTxt(mt._mes || est.mes)}. Como na planilha META: <b>Meta = Qtd × monitorias por consultor − redução</b>. Sem número digitado vale ${PADRAO_N.sup} para supervisor e ${PADRAO_N.mon} para monitor. Qtd = consultores ativos da equipe (supervisor) ou da operação (monitor), pelo BD; clique no número para trocar.</p></div></header>
    <datalist id="mmOps">${opsK.map(k => `<option value="${esc(M.opsNome[k])}">`).join('')}</datalist>
    <h3 class="q-mm-t q-mm-resp">Monitor responsável por célula · ${mesTxt(M.mes)}</h3>
    <p class="dica">Vale de ${mesTxt(M.mes)} em diante, até você trocar de novo. Os meses anteriores continuam com quem estava.</p>
    <div class="mm-resp">${opsK.map(k => { const cel = M.opsNome[k], r = respCelula(mt, M.mes, cel, M.doMes, M.P), nomes = [...new Set(M.linhasMon.map(l => tituloNome(l.nome)).concat(r && !r.auto ? [r.nome] : []))].sort(cmpTxt); return `<label class="campo"><span>${esc(cel)}</span><select data-resp="${esc(k)}"><option value="">Automático${r && r.auto ? ' (' + esc(r.nome) + ')' : ''}</option>${nomes.map(n => `<option${r && !r.auto && n === r.nome ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select><small class="dica">${r && !r.auto ? (r.de === M.mes ? 'definido neste mês' : 'desde ' + mesTxt(r.de)) : 'quem mais monitorou a célula no mês'}</small></label>`; }).join('')}</div>
    ${(() => { const pm = papeisManuais()[M.mes] || {}, xs = Object.entries(pm); return `<p class="dica mm-papeis">O papel de cada pessoa vem do histórico do mês (coluna de tipo da base, BD de ${mesTxt(M.mes)} e monitor responsável). Use ${G.ic('up', '')}/${G.ic('down', '')} para mover alguém entre monitores e supervisores. <label class="ck mm-fx"><input type="checkbox" id="mmFaixa" checked> aplicar também aos outros meses (para monitor: ${mesTxt(M.mes)} e anteriores; para supervisor: ${mesTxt(M.mes)} em diante)</label>${xs.length ? ' Definido à mão neste mês: ' + xs.map(([n, t]) => `<span class="mm-pp">${esc(n)} = ${esc(t.toLowerCase())} <button type="button" class="btn btn-sec btn-mini" data-despapel="${esc(n)}">desfazer</button></span>`).join(' ') : ''}${papeisFaixa().length ? ' Regras de papel: ' + papeisFaixa().map((x, i) => `<span class="mm-pp">${esc(x.nome)} = ${esc(x.papel.toLowerCase())} ${x.ate ? 'até ' + mesTxt(x.ate) : 'a partir de ' + mesTxt(x.de)} <button type="button" class="btn btn-sec btn-mini" data-desfx="${i}">desfazer</button></span>`).join(' ') : ''}</p>`; })()}
    <h3 class="q-mm-t q-mm-mon">Meta monitores</h3>
    <div class="tabela-wrap"><table class="tabela mm-tab" id="mmMon">${cab('Nome monitor')}<tbody>${M.linhasMon.map(l => linha(l, false)).join('') || `<tr><td colspan="12" class="dica">Nenhum monitor encontrado ${M.temADM ? 'no BD ADM (cargo com MONITOR ou QUALIDADE)' : 'na base'}.</td></tr>`}</tbody></table></div>
    <div class="mm-add"><input id="mmNovoNome" placeholder="Nome do monitor"><input id="mmNovoOp" list="mmOps" placeholder="Operação"><button type="button" class="btn btn-sec btn-mini" id="mmAdd">${G.ic('plus', '')}Adicionar monitor ou operação</button></div>
    <h3 class="q-mm-t q-mm-sup">Meta supervisores</h3>
    <div class="tabela-wrap"><table class="tabela mm-tab" id="mmSup">${cab('Nome supervisor')}<tbody>${M.linhasSup.map(l => linha(l, true)).join('')}</tbody></table></div>
    ${M.naoId.length ? `<details class="mm-aj"><summary>${M.naoId.length} valor(es) da coluna de avaliador não batem com ninguém do ${M.temADM ? 'BD ADM' : 'BD'}</summary><p class="dica">${M.naoId.slice(0, 30).map(([v, n]) => `${esc(v)} (${n})`).join(' · ')}</p></details>` : ''}
    <div id="mmFora"></div>
    <div class="mm-tot"><label class="campo"><span>Nota meta (%)</span><input type="number" min="0" max="100" id="mmNota" value="${mt.nota || META}"></label>
      <label class="campo"><span>META SUPER (total, opcional)</span><input type="number" min="0" id="mmTotSup" value="${mt.totSup ?? ''}" placeholder="soma: ${M.linhasSup.reduce((a, l) => a + l.meta, 0)}"></label>
      <label class="campo"><span>META MONITOR (total, opcional)</span><input type="number" min="0" id="mmTotMon" value="${mt.totMon ?? ''}" placeholder="soma: ${M.linhasMon.reduce((a, l) => a + l.meta, 0)}"></label></div>
    <div class="dlg-rod"><small class="msg"></small><span><button class="btn btn-sec" value="cancelar" formnovalidate>Cancelar</button> <button type="button" class="btn btn-pri" id="mmOk">${G.ic('check')}Salvar metas</button></span></div>`;
  G.icones(f); document.getElementById('dlgMetaMon').showModal();
  const calc = tr => { const qi = tr.querySelector('.mm-q'), ni = tr.querySelector('.mm-n'), q = qi && qi.value.trim() !== '' ? +qi.value : +tr.dataset.q || 0, fe = +tr.dataset.f || 0, n = ni.value.trim() !== '' ? +ni.value : +tr.dataset.p || 0, r = +tr.querySelector('.mm-r').value || 0, meta = n ? Math.max(0, q * n - r) : 0; tr.querySelector('.mm-final').textContent = meta || ''; const p = meta ? fe / meta : null; tr.querySelector('.mm-ent').innerHTML = p === null ? '' : `<b style="color:${p >= 1 ? '#1baf7a' : '#d03b3b'}">${fmt(p * 100, 2)}%</b>`; tr.querySelector('.mm-st').innerHTML = `<span class="q-st ${!meta || fe >= meta ? 'ok' : 'nao'}">${!meta || fe >= meta ? 'OK' : 'NÃO ENTREGOU'}</span>`; };
  const ligar = tr => { tr.querySelectorAll('input, select').forEach(i => { i.oninput = i.onchange = () => { if (i.classList.contains('mm-op') && tr.dataset.tipo === 'mon') { const o = i.value.trim() || tr.dataset.op0; tr.dataset.q = o ? (M.consPorOp || {})[chaveOp(o)] || 0 : 0; const qi = tr.querySelector('.mm-q'); if (qi) qi.placeholder = tr.dataset.q; } calc(tr); }; }); calc(tr); };
  f.querySelectorAll('tr[data-k]').forEach(ligar);
  const extras = [...(mt.extra || [])];
  const fora = new Set(mt.fora || []);
  const pintarFora = () => { const el = document.getElementById('mmFora'); if (!el) return; const xs = [...fora]; el.innerHTML = xs.length ? `<details class="mm-aj"><summary>${xs.length} linha(s) excluída(s) das metas</summary><div class="mm-fora">${xs.map(k => `<span>${esc(tituloNome((mt.foraNome || {})[k] || k.replace(/^(sup|mon):/, '')))} <small>${k.startsWith('sup:') ? 'supervisor' : 'monitor'}</small><button type="button" class="btn btn-sec btn-mini" data-volta="${esc(k)}">Restaurar</button></span>`).join('')}</div><p class="dica">Quem for restaurado volta para a tabela ao salvar.</p></details>` : ''; el.querySelectorAll('[data-volta]').forEach(b => b.onclick = () => { fora.delete(b.dataset.volta); pintarFora(); }); };
  const nomesFora = Object.assign({}, mt.foraNome || {});
  const ligarDel = bt => bt.onclick = () => {
    const tr = bt.closest('tr'), nome = tr.dataset.nome, pk = tr.dataset.pk, opI = tr.querySelector('.mm-op'), op = opI ? (opI.value.trim() || opI.placeholder) : '';
    // tira também a operação acrescentada à mão (se houver); a linha vai para "excluídas" e pode ser restaurada
    const i = extras.findIndex(x => mesmoNome(x.nome, nome) && pk.endsWith('|' + chaveOp(x.op || ''))); if (i >= 0) extras.splice(i, 1);
    if (!tr.dataset.manual) { fora.add(pk); nomesFora[pk] = nome + (tr.dataset.tipo === 'mon' && op && !/escolha/.test(op) ? ' · ' + op : ''); }
    f.querySelectorAll(`tr[data-pk="${CSS.escape(pk)}"]`).forEach(x => x.remove()); pintarFora();
  };
  f.querySelectorAll('.mm-del').forEach(ligarDel);
  const reabrir = () => { document.getElementById('dlgMetaMon').close(); render(); abrirMetasMon(); };
  f.querySelectorAll('.mm-papel').forEach(bt => bt.onclick = () => { const fx = document.getElementById('mmFaixa') && document.getElementById('mmFaixa').checked, nm = tituloNome(bt.closest('tr').dataset.nome).split(' ')[0], para = bt.dataset.para; definirPapel(bt.closest('tr').dataset.nome, para, fx); toast(fx ? `${nm} conta como ${para.toLowerCase()} ${para === 'Monitor' ? 'até' : 'a partir de'} ${mesTxt(M.mes)}` : `${nm} agora conta como ${para.toLowerCase()} em ${mesTxt(M.mes)}`); reabrir(); });
  f.querySelectorAll('[data-despapel]').forEach(bt => bt.onclick = () => { definirPapel(bt.dataset.despapel, ''); reabrir(); });
  f.querySelectorAll('[data-desfx]').forEach(bt => bt.onclick = () => { const D2 = ler(KEY_DES, {}) || {}, mm = D2.metasMon = D2.metasMon || {}; mm.papelFaixa = (mm.papelFaixa || []).filter((_, i) => i !== +bt.dataset.desfx); gravar(KEY_DES, D2); cacheTxt = null; if (window.NUVEM && NUVEM.ativo && NUVEM.ativo()) NUVEM.publicarAgora(); reabrir(); });
  pintarFora();
  document.getElementById('mmAdd').onclick = () => {
    const nome = document.getElementById('mmNovoNome').value.trim(), op = document.getElementById('mmNovoOp').value.trim();
    if (!nome || !op) { f.querySelector('.msg').textContent = 'Informe o nome do monitor e a operação.'; f.querySelector('.msg').className = 'msg erro'; return; }
    extras.push({ nome, op }); const k = 'mon:' + norm(nome) + '|' + chaveOp(op), q = (M.consPorOp || {})[chaveOp(op)] || 0;
    fora.delete(k); pintarFora();
    document.querySelector('#mmMon tbody').insertAdjacentHTML('beforeend', linha({ chave: k, nome, opAuto: op, op, qtdBD: q, feitas: 0, fb: 0, manual: true }, false));
    ligarDel(document.querySelector('#mmMon tbody tr:last-child .mm-del')); G.icones(document.querySelector('#mmMon tbody tr:last-child'));
    ligar(document.querySelector('#mmMon tbody tr:last-child'));
    document.getElementById('mmNovoNome').value = ''; document.getElementById('mmNovoOp').value = '';
  };
  document.getElementById('mmOk').onclick = () => {
    const v = el => { const t = (el && el.value || '').trim(); return t === '' ? null : +t; };
    const novo = { nota: v(document.getElementById('mmNota')) || META, n: {}, red: {}, op: {}, qtd: {}, extra: extras, fora: [...fora], foraNome: Object.fromEntries([...fora].map(k => [k, nomesFora[k] || k])), totSup: v(document.getElementById('mmTotSup')), totMon: v(document.getElementById('mmTotMon')) };
    f.querySelectorAll('tr[data-k]').forEach(tr => { const k = tr.dataset.k, n = v(tr.querySelector('.mm-n')), r = v(tr.querySelector('.mm-r')), qq = v(tr.querySelector('.mm-q')), op = tr.querySelector('.mm-op'); if (n !== null) novo.n[k] = n; if (qq !== null) novo.qtd[k] = qq; if (r) novo.red[k] = r; if (op && op.value.trim()) novo.op[k] = op.value.trim(); });
    // responsável: grava só no mês aberto o que mudou em relação ao que valia
    novo.resp = JSON.parse(JSON.stringify(mt.resp || {}));
    f.querySelectorAll('[data-resp]').forEach(sel => { const k = sel.dataset.resp, atual = respCelula(mt, M.mes, M.opsNome[k], [], M.P), v = sel.value; const antes = atual && !atual.auto ? atual.nome : ''; if (v === antes) return; const m = novo.resp[M.mes] = novo.resp[M.mes] || {}; if (v) m[k] = v; else { delete m[k]; const prev = Object.keys(novo.resp).filter(x => x < M.mes && novo.resp[x] && novo.resp[x][k] && novo.resp[x][k] !== '*auto'); if (prev.length) m[k] = '*auto'; } });
    // o que não está na tela (ex.: pessoa sem monitoria neste mês) continua como estava
    const naTela = new Set([...f.querySelectorAll('tr[data-k]')].map(tr => tr.dataset.k));
    ['n', 'red', 'op', 'qtd'].forEach(c => Object.entries(mt[c] || {}).forEach(([k, x]) => { if (!naTela.has(k) && !(k in novo[c])) novo[c][k] = x; }));
    const D2 = ler(KEY_DES, {}) || {}, mm = D2.metasMon = D2.metasMon || {};
    mm.resp = novo.resp; delete novo.resp; mm.porMes = mm.porMes || {}; mm.porMes[M.mes || est.mes] = novo; // só o mês aberto
    gravar(KEY_DES, D2);
    document.getElementById('dlgMetaMon').close(); render(); toast('Metas de monitoria salvas');
    if (window.NUVEM && NUVEM.ativo && NUVEM.ativo()) NUVEM.publicarAgora();
  };
}

/* ---------------- guia Qualidade: o Dash Qualidade da planilha, na tela ----------------
   Clique no supervisor (média por equipe) ou numa organização filtra a página; no PEC filtra o histórico de ofensores.
   Clicar de novo no mesmo item ou Esc desfaz. */
const ehQualidade = () => ['qualidade', 'supervisao'].includes(document.body.dataset.secao); // a supervisão vê o mesmo Dash, só da equipe dela
const ehSupSec = () => document.body.dataset.secao === 'supervisao';
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !ehQualidade() || !document.getElementById('aba-monitorias').classList.contains('ativo') || document.querySelector('dialog[open]')) return;
  const t = (est.pilhaQ || []).pop(); if (!t) return;
  if (t === 'sup') est.sup = ''; else est[t] = ''; render();
});
function filtroQ(tipo, v) { est.pilhaQ = (est.pilhaQ || []).filter(x => x !== tipo); const atual = tipo === 'sup' ? est.sup : est[tipo];
  if (atual === v || !v) { if (tipo === 'sup') est.sup = ''; else est[tipo] = ''; } else { if (tipo === 'sup') est.sup = v; else est[tipo] = v; est.pilhaQ.push(tipo); } render(); }
/* PEC por consultor: notas por PEC e quantas vezes cada consultor figurou no mesmo PEC (mês, trimestre ou ano).
   Sem PEC escolhido: matriz consultor × PEC. Com PEC: detalhe com os sub-PECs. */
function pecConsultor(dq, org, pecF, card) {
  if (!dq.pecMons || !dq.pecMons.length) return '';
  const fp = v => v === null || v === undefined || !isFinite(v) ? '—' : fmt(v, 1) + '%';
  const avT = est.avPec || 'todos', soRein = !!est.reinPec;
  const disp = dq.meses || [], mesesD = disp.filter(k => k <= est.mes);
  const atalhos = { mes: [est.mes], tri: mesesD.slice(-3), ano: mesesD.filter(k => k.slice(0, 4) === String(est.mes).slice(0, 4)), todos: disp.slice() };
  let mesesP = (est.pecMeses || []).filter(k => disp.includes(k)); if (!mesesP.length) mesesP = atalhos.mes.filter(k => disp.includes(k)); if (!mesesP.length) mesesP = disp.slice(-1);
  mesesP = mesesP.slice().sort(); est._pecSel = mesesP; est._pecAt = atalhos;
  const igual = (x, y) => x.length === y.length && x.every((k, i) => k === y[i]);
  const per = ['mes', 'tri', 'todos', 'ano'].find(k => igual(atalhos[k].slice().sort(), mesesP)) || 'livre';
  const base = dq.pecMons.filter(x => mesesP.includes(x.mes) && (!org || x.cel === org) && (avT === 'todos' || x.t === avT));
  const ordem = PEC_COLS.map(([g]) => g).concat('Outros');
  const nomes = ordem.filter(g => base.some(x => x.ps[g]));
  // por PEC
  const porPec = nomes.map(g => { const xs = base.filter(x => x.ps[g]), cs = {}; xs.forEach(x => { const k = norm(x.nome); cs[k] = (cs[k] || 0) + 1; });
    return { g, n: xs.length, pct: base.length ? xs.length / base.length * 100 : null, cons: Object.keys(cs).length, rein: Object.values(cs).filter(v => v >= 2).length, nota: media_(xs.map(x => x.nota)) }; });
  // itens do PEC escolhido
  const itens = {}; if (pecF) base.forEach(x => (x.ps[pecF] || []).forEach(i => { itens[i] = (itens[i] || 0) + 1; }));
  const itemF = pecF && est.itemPec && itens[est.itemPec] ? est.itemPec : '';
  const tem = x => pecF ? (itemF ? (x.ps[pecF] || []).includes(itemF) : !!x.ps[pecF]) : false;
  // por consultor
  const pc = {}; base.forEach(x => { const k = norm(x.nome); const c = pc[k] = pc[k] || { nome: x.nome, sup: x.sup, cel: x.cel, n: 0, por: {}, notasP: [], itens: {}, meses: new Set() }; c.n++;
    nomes.forEach(g => { if (x.ps[g]) c.por[g] = (c.por[g] || 0) + 1; });
    if (tem(x)) { c.notasP.push(x.nota); c.meses.add(x.mes); (x.ps[pecF] || []).forEach(i => { c.itens[i] = (c.itens[i] || 0) + 1; }); } });
  let lin = Object.values(pc);
  if (pecF) { lin = lin.map(c => ({ ...c, v: c.notasP.length })).filter(c => c.v); if (soRein) lin = lin.filter(c => c.v >= 2); lin.sort((a, b) => b.v - a.v || cmpTxt(a.nome, b.nome)); }
  else { lin = lin.map(c => ({ ...c, tot: Object.values(c.por).reduce((a, b) => a + b, 0), max: Math.max(0, ...Object.values(c.por)) })).filter(c => c.tot); if (soRein) lin = lin.filter(c => c.max >= 2); lin.sort((a, b) => b.max - a.max || b.tot - a.tot || cmpTxt(a.nome, b.nome)); }
  const maxV = Math.max(1, ...lin.map(c => pecF ? c.v : c.max));
  const hc = v => v ? ` class="pj-hc pc-n" style="--h:${Math.round(40 - 40 * Math.min(1, (v - 1) / Math.max(1, maxV - 1)))}"` : ' class="pc-z"';
  const perTxt = mesesP.length === 1 ? mesTxt(mesesP[0]) : per === 'todos' ? 'todos os meses' : per === 'ano' ? 'ano ' + String(est.mes).slice(0, 4) : mesesP.map(mesTxt).join(', ');
  const pills = (attr, atual, ops) => ops.map(([k, t]) => `<button type="button" class="pj-pill${k === atual ? ' sel' : ''}" data-${attr}="${k}">${t}</button>`).join('');
  const resumo = `<div class="pj-tabw pc-res"><table class="pj-tab pj-calor"><thead><tr><th>PEC</th><th>Monitorias com o PEC</th><th>% das monitorias</th><th>Consultores</th><th>Reincidentes (2+)</th><th>Nota média</th></tr></thead><tbody>${porPec.map(p_ => `<tr class="${p_.g === pecF ? 'sel' : ''}" data-pecq="${esc(p_.g)}" tabindex="0"><td><i class="q-pec-dot" style="background:${COR_PEC[p_.g] || '#8a96a8'}"></i>${esc(p_.g)}</td><td>${p_.n}</td><td>${fp(p_.pct)}</td><td>${p_.cons}</td><td>${p_.rein ? `<b class="pc-rein">${p_.rein}</b>` : '0'}</td><td><b class="qd-nota" style="--c:${corNota(p_.nota)}">${fp(p_.nota)}</b></td></tr>`).join('') || '<tr><td colspan="6" class="dica">Nenhum PEC sinalizado no período.</td></tr>'}</tbody></table></div>`;
  const tabela = pecF
    ? `<table class="pj-tab pj-calor" id="pcTab"><thead><tr><th>Consultor</th><th>Supervisor</th><th>Célula</th><th>Monitorias no período</th><th>Vezes no PEC ${esc(pecF)}${itemF ? ' · item' : ''}</th><th>% das monitorias</th><th>Nota média com o PEC</th><th>Sub-PECs</th>${mesesP.length > 1 ? '<th>Meses</th>' : ''}</tr></thead><tbody>${lin.slice(0, 300).map(c => `<tr data-ficha="${esc(c.nome)}" data-sup="${esc(c.sup || '')}" tabindex="0"><td>${esc(tituloNome(c.nome))}</td><td>${esc(tituloNome(c.sup || ''))}</td><td>${esc(c.cel)}</td><td>${c.n}</td><td${hc(c.v)}>${c.v}×</td><td>${fmt(c.v / c.n * 100, 0)}%</td><td><b class="qd-nota" style="--c:${corNota(media_(c.notasP))}">${fp(media_(c.notasP))}</b></td><td class="qd-sub">${Object.entries(c.itens).sort((a, b) => b[1] - a[1]).map(([i, n]) => esc(i) + (n > 1 ? ` <b>(${n}×)</b>` : '')).join('; ') || '—'}</td>${mesesP.length > 1 ? `<td>${[...c.meses].sort().map(k => k.slice(5) + '/' + k.slice(0, 4)).join(', ')}</td>` : ''}</tr>`).join('') || `<tr><td colspan="9" class="dica">Nenhum consultor${soRein ? ' com 2 ou mais ocorrências' : ''} neste PEC no período.</td></tr>`}</tbody></table>`
    : `<table class="pj-tab pj-calor" id="pcTab"><thead><tr><th>Consultor</th><th>Supervisor</th><th>Célula</th><th>Monitorias</th>${nomes.map(g => `<th><button type="button" class="pc-th" data-pecq="${esc(g)}" title="Ver o PEC ${esc(g)}"><i class="q-pec-dot" style="background:${COR_PEC[g] || '#8a96a8'}"></i>${esc(g)}</button></th>`).join('')}<th>Total</th></tr></thead><tbody>${lin.slice(0, 300).map(c => `<tr data-ficha="${esc(c.nome)}" data-sup="${esc(c.sup || '')}" tabindex="0"><td>${esc(tituloNome(c.nome))}</td><td>${esc(tituloNome(c.sup || ''))}</td><td>${esc(c.cel)}</td><td>${c.n}</td>${nomes.map(g => `<td${hc(c.por[g] || 0)}>${c.por[g] ? c.por[g] + '×' : '·'}</td>`).join('')}<td><b>${c.tot}</b></td></tr>`).join('') || `<tr><td colspan="${nomes.length + 5}" class="dica">Nenhum consultor${soRein ? ' com 2 ou mais ocorrências no mesmo PEC' : ' com PEC sinalizado'} no período.</td></tr>`}</tbody></table>`;
  const corpo = `<div class="pc-ctl"><span class="pc-g"><small>Período</small>${pills('perpec', per, [['mes', 'Mês'], ['tri', 'Trimestre'], ['ano', 'Ano'], ['todos', 'Todos']])}</span>
      <span class="pc-g"><small>Avaliador</small>${pills('avpec', avT, [['todos', 'Todos'], ['Monitor', 'Monitor'], ['Supervisor', 'Supervisor']])}</span>
      ${pecF && Object.keys(itens).length ? `<label class="pc-g"><small>Sub-PEC</small><select id="pcItem"><option value="">Todos os itens</option>${Object.entries(itens).sort((a, b) => b[1] - a[1]).map(([i, n]) => `<option value="${esc(i)}"${i === itemF ? ' selected' : ''}>${esc(i)} (${n})</option>`).join('')}</select></label>` : ''}
      <label class="pc-chk"><input type="checkbox" id="pcRein"${soRein ? ' checked' : ''}> Só reincidentes (2+ no mesmo PEC)</label>
      <input type="search" id="pcBusca" class="pc-busca" placeholder="Buscar consultor ou supervisor" value="${esc(est.buscaPec || '')}"></div>
    <div class="qd-mesq pc-meses"><small>Meses</small>${disp.map(k => `<button type="button" class="pj-pill${mesesP.includes(k) ? ' sel' : ''}" data-pecm="${k}">${mesTxt(k)}</button>`).join('')}<span class="pj-esc">clique para marcar ou desmarcar vários</span></div>
    ${resumo}
    <h4 class="pc-h">${pecF ? `PEC ${esc(pecF)}${itemF ? ' · ' + esc(itemF) : ''} · ${lin.length} consultor(es)` : `Consultor × PEC · ${lin.length} consultor(es) · clique no PEC para ver os sub-PECs`} <small>${esc(perTxt)} · ${base.length} monitoria(s)</small></h4>
    <div class="pj-tabw qd-hist pc-tab">${tabela}</div>${lin.length > 300 ? `<p class="dica">Mostrando 300 de ${lin.length} consultores.</p>` : ''}`;
  return card('qdPecCons', 12, 'users', 'PEC por consultor', 'Nota média e quantas vezes cada consultor figurou no mesmo PEC · clique no PEC para filtrar, na linha para abrir a ficha', corpo);
}
function qualDash(dq, meses, porMes, sups) {
  const fp = (v, d = 2) => v === null || v === undefined || !isFinite(v) ? '—' : fmt(v, d) + '%';
  const at = (a, b) => b ? a / b * 100 : null;
  const atSup = at(dq.feitasSup, dq.somaMetaSup), atMon = at(dq.feitasMon, dq.somaMetaMon), atGer = at(dq.feitasGeral, dq.metaGeral);
  const card = (id, span, ic, tit, sub, corpo) => `<article class="pj-c pj-s${span}" id="${id}"><header><span class="pj-ic">${G.ic(ic)}</span><div><h3>${tit}</h3>${sub ? `<p>${sub}</p>` : ''}</div></header>${corpo}</article>`;
  const anelQ = (tit, n, pct, cor) => `<div class="qd-anel">${DB.anel({ pct: Math.min(1, (pct || 0) / 100), titulo: tit, centro: fmt(n, 0), sub: fp(pct), cor })}</div>`;
  const org = est.orgQ || '', pecF = est.pecQ || '';
  const chips = [est.sup && ['sup', 'Supervisor: ' + tituloNome(est.sup)], org && ['orgQ', 'Organização: ' + org], pecF && ['pecQ', 'PEC: ' + pecF]].filter(Boolean);
  const top = dq.top.filter(x => !org || rotOrg(x.op) === org), ofe = dq.ofe.filter(x => !org || rotOrg(x.op) === org);
  const hist = dq.hist.filter(x => (!pecF || x.pec === pecF) && (!org || x.cel === org));
  const rank = (xs, ruim) => `<div class="pj-tabw qd-rank"><table class="pj-tab"><thead><tr><th>Top</th><th>Consultor</th><th>Supervisor</th><th>Organização</th><th>Monitor responsável</th><th>Média nota final</th></tr></thead><tbody>${xs.map((x, i) => `<tr data-ficha="${esc(x.nome)}" tabindex="0"><td>${i + 1}</td><td>${esc(tituloNome(x.nome))}</td><td>${esc(tituloNome(x.sup).split(' ').slice(0, 2).join(' '))}</td><td>${esc(rotOrg(x.op))}</td><td>${esc(tituloNome(x.resp || ''))}</td><td><b class="qd-nota" style="--c:${corNota(x.v)}">${fp(x.v)}</b></td></tr>`).join('') || `<tr><td colspan="6" class="dica">Sem consultores${org ? ' nesta organização' : ''}.</td></tr>`}</tbody></table></div>`;
  const pecsTot = {}; dq.hist.filter(x => !org || x.cel === org).forEach(x => { pecsTot[x.pec] = (pecsTot[x.pec] || 0) + x.n; });
  const html = `<section class="pj-hero">
    <div class="pj-hero-top"><div><small>Dash Qualidade · fechamento</small><h1>${mesTxt(est.mes)}</h1><p>Último lançamento: <b>${dq.ultima ? dataBR(dq.ultima) : '—'}</b>${dq.impEm ? ` · base importada em ${new Date(dq.impEm).toLocaleDateString('pt-BR')} ${new Date(dq.impEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''} · ${dq.total} monitoria(s)</p></div>
      <div class="pj-filtros"><label>Mês/Ano<select id="qdMes">${meses.filter(m => porMes[m]).map(m => `<option value="${m}"${m === est.mes ? ' selected' : ''}>${mesTxt(m)}</option>`).join('')}</select></label>
      <label>Supervisor<select id="qdSup"><option value="">Todos</option>${sups.map(s_ => `<option value="${esc(s_)}"${s_ === est.sup ? ' selected' : ''}>${esc(tituloNome(s_))}</option>`).join('')}</select></label>
      ${ehSupSec() ? `<label>&nbsp;<span class="qd-bts"><button type="button" class="pj-btn" id="monNova" data-perm="monitorar">${G.ic('plus')} Lançar monitoria</button><button type="button" class="pj-btn" id="monFb" data-perm="monitorar">${G.ic('clipboard')} Lançar feedback</button><button type="button" class="pj-btn" id="monHist">${G.ic('layers')} Histórico</button></span></label>` : ''}</div></div>
    <div class="pj-kpis">
      <div class="pj-k gk"><small>Meta supervisor</small><b>${fmt(dq.metaSup, 0)}</b><span class="db-delta neutro">ating. ${fp(atSup)}</span></div>
      <div class="pj-k gk"><small>Meta monitor</small><b>${fmt(dq.metaMon, 0)}</b><span class="db-delta neutro">ating. ${fp(atMon)}</span></div>
      <div class="pj-k gk"><small>Meta geral</small><b>${fmt(dq.metaGeral, 0)}</b><span class="db-delta neutro">ating. ${fp(atGer)}</span></div>
      <div class="pj-k gk"><small>Nota geral</small><b>${fp(dq.md)}</b>${DB.delta(dq.md === null ? null : dq.md / 100, dq.mdAnt === null ? null : dq.mdAnt / 100, 1, 'pct')}</div>
      <div class="pj-k gk"><small>Nota supervisores</small><b>${fp(dq.notaSup)}</b><span class="db-delta neutro">${dq.nSup} monitorias</span></div>
      <div class="pj-k gk"><small>Nota monitores</small><b>${fp(dq.notaMon)}</b><span class="db-delta neutro">${dq.nMon} monitorias</span></div>
      <div class="pj-k gk"><small>Feedback realizado</small><b>${dq.fb.tot ? fmt(dq.fb.ok / dq.fb.tot * 100, 0) + '%' : '—'}</b><span class="db-delta neutro">${dq.fb.ok} de ${dq.fb.tot}</span></div>
    </div>
    <div class="pj-chips">${chips.length ? chips.map(([k, t]) => `<button type="button" class="pj-chip" data-tiraq="${k}">${esc(t)} <b>×</b></button>`).join('') + '<span class="pj-esc"><kbd>Esc</kbd> desfaz o último filtro</span>' : '<span class="pj-esc">Clique numa equipe, organização ou PEC para filtrar · clique de novo ou <kbd>Esc</kbd> para desfazer</span>'}</div>
  </section>
  <div id="monFormWrap"></div>
  <div class="pj-g12">
    ${card('qdAt', 6, 'target', 'Atingimento', 'Monitorias lançadas ÷ meta (como no Dash Qualidade)', `<div class="qd-aneis">${anelQ('Geral', dq.feitasGeral, atGer, 'var(--marca)')}${anelQ('Supervisor', dq.feitasSup, atSup, COR_SUP)}${anelQ('Monitor', dq.feitasMon, atMon, COR_MON)}</div>`)}
    ${card('qdOrg', 6, 'layers', 'Nota · Supervisor × Monitor', 'Por organização · clique na organização para filtrar rankings, fechamentos e ofensores', `<div class="pj-gr" id="qdOrgG"></div>`)}
    ${dq.pecs.length ? card('qdPec', 12, 'chart', 'PEC', 'Média da nota final das monitorias com o PEC = "Sim" (sem nenhuma, 100%) · clique no PEC para ver o histórico de ofensores', `<div class="qd-pecg">${dq.pecs.map(p_ => { const v = p_.v * 100, cor = COR_PEC[p_.k] || '#8a96a8', oc = pecsTot[p_.k] || 0; return `<button type="button" class="qd-pec${pecF === p_.k ? ' sel' : ''}" style="--c:${cor}" data-pecq="${esc(p_.k)}"><span class="qd-pec-n">PEC ${esc(p_.k)}</span>${DB.anel({ pct: Math.min(1, v / 100), centro: fmt(v, 1) + '%', cor: v >= 90 ? 'var(--s3)' : v >= 80 ? cor : '#d03b3b' })}<span class="qd-pec-i">${p_.n !== undefined ? `<b>${p_.n}</b> Sim · <b>${p_.nao}</b> Não` : ''}</span><span class="qd-pec-o">${oc ? `${oc} ocorrência(s) no mês` : 'sem ocorrências'}</span></button>`; }).join('')}</div>`) : ''}
    ${card('qdSupFb', 6, 'users', 'Supervisor × Feedback', 'Monitorias lançadas e feedbacks realizados por supervisor', `<div class="pj-gr" id="qdSupFbG"></div>`)}
    ${card('qdEq', 6, 'award', 'Média por equipe · Supervisor', 'Nota média de todas as monitorias da equipe · clique para filtrar', `<div class="pj-gr" id="qdEqG"></div>`)}
    ${card('qdMonFb', 4, 'headset', 'Monitorias × Feedback', 'Por monitor', `<div class="pj-gr" id="qdMonFbG"></div>`)}
    ${card('qdMonEq', 5, 'headset', 'Nota · Monitor por supervisor', 'Nota dada pelos monitores a cada equipe', `<div class="pj-gr" id="qdMonEqG"></div>`)}
    ${card('qdMon', 3, 'star', 'Nota monitor', 'Média das notas dadas', `<div class="pj-gr" id="qdMonG"></div>`)}
    ${dq.ops.filter(o => !org || o.o === org).map(o => card('qdF' + norm(o.o).replace(/[^a-z]/g, ''), 12, 'activity', 'Fechamentos · ' + esc(o.o), `Nota média por mês · nota ${dq.ano}: <b>${fp(o.ano)}</b>`, `<div class="qd-fech"><div class="pj-gr" id="qdF${norm(o.o).replace(/[^a-z]/g, '')}G"></div><div class="qd-ano">${DB.anel({ pct: Math.min(1, (o.ano || 0) / 100), titulo: 'Nota ano', centro: fp(o.ano, 1), cor: 'var(--g-atual)' })}</div></div>`)).join('')}
    ${(() => { // comparativo: até 3 meses escolhidos (padrão: os 3 últimos)
      const disp = dq.meses || []; let sel = (est.compQ || []).filter(k => disp.includes(k)); if (!sel.length) sel = disp.slice(-3); sel = sel.slice().sort();
      est._compSel = sel;
      return card('qdComp', 12, 'layers', 'Comparativo', 'Nota de monitor × supervisor em cada organização · escolha até 3 meses', `<div class="qd-mesq">${disp.map(k => `<button type="button" class="pj-pill${sel.includes(k) ? ' sel' : ''}" data-compm="${k}">${k.slice(0, 4)}/${+k.slice(5)}</button>`).join('')}</div>
        <div class="qd-comp">${['Admissão', 'Serviços'].map(g => { const os = dq.ops.filter(o => o.o.startsWith(g) && (!org || o.o === org)); if (!os.length) return ''; return `<div class="qd-comp-l"><h4>${g}</h4><div class="qd-comp-g" style="grid-template-columns:repeat(${sel.length},minmax(0,1fr))">${sel.map((k, i) => `<div><small>${mesTxt(k)}</small><div class="pj-gr" id="qdC${g[0]}${i}"></div></div>`).join('')}</div></div>`; }).join('')}</div>`); })()}
    ${card('qdTop', 6, 'trophy', 'Top monitorias', `${dq.cem >= 15 ? dq.cem + ' consultores com 100% de média' : 'Maiores médias de nota final'} · clique para abrir a ficha`, rank(top))}
    ${card('qdOfe', 6, 'alert', 'Top ofensores', 'Menores médias de nota final · clique para abrir a ficha', rank(ofe, true))}
    ${(() => { // histórico de ofensores: um ou vários meses (padrão: o mês do Dash)
      const disp = dq.meses || []; let sel = (est.histM || []).filter(k => disp.includes(k)); if (!sel.length) sel = disp.includes(est.mes) ? [est.mes] : disp.slice(-1); sel = sel.slice().sort(); est._histSel = sel;
      const agH = {}; (dq.pecMons || []).filter(x => sel.includes(x.mes) && (!org || x.cel === org)).forEach(x => Object.entries(x.ps).forEach(([g, its]) => its.forEach(it => { const k = g + '|' + norm(x.nome) + '|' + it; const h = agH[k] = agH[k] || { pec: g, nome: x.nome, sup: x.sup, cel: x.cel, item: it, n: 0, meses: new Set() }; h.n++; h.meses.add(x.mes); })));
      const todosH = Object.values(agH).sort((a, b) => b.n - a.n || cmpTxt(a.pec, b.pec) || cmpTxt(a.nome, b.nome));
      if (!todosH.length && !disp.length) return '';
      const tot = {}; todosH.forEach(x => { tot[x.pec] = (tot[x.pec] || 0) + x.n; });
      const hs = todosH.filter(x => !pecF || x.pec === pecF), vm = sel.length > 1;
      const perTxt = sel.length === disp.length && disp.length > 1 ? 'todos os meses' : sel.map(mesTxt).join(', ');
      return card('qdHist', 12, 'search', 'Speech analytics · histórico de ofensores', `${hs.reduce((a, x) => a + x.n, 0)} ocorrência(s)${pecF ? ' no PEC ' + esc(pecF) : ''} · ${esc(perTxt)} · clique nos meses (vários) e no PEC para filtrar`,
        `<div class="qd-mesq"><button type="button" class="pj-pill${sel.length === disp.length ? ' sel' : ''}" data-histm="*">Todos</button>${disp.map(k => `<button type="button" class="pj-pill${sel.includes(k) ? ' sel' : ''}" data-histm="${k}">${mesTxt(k)}</button>`).join('')}</div>
        <div class="qd-pecs">${Object.entries(tot).sort((a, b) => b[1] - a[1]).map(([p_, n]) => `<button type="button" class="pj-pill${p_ === pecF ? ' sel' : ''}" data-pecq="${esc(p_)}"><i class="q-pec-dot" style="background:${COR_PEC[p_] || '#8a96a8'}"></i>${esc(p_)} <b>${n}</b></button>`).join('')}</div>
        <div class="pj-tabw qd-hist"><table class="pj-tab"><thead><tr><th>PEC</th><th>Colaborador</th><th>Supervisor</th><th>Célula</th><th>Sub-PEC</th>${vm ? '<th>Meses</th>' : ''}<th>Volume</th></tr></thead><tbody>${hs.slice(0, 300).map(x => `<tr data-ficha="${esc(x.nome)}" tabindex="0"><td><i class="q-pec-dot" style="background:${COR_PEC[x.pec] || '#8a96a8'}"></i>${esc(x.pec)}</td><td>${esc(String(x.nome).toUpperCase())}</td><td>${esc(String(x.sup || '').toUpperCase())}</td><td>${esc(x.cel)}</td><td class="qd-sub">${esc(x.item)}</td>${vm ? `<td>${[...x.meses].sort().map(mesTxt).join(', ')}</td>` : ''}<td>${x.n}</td></tr>`).join('') || `<tr><td colspan="7" class="dica">Nenhuma ocorrência nos meses escolhidos.</td></tr>`}</tbody></table></div>${hs.length > 300 ? `<p class="dica">Mostrando 300 de ${hs.length} linhas.</p>` : ''}`); })()}
  </div>
  ${secaoIA()}`;
  const depois = () => {
    const el = id => document.getElementById(id), f1 = v => fmt(v, 1) + '%', f0 = v => fmt(v, 0);
    const primeiro = ls => { const pr = ls.map(l => tituloNome(l.nome || l.s).split(' ')[0]); return pr.map((p_, i) => pr.filter(x => x === p_).length > 1 && ls[i].op ? p_ + ' ' + (/uva/i.test(ls[i].op) ? 'UVA' : 'UJ') : p_); };
    const clicavel = (box, n, f) => { if (!box) return; box.querySelectorAll('.g-col').forEach((g, i) => { g.style.cursor = 'pointer'; g.onclick = () => f(Math.floor(i / n)); }); };
    const os = dq.ops.filter(o => o.sup !== null || o.mon !== null);
    if (el('qdOrgG')) { DB.agrupadas(el('qdOrgG'), os.map(o => o.o), [{ nome: 'Monitor', cor: COR_MON, valores: os.map(o => o.mon) }, { nome: 'Supervisor', cor: COR_SUP, valores: os.map(o => o.sup) }], { fmt: f1, max: 110, altura: 230 }); clicavel(el('qdOrgG'), 2, i => filtroQ('orgQ', os[i].o)); }
    if (el('qdSupFbG')) DB.linhasCat(el('qdSupFbG'), primeiro(dq.sl), [{ nome: 'Monitorias lançadas', cor: COR_LANC, valores: dq.sl.map(l => l.feitas) }, { nome: 'Feedback realizado', cor: COR_FB, valores: dq.sl.map(l => l.fb) }], { altura: 220, min: 0, fmt: f0, curto: f0, rotFora: true });
    if (el('qdEqG')) { DB.agrupadas(el('qdEqG'), primeiro(dq.se), [{ nome: 'Média da equipe', cor: COR_SUP, valores: dq.se.map(l => l.mediaEquipe) }], { fmt: v => fmt(v, 2) + '%', max: 110, altura: 220 }); clicavel(el('qdEqG'), 1, i => filtroQ('sup', dq.se[i].nome)); }
    if (el('qdMonFbG')) DB.agrupadas(el('qdMonFbG'), primeiro(dq.ml), [{ nome: 'Lançadas', cor: COR_MON, valores: dq.ml.map(l => l.feitas) }, { nome: 'Feedback', cor: COR_FB, valores: dq.ml.map(l => l.fb) }], { fmt: f0, altura: 220 });
    if (el('qdMonEqG')) DB.agrupadas(el('qdMonEqG'), dq.eqMon.map(x => tituloNome(x.s).split(' ')[0].toUpperCase()), [{ nome: 'Nota dos monitores', cor: COR_MON, valores: dq.eqMon.map(x => x.v) }], { fmt: v => fmt(v, 2) + '%', max: 110, altura: 220 });
    if (el('qdMonG')) DB.agrupadas(el('qdMonG'), primeiro(dq.ml), [{ nome: 'Nota', cor: COR_MON, valores: dq.ml.map(l => l.notaDada) }], { fmt: v => fmt(v, 2) + '%', max: 110, altura: 220 });
    dq.ops.forEach(o => { const id = 'qdF' + norm(o.o).replace(/[^a-z]/g, '') + 'G'; const s_ = o.serie.filter(x => x.v !== null); if (el(id)) DB.linhasCat(el(id), s_.map(x => x.k.slice(0, 4) + '/' + (+x.k.slice(5))), [{ nome: 'Nota', cor: /uva/i.test(o.o) ? 'var(--g-uva)' : 'var(--g-uj)', valores: s_.map(x => x.v) }], { altura: 170, fmt: f1, curto: v => fmt(v, 2) + '%', rotFora: true }); });
    ['Admissão', 'Serviços'].forEach(g => { const os2 = dq.ops.filter(o => o.o.startsWith(g) && (!org || o.o === org)); if (!os2.length) return; (est._compSel || []).forEach((k, i) => { const box = el('qdC' + g[0] + i); const de = o => (o.tri || []).find(t => t.k === k) || {}; if (box) DB.agrupadas(box, os2.map(o => o.o), [{ nome: 'Monitor', cor: COR_MON, valores: os2.map(o => de(o).mon ?? null) }, { nome: 'Supervisor', cor: COR_SUP, valores: os2.map(o => de(o).sup ?? null) }], { fmt: v => fmt(v, 2) + '%', max: 110, altura: 190 }); }); });
    raiz.querySelectorAll('[data-compm]').forEach(x => x.onclick = () => { let sel = (est._compSel || []).slice(); const k = x.dataset.compm;
      if (sel.includes(k)) { if (sel.length === 1) return; sel = sel.filter(y => y !== k); } else { if (sel.length >= 3) { toast('Escolha no máximo 3 meses: desmarque um antes.'); return; } sel.push(k); }
      est.compQ = sel; render(); });
    raiz.querySelectorAll('[data-ficha]').forEach(x => { const ir = () => A.abrirFicha && A.abrirFicha(x.dataset.ficha); x.onclick = ir; x.onkeydown = e => { if (e.key === 'Enter') ir(); }; });
    raiz.querySelectorAll('[data-pecq]').forEach(x => x.onclick = () => filtroQ('pecQ', x.dataset.pecq));
    raiz.querySelectorAll('[data-histm]').forEach(x => x.onclick = () => { const k = x.dataset.histm, disp = dq.meses || []; let sel = (est._histSel || []).slice();
      if (k === '*') sel = sel.length === disp.length ? [est.mes] : disp.slice(); else if (sel.includes(k)) { if (sel.length === 1) return; sel = sel.filter(y => y !== k); } else sel.push(k);
      est.histM = sel; render(); });
    raiz.querySelectorAll('[data-perpec]').forEach(x => x.onclick = () => { est.pecMeses = ((est._pecAt || {})[x.dataset.perpec] || []).slice(); render(); });
    raiz.querySelectorAll('[data-pecm]').forEach(x => x.onclick = () => { const k = x.dataset.pecm; let sel = (est._pecSel || []).slice(); if (sel.includes(k)) { if (sel.length === 1) return; sel = sel.filter(y => y !== k); } else sel.push(k); est.pecMeses = sel; render(); });
    raiz.querySelectorAll('[data-avpec]').forEach(x => x.onclick = () => { est.avPec = x.dataset.avpec; render(); });
    if (el('pcRein')) el('pcRein').onchange = e => { est.reinPec = e.target.checked; render(); };
    if (el('pcItem')) el('pcItem').onchange = e => { est.itemPec = e.target.value; render(); };
    if (el('pcBusca')) { el('pcBusca').oninput = e => { const q = norm(e.target.value); est.buscaPec = e.target.value; raiz.querySelectorAll('#pcTab tbody tr[data-ficha]').forEach(tr => { tr.hidden = q && !norm(tr.dataset.ficha + ' ' + (tr.dataset.sup || '')).includes(q); }); }; if (est.buscaPec) el('pcBusca').oninput({ target: el('pcBusca') }); }
    raiz.querySelectorAll('[data-tiraq]').forEach(x => x.onclick = () => filtroQ(x.dataset.tiraq, ''));
    el('qdMes').onchange = e => { est.mes = e.target.value; est.mesManual = true; render(); };
    el('qdSup').onchange = e => filtroQ('sup', e.target.value);
    if (el('monNova')) el('monNova').onclick = () => { est.editando = null; est.form = true; formulario(); };
    if (el('monFb')) el('monFb').onclick = () => formFeedback();
    if (el('monHist')) el('monHist').onclick = () => { const f = document.getElementById('hiFechar'); if (f) f.click(); else abrirHistorico(); };
    raiz.querySelectorAll('.ia-ficha[data-nome]').forEach(x => x.onclick = () => A.abrirFicha && A.abrirFicha(x.dataset.nome));
  };
  return { html, depois };
}

// formulários de lançamento: abrem na guia ativa (Monitorias ou a Minha área da supervisão)
const wrapForm = () => document.querySelector('.painel.ativo #monFormWrap') || document.getElementById('monFormWrap');
A.lancarMonitoria = () => { est.editando = null; est.form = true; formulario(); };
A.lancarFeedback = () => formFeedback();
A.historicoMonitorias = () => abrirHistorico();
function render() {
  lista = ler(KEY, []) || [];
  const tudo = todas();
  const porMes = {}; tudo.forEach(m => { const k = (m.data || '').slice(0, 7); (porMes[k] = porMes[k] || []).push(m); });
  const meses = [...new Set(Object.keys(porMes).concat(hoje().slice(0, 7), auditoriasIA().map(x => x.mes)))].filter(Boolean).sort().reverse(); // meses só com auditoria da IA também aparecem
  if (!meses.includes(est.mes)) est.mes = meses[0];
  // no Dash (Qualidade/Supervisão) abre no último mês com monitoria, a não ser que a pessoa tenha escolhido o mês
  if (ehQualidade() && !porMes[est.mes] && !est.mesManual) { const m1 = meses.find(m => porMes[m]); if (m1) est.mes = m1; }
  const doMes = porMes[est.mes] || [];
  const sups = [...new Set(doMes.map(m => m.supervisor).filter(supValido))].sort(cmpTxt);
  // filtro de supervisor que não existe no mês escolhido (ex.: ficou de outro mês): solta para não esconder o mês inteiro
  if (ehQualidade() && est.q) est.q = ''; // o Dash não tem campo de busca: uma busca antiga não pode esconder dados
  if (ehQualidade() && est.sup && doMes.length && !sups.includes(est.sup)) { est.sup = ''; est.pilhaQ = (est.pilhaQ || []).filter(x => x !== 'sup'); }
  // busca: nome, matrícula, supervisor, avaliador e campos da planilha; cruza com o BD (matrícula, login, nome completo)
  const qn = norm(est.q || '').trim();
  let alvoBD = null;
  if (qn && A.identificarConsultor) { const c = A.identificarConsultor(est.q.trim()); if (c) alvoBD = c; }
  const casa = m => { if (!qn) return true; if (alvoBD) return norm(m.nome) === norm(alvoBD.nome) || (alvoBD.mat && String(m.matricula) === String(alvoBD.mat)) || mesmoNome(m.nome, alvoBD.nome); /* consultor identificado no BD: só as monitorias dele */ const t = norm([m.nome, m.matricula, m.supervisor, m.avaliador, m.canal, m.atendimento, ...Object.values(m.campos || {})].join(' ')); if (qn.split(' ').every(p => t.includes(p))) return true; return !!alvoBD && (norm(m.nome) === norm(alvoBD.nome) || (alvoBD.mat && String(m.matricula) === String(alvoBD.mat)) || mesmoNome(m.nome, alvoBD.nome)); };
  const f_ = m => (!est.sup || m.supervisor === est.sup) && casa(m);
  const filtro = doMes.filter(f_).sort((a, b) => b.data.localeCompare(a.data) || (b.criadoEm || '').localeCompare(a.criadoEm || ''));
  const mesAnt = meses[meses.indexOf(est.mes) + 1];
  const ant = (porMes[mesAnt] || []).filter(f_);
  const mesesAsc = meses.filter(m => porMes[m]).reverse().slice(-12);
  const pm = {}; mesesAsc.forEach(m => { pm[m] = porMes[m].filter(f_); });
  const dash = filtro.length ? dashboardMon(filtro, ant, mesesAsc, pm) : null;
  if (dash) est._M = dash.M;
  // guia Qualidade: só o Dash Qualidade
  if (ehQualidade()) {
    if (!dash) { raiz.innerHTML = `<div class="cab-pagina"><div><h1>Qualidade</h1><p class="sub">Dash Qualidade</p></div><div class="cab-acoes"><label class="mini">Mês/Ano <select id="qdMes">${meses.filter(m => porMes[m]).map(m => `<option value="${m}"${m === est.mes ? ' selected' : ''}>${mesTxt(m)}</option>`).join('')}</select></label></div></div>${ehSupSec() ? `<div class="cab-acoes" style="margin:-6px 0 12px"><button type="button" class="btn btn-pri" id="monNova" data-perm="monitorar">${G.ic('plus')}Lançar monitoria</button></div><div id="monFormWrap"></div>` : ''}<div class="vazio"><b>Nenhuma monitoria em ${mesTxt(est.mes)}${est.sup ? ' para ' + esc(tituloNome(est.sup)) : est.q ? ' para a busca "' + esc(est.q) + '"' : ''}.</b><p>${doMes.length && (est.sup || est.q) ? `O mês tem ${doMes.length} monitoria(s) de outras equipes.` : ehSupSec() ? 'Lance a primeira monitoria do mês.' : 'Importe a base da qualidade em Configuração.'}</p>${doMes.length && (est.sup || est.q) && !ehSupSec() ? `<p><button type="button" class="btn btn-pri" id="qdLimpa">${G.ic('x', '')}Ver todas as equipes</button></p>` : ''}</div>`;
      const nv = document.getElementById('monNova'); if (nv) nv.onclick = () => { est.editando = null; est.form = true; formulario(); }; G.icones(raiz);
      const s_ = document.getElementById('qdMes'); if (s_) s_.onchange = e => { est.mes = e.target.value; est.mesManual = true; render(); };
      const lp = document.getElementById('qdLimpa'); if (lp) lp.onclick = () => { est.sup = ''; est.q = ''; est.pilhaQ = []; render(); }; return; }
    const q = qualDash(dash.dq, meses, porMes, sups); raiz.innerHTML = q.html; G.icones(raiz); q.depois(); return;
  }
  const POR_PAG = 100; est.pag = est.pag || 1;
  const vis = filtro.slice(0, POR_PAG * est.pag);
  raiz.innerHTML = `
  <div class="cab-pagina"><div><h1>Monitorias de qualidade</h1><p class="sub">Dashboard da qualidade · monitorias do site e da planilha importada</p></div>
    <div class="cab-acoes"><button type="button" class="btn btn-sec" id="monMetas" data-perm="importarDesempenho">${G.ic('target')}Metas de monitoria</button><button type="button" class="btn btn-sec btn-ia" id="monImpIA" data-perm="monitorar" title="Arquivo gerado pela IA de auditoria automática (colunas Agente, Score, PECs, Justificativa, Modelo IA)">${G.ic('sparkles')}Importar auditoria IA</button><input type="file" id="monImpIAArq" accept=".xlsx,.xlsm,.xls,.csv" hidden><button type="button" class="btn btn-sec" id="monImp" data-perm="monitorar">${G.ic('upload')}Importar monitorias</button><button type="button" class="btn btn-pri" id="monNova" data-perm="monitorar">${G.ic('plus')}Lançar monitoria</button><button type="button" class="btn btn-sec" id="monFb" data-perm="monitorar">${G.ic('clipboard')}Lançar feedback</button><button type="button" class="btn btn-sec" id="monHist">${G.ic('layers')}Histórico</button></div></div>
  <div id="monFormWrap"></div>
  <div class="des-filtros cartao">
    <label class="mini">Mês <select id="monMes">${meses.map(m => `<option value="${m}"${m === est.mes ? ' selected' : ''}>${mesTxt(m)}${porMes[m] ? ` (${porMes[m].length})` : ''}</option>`).join('')}</select></label>
    <label class="mini">Supervisor <select id="monSup"><option value="">Todos</option>${sups.map(s => `<option${s === est.sup ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
    <label class="mini mon-busca-l">Consultor <div class="auto mon-auto" id="monAuto">${G.ic('search', '')}<input id="monBusca" placeholder="Digite o nome, matrícula ou login do consultor…" autocomplete="off" spellcheck="false" value="${esc(est.q)}"><ul class="auto-lista" hidden></ul></div></label>
  </div>
  ${dash ? dash.html : (() => { if (!qn) return `<div class="vazio"><b>Nenhuma monitoria em ${mesTxt(est.mes)}.</b><p>Lance uma monitoria ou importe a planilha da qualidade.</p></div>`; const outros = meses.filter(k => k !== est.mes && (porMes[k] || []).some(f_)).map(k => [k, porMes[k].filter(f_).length]); return `<div class="vazio"><b>Nada encontrado para “${esc(est.q)}” em ${mesTxt(est.mes)}.</b>${alvoBD ? `<p>No BD: <b>${esc(alvoBD.nome)}</b>${alvoBD.supervisor ? ' · ' + esc(alvoBD.supervisor) : ''}${alvoBD.status ? ' · ' + esc(alvoBD.status) : ''}</p>` : ''}${outros.length ? `<p>Encontrado em: ${outros.map(([k, n]) => `<button type="button" class="chip-f mon-ir-mes" data-mes="${k}">${mesTxt(k)} · ${n}</button>`).join(' ')}</p>` : '<p>Sem monitorias com esse nome em nenhum mês.</p>'}</div>`; })()}
  ${(() => { // consultores com Q4 em 2+ indicadores (do relatório de desempenho): foco para monitoria, sem notificação
    const pd = A.pulsoDesempenho ? A.pulsoDesempenho() : null; if (!pd || !window.RX_DETALHE_Q4) return '';
    let al = pd.ops.flatMap(o => o.alerta.map(x => ({ ...x, op: o.op })));
    if (est.sup) al = al.filter(x => norm(baseSup(x.sup)) === norm(baseSup(est.sup)) || mesmoNome(baseSup(x.sup), baseSup(est.sup)));
    if (est.q) { const aq = A.identificarConsultor ? A.identificarConsultor(est.q.trim()) : null, qn_ = norm(est.q); al = al.filter(x => aq ? norm(x.nome) === norm(aq.nome) : norm(x.nome).includes(qn_)); }
    // só aparece quando o relatório de desempenho é do mês escolhido
    if (!pd.ops.some(o => o.mes === est.mes)) return '';
    if (!al.length) return '';
    const mesD = pd.ops.map(o => o.mes).filter(Boolean).sort().pop();
    return `<details class="cartao q-q4"><summary class="cab-card"><span class="icb">${G.ic('trophy')}</span><div><h2>Consultores com Q4 em 2 ou mais indicadores (${al.length})</h2><p>Relatório de desempenho de ${mesTxt(mesD)}${est.sup ? ' · equipe filtrada' : ''} · prioridade para monitoria e feedback · clique para abrir ou fechar</p></div></summary><div class="q-q4-corpo">${RX_DETALHE_Q4(al)}</div></details>`;
  })()}
  ${secaoIA()}
  <article class="cartao mon-lista"><header class="cab-card"><span class="icb">${G.ic('clipboard')}</span><div><h2>Monitorias do mês</h2><p>${filtro.length.toLocaleString('pt-BR')} registro(s)${filtro.length > vis.length ? ` · mostrando ${vis.length}` : ''}</p></div></header>
    <div class="tabela-wrap"><table class="tabela"><thead><tr><th>Data</th><th>Consultor</th><th>Supervisor</th><th>Canal</th><th>Atendimento</th><th class="dir">Nota</th><th>Avaliador</th><th></th></tr></thead><tbody>
    ${vis.map(m => `<tr><td>${dataBR(m.data)}</td><td><b>${esc(m.nome)}</b></td><td>${esc(m.supervisor)}</td><td>${esc(m.canal)}</td><td>${esc(m.atendimento || '—')}</td><td class="dir">${tagNota(m.nota)}${(m.criticas || []).length ? ' <span class="tag ruim" title="' + esc(m.criticas.join(', ')) + '">crítica</span>' : ''}</td><td>${esc(m.avaliador)}${m.origem === 'importada' ? ' <small class="tag neutro" title="' + esc(m.arquivo || '') + '">planilha</small>' : ''}</td>
      <td class="acoes-linha"><button type="button" class="btn-icone" data-ver="${m.id}" title="Ver">${G.ic('edit', '')}</button><button type="button" class="btn-icone" data-del="${m.id}" data-perm="monitorar excluir" title="Excluir">${G.ic('trash', '')}</button></td></tr>`).join('') || '<tr><td colspan="8" class="dica">Nenhuma monitoria.</td></tr>'}
    </tbody></table></div>
    ${filtro.length > vis.length ? `<div class="barra-acoes"><button type="button" class="btn btn-sec" id="monMais">Mostrar mais ${Math.min(POR_PAG, filtro.length - vis.length)}</button></div>` : ''}</article>`;
  G.icones(raiz);
  if (dash) dash.depois();
  raiz.querySelectorAll('.q-q4 .rx-ficha[data-nome]').forEach(x => x.onclick = () => A.abrirFicha && A.abrirFicha(x.dataset.nome));
  raiz.querySelectorAll('.ia-ficha[data-nome]').forEach(x => x.onclick = () => A.abrirFicha && A.abrirFicha(x.dataset.nome));
  const b = id => document.getElementById(id);
  b('monNova').onclick = () => { est.editando = null; est.form = true; formulario(); };
  if (b('monFb')) b('monFb').onclick = () => formFeedback();
  if (b('monHist')) b('monHist').onclick = () => { const f = document.getElementById('hiFechar'); if (f) f.click(); else abrirHistorico(); };
  b('monImp').onclick = abrirImportMon;
  // importação direta da base da IA: escolhe o arquivo e guarda à parte das monitorias humanas
  if (b('monImpIA')) { b('monImpIA').onclick = () => { const i = b('monImpIAArq'); i.value = ''; i.click(); }; b('monImpIAArq').onchange = e => importarArquivoIA(e.target.files && e.target.files[0]); }
  b('monMetas').onclick = () => abrirMetasMon(est._M);
  raiz.querySelectorAll('.mon-ir-mes').forEach(x => x.onclick = () => { est.mes = x.dataset.mes; est.pag = 1; render(); });
  if (b('monMais')) b('monMais').onclick = () => { est.pag++; render(); };
  b('monMes').onchange = e => { est.mes = e.target.value; est.pag = 1; render(); };
  b('monSup').onchange = e => { est.sup = e.target.value; est.pag = 1;
    // consultor escolhido que não é da equipe nova sai da busca
    if (est.sup && est.q && !consultoresDoMes(est.mes).some(c => norm(c.nome) === norm(est.q) && c.supervisor && (norm(c.supervisor) === norm(est.sup) || mesmoNome(c.supervisor, est.sup)))) est.q = '';
    render(); };
  // busca igual à do BD: lista com nome, matrícula, supervisor e situação dos consultores do BD do mês
  (function () {
    const inp = b('monBusca'), ul = b('monAuto').querySelector('ul'); let itens = [], ativo = -1;
    // com supervisor escolhido, a lista mostra só a equipe dele
    const lista = consultoresDoMes(est.mes).filter(c => !est.sup || (c.supervisor && (norm(c.supervisor) === norm(est.sup) || mesmoNome(c.supervisor, est.sup))));
    const aplicar = v => { est.q = v; est.pag = 1; render(); };
    const marcar = () => ul.querySelectorAll('li[data-i]').forEach((li, i) => li.classList.toggle('ativo', i === ativo));
    function abrir() {
      const q = norm(inp.value);
      itens = lista.filter(c => !q || norm([c.nome, c.mat, c.login, c.supervisor].join(' ')).includes(q)).sort((a, c) => (norm(a.nome).startsWith(q) ? 0 : 1) - (norm(c.nome).startsWith(q) ? 0 : 1) || cmpTxt(a.nome, c.nome));
      const topo = `<li class="sem">${q ? itens.length + ' de ' : ''}${lista.length} consultor${lista.length === 1 ? '' : 'es'} no BD de ${mesTxt(est.mes)}${est.sup ? ' · equipe ' + esc(tituloNome(est.sup).split(' ')[0]) : ''}</li>`;
      ul.innerHTML = itens.length ? topo + itens.map((c, i) => `<li data-i="${i}"><span><b>${esc(String(c.nome).toUpperCase())}</b><br><small>${esc([c.mat && 'Mat. ' + c.mat, c.supervisor, c.status || 'Ativo'].filter(Boolean).join(' · '))}</small></span></li>`).join('') : `<li class="sem">${lista.length ? 'Nenhum consultor encontrado' + (est.sup ? ' nesta equipe' : '') : est.sup ? 'Nenhum consultor desta equipe no BD do mês' : 'Importe o BD deste mês em Colaboradores ativos → Base de dados'}</li>`;
      ativo = itens.length && q ? 0 : -1; marcar(); ul.hidden = false;
    }
    const escolher = i => { const c = itens[i]; if (!c) return; ul.hidden = true; inp.value = tituloNome(c.nome); aplicar(c.nome); };
    inp.addEventListener('input', () => { abrir(); if (!inp.value.trim() && est.q) aplicar(''); });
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
  raiz.querySelectorAll('[data-ver]').forEach(x => x.onclick = () => { est.editando = x.dataset.ver; est.form = true; formulario(); });
  raiz.querySelectorAll('[data-del]').forEach(x => x.onclick = () => { const m = todas().find(y => y.id === x.dataset.del); if (!m || !confirm(`Excluir a monitoria de ${m.nome} (${dataBR(m.data)})?`)) return; if (m.loteId) excluirImportada(m); else { lista = (ler(KEY, []) || []).filter(y => y.id !== m.id); salvar(); } render(); toast('Monitoria excluída'); });
  if (est.form) formulario();
}

/* ---------- lançamento no modelo do formulário da Qualidade (Critérios de Qualidade, PECs) ----------
   Cada PEC: houve sinalização? Sim → abre as subPECs para marcar; Não / Não se aplica → segue para a próxima.
   Nota = 100% − o peso de cada PEC sinalizada (uma vez por PEC, como na Fonte); Não Conformidade Grave zera a nota. */
const PECS = [
  { k: 'qualidade', nome: 'Qualidade', peso: 7.8125, itens: [
    ['Escuta ativa', 'Não se concentrou no que foi dito; aluno precisou repetir a informação'],
    ['Gestão de espera', 'Excedeu 60s sem retorno, não negociou tempo maior, não avisou a ausência ou não agradeceu ao retornar'],
    ['Iniciou chamada após 5 seg', 'Iniciou o script tardiamente, após 5s'],
    ['Não iniciou chamada', 'Não iniciou o atendimento até o encerramento da chamada'],
    ['Não ofereceu a pesquisa de satisfação', 'Não orientou o aluno a responder a pesquisa (receptivo)'],
    ['Não personalizou atendimento', 'Não chamou pelo nome além do script; postura robotizada'],
    ['Não reformulou atendimento', 'Não reformulou nem explicou de forma que o aluno entendesse'],
    ['Não solicitou e-mail / tel para atualização cadastral', 'No ativo, só se houver acordo para retorno'],
    ['Não verifica possíveis dúvidas', 'Não perguntou se ficou alguma dúvida (receptivo)'],
    ['Sorriso na voz / Tom / Ritmo', 'Robotizado, sem sorriso na voz, fala rápida/lenta, tom alto/baixo'],
    ['Utilizou Gírias / Pronuncia Incorreta', 'Gírias, vícios de linguagem recorrentes, linguagem pouco comercial'],
    ['Atribui corretamente a interação (mídias)', 'Transferiu incorretamente a interação para colega/célula'],
    ['Executa corretamente as tags (mídias)', 'Não usou as tags de acordo com o atendimento'],
    ['Se expressa com boa ortografia, escrita e coerência (mídias)', 'Textos desconexos, falta de letras/acentos, abreviações']] },
  { k: 'conducao', nome: 'Condução', peso: 6.25, itens: [
    ['Atraso na tipificação', 'Não tipificou, encerrou sem seguir o acordado ou ficou em linha após finalizar'],
    ['Identifica consulta / solicitação / requerimento e motivo (mídia)', 'Não orientou conforme a solicitação'],
    ['Não deu continuidade ao atendimento', 'Não atendeu a demanda ou mandou falar com outro consultor'],
    ['Não negociou retorno corretamente (data/hora)', 'Negociou retorno sem confirmar data e hora'],
    ['Não negociou retorno dentro da escala', 'Agendou retorno fora da escala'],
    ['Não orientou aluno quanto as formas de acesso ao portal/horário de atendimento', 'Não orientou acesso ao portal e horários'],
    ['Não seguiu script', 'Não seguiu o script disponível'],
    ['Não solicitou comprovante de pagamento', 'Não pediu o comprovante para confirmar o pagamento'],
    ['Protocolo prenchido incompletamente', 'Gerou protocolo sem preencher os dados corretamente'],
    ['Protocolo prenchido incorreto', 'Informações incorretas ou sem registrar conforme o atendimento'],
    ['Tranferiu incorretamente', 'Transferiu quando deveria atender, sem avisar, para URA ou pós-online sem necessidade']] },
  { k: 'negocio', nome: 'Negócio', peso: 15.625, itens: [
    ['Não agregou valor a oferta', 'Não ligou produto, serviço, qualidade e preço à necessidade; não tangibilizou'],
    ['Não criou LEAD corretamente', 'Criou LEAD com informações incorretas'],
    ['Não gerou compromisso de pagamento', 'Sem urgência, sem negociar pagamento imediato/data, sem ofertar cartão'],
    ['Não ofertou EAD', 'Não ofertou quando aplicável'],
    ['Não ofertou pós graduação', 'Não ofertou quando aplicável'],
    ['Não ofertou segunda graduação', 'Não ofertou quando aplicável'],
    ['Tipificação incorreta', 'Tipificou diferente do que foi tratado']] },
  { k: 'critico', nome: 'Negócio Crítico', peso: 21.875, itens: [
    ['Cancelou direto', 'Cancelou sem tentar retenção nem argumentar'],
    ['Não contorna objeções de forma oportuna, efetiva e correta', 'Não argumentou conforme a negativa nem usou a sondagem'],
    ['Não criou LEAD', 'Não gerou LEAD (receptivo)'],
    ['Não demonstrou conhecimento do produto', 'Disse não saber responder ao aluno'],
    ['Não ofertou campanha vigente', 'Não apresentou a oferta do período'],
    ['Não realizou consulta sistêmica', 'Perguntou dados que estavam no sistema / não consultou antes de responder'],
    ['Não realizou sondagem', 'Não fez perguntas para entender a demanda antes de argumentar'],
    ['Não solicitou dados para criação de LEAD', 'Não pediu as informações necessárias (receptivo)']] },
  { k: 'informacao', nome: 'Informação', peso: 17.1875, itens: [
    ['Abriu solicitação incorretamente', 'Solicitação errada ou fora da demanda'],
    ['Cadastrou curso incorreto', 'Registrou curso errado'],
    ['Confirmação de dados', 'Não confirmou CPF/matrícula, nome completo e data de nascimento'],
    ['Informação incompleta', 'Omitiu informação essencial para o aluno entender ou executar'],
    ['Informação incorreta', 'Informou algo contrário à fonte oficial vigente'],
    ['Informou % da bolsa incorreto', 'Porcentagem de bolsa errada'],
    ['Informou passo a passo para solicitação incorreto', 'Procedimento errado'],
    ['Informou prazo incorreto', 'Prazo errado'],
    ['Não abriu solicitação conforme acertado', 'Não abriu a solicitação combinada'],
    ['Não esclareceu / informou sobre corte CR', 'Não esclareceu o corte CR da bolsa'],
    ['Não gerou protocolo', 'Não gerou número de protocolo (receptivo)'],
    ['Não informou passo a passo para solicitação', 'Não explicou o procedimento'],
    ['Não informou sobre reajuste anual', 'Aluno perguntou e não foi orientado']] },
  { k: 'grave', nome: 'Não Conformidade Grave', peso: 100, itens: [
    ['Abandonou de contato', 'Ficou mudo seguido de queda / não acordou espera'],
    ['Desconexão', 'Encerrou o atendimento sem acordo'],
    ['Destratou aluno', 'Grosseiro, irônico, indiferente, falou alto ou xingou'],
    ['Falou mal do colega / instituição', 'Comentários negativos sobre colegas ou instituição'],
    ['Lançou aceite quando aluno/candidaro se negou', 'Registrou aceite com negativa ou sem venda'],
    ['Lançou inscrição fantasma', 'Criou inscrição inexistente'],
    ['Realizou aceite pelo aluno', 'Fez o aceite no lugar do aluno / acessou o portal do aluno']] }
];
const TIPOS_MON = ['Gravação', 'Lado a Lado', 'Online', 'Ouvidoria Procedente', 'Ouvidoria Improcedente', 'Redes Sociais', 'Calibração'];
const CELULAS = ['Admissão UJ', 'Admissão Uva', 'Serviços UJ', 'Serviços Uva'];
const TIPIFICACOES = ['Programado', 'Útil Positivo', 'Útil Negativo', 'Não Útil', 'Não se aplica (Mídias)', 'Incidência'];
const notaPEC = pecs => { if ((pecs.grave || {}).r === 'Sim') return 0; let n = 100; PECS.forEach(p => { if (p.k !== 'grave' && (pecs[p.k] || {}).r === 'Sim') n -= p.peso; }); return Math.round(n * 100) / 100; };
function formularioPEC(m) {
  const w = wrapForm();
  const so = m && !pode('monitorar');
  const usuario = (window.NUVEM && NUVEM.usuario && NUVEM.usuario()) || {};
  const c = (m && m.campos) || {}, pecs0 = (m && m.pecs) || {};
  const sel = (id, ops, v, ph) => `<select id="${id}"><option value="">${ph || 'Selecionar sua resposta'}</option>${ops.map(o => `<option${v === o ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  const seg = (k, v) => `<div class="seg pec-seg" data-k="${k}" data-valor="${esc(v || '')}">${['Sim', 'Não', 'Não se aplica'].map(o => `<button type="button" data-v="${o}"${v === o ? ' class="on"' : ''}>${o}</button>`).join('')}</div>`;
  w.innerHTML = `<article class="cartao mon-form"><form id="monForm" novalidate autocomplete="off">
    <header class="cab-card"><span class="icb">${G.ic('headset')}</span><div><h2>${m ? 'Monitoria de ' + esc(m.nome) : 'Nova monitoria'}</h2><p>Modelo do formulário da Qualidade: responda cada PEC; se houve sinalização, marque as subPECs</p></div><button type="button" class="btn btn-sec" id="monFechar">${G.ic('x', '')}Fechar</button></header>
    <ol class="pec-form">
      <li><label class="campo"><span>Data Chamada <i class="obr">*</i></span><input type="date" id="pfData" value="${esc(c['Data Chamada'] || (m ? m.data : hoje()))}"></label></li>
      <li><label class="campo"><span>Tipo de Monitoria <i class="obr">*</i></span>${sel('pfTipo', TIPOS_MON, c['Tipo de Monitoria'] || (m && m.canal))}</label></li>
      <li><label class="campo"><span>Célula <i class="obr">*</i></span>${sel('pfCel', CELULAS, c['Célula'])}</label></li>
      <li><div class="campo"><span>Colaborador <i class="obr">*</i></span><div class="auto" id="monAuto"><input id="monNome" placeholder="Digite o nome" value="${esc(m ? m.nome : '')}"${so ? ' disabled' : ''}><ul class="auto-lista" hidden></ul></div></div>
          <label class="campo"><span>ID Colaborador</span><input id="pfIdCol" inputmode="numeric" placeholder="O valor deve ser um número" value="${esc(c['ID Colaborador'] || (m && m.matricula) || '')}"></label></li>
      <li><label class="campo"><span>ID Ligação <i class="obr">*</i></span><input id="pfLig" placeholder="Insira sua resposta" value="${esc(c['ID Ligação'] || (m && m.atendimento) || '')}"></label></li>
      <li><label class="campo"><span>Serviço</span><input id="pfServ" inputmode="numeric" placeholder="O valor deve ser um número" value="${esc(c['Serviço'] || '')}"></label></li>
      <li><div class="campo"><span>Cumprimento de Perfil Comercial?</span>${seg('perfil', c['Cumprimento de Perfil Comercial?'])}</div></li>
      <li><label class="campo"><span>Tipo de tipificação</span>${sel('pfTipif', TIPIFICACOES, c['Tipo de tipificação'])}</label></li>
      ${PECS.map(p => { const v = (pecs0[p.k] || {}).r || '', marc = (pecs0[p.k] || {}).itens || []; return `<li class="pec-bloco${p.k === 'grave' ? ' grave' : ''}" data-pec="${p.k}">
        <div class="pec-q"><div><b>${esc(p.nome)}</b> <small class="tag ${p.k === 'grave' ? 'ruim' : 'neutro'}">${p.k === 'grave' ? 'zera a nota' : '−' + fmt(p.peso, 2) + '%'}</small><small class="dica">Houve sinalização na PEC ${esc(p.nome)}?</small></div>${seg(p.k, v)}</div>
        <div class="pec-subs"${v === 'Sim' ? '' : ' hidden'}>${p.itens.map(([t, d]) => `<label class="pec-sub"><input type="checkbox" value="${esc(t)}"${marc.includes(t) ? ' checked' : ''}><span><b>${esc(t)}</b><small>${esc(d)}</small></span></label>`).join('')}</div></li>`; }).join('')}
    </ol>
    <div class="grade g4">
      <label class="campo c2"><span>Pontos fortes</span><textarea id="monPos" rows="2">${esc(m ? m.positivos || '' : '')}</textarea></label>
      <label class="campo c2"><span>Pontos de melhoria</span><textarea id="monMel" rows="2">${esc(m ? m.melhorias || '' : '')}</textarea></label>
      <label class="campo c4"><span>Avaliador(a)</span><input id="monAval" value="${esc(m ? m.avaliador : usuario.nome || '')}"></label>
    </div>
    ${m ? '' : `<label class="ck mon-gerar"><input type="checkbox" id="monGerar" checked> Registrar o feedback desta monitoria no histórico do consultor (Buscar), com prazo de reavaliação em <input type="number" id="monPrazo" value="15" min="1" max="90" style="width:64px"> dias</label>`}
    <div class="barra-acoes mon-barra"><div class="msg" id="monMsg"></div><div class="mon-nota">Nota final: <b id="monNotaV">—</b></div><button type="button" class="btn btn-sec" id="monCancelar">${G.ic('x', '')}Cancelar</button>${so ? '' : `<button type="submit" class="btn btn-pri">${G.ic('check')}${m ? 'Salvar alterações' : 'Lançar monitoria'}</button>`}</div>
  </form></article>`;
  G.icones(w);
  const f = document.getElementById('monForm');
  // cancelar: fecha sem gravar nada
  document.getElementById('monCancelar').onclick = () => { est.form = false; est.editando = null; w.innerHTML = ''; toast(m ? 'Alterações descartadas' : 'Lançamento cancelado'); };
  let alvo = m ? { nome: m.nome, mat: m.matricula, supervisor: m.supervisor } : null;
  A.autocomplete(document.getElementById('monAuto'), {
    fonte: () => vigentes().map(x => x.nome).sort(cmpTxt),
    aoEscolher: v => { const x = vigentes().find(y => norm(y.nome) === norm(v)); alvo = x ? { nome: x.nome, mat: x.mat, supervisor: x.supervisor } : null; if (x) { const id = document.getElementById('pfIdCol'); if (!id.value) id.value = x.idOlos || x.mat || ''; const cel = document.getElementById('pfCel'); if (!cel.value) { const o = norm([x.operacao, x.ies, x.grupo].join(' ')); const op = /servic|perman/.test(o) ? 'Serviços' : /admiss|capta/.test(o) ? 'Admissão' : ''; const ies = /\buva\b/.test(o) ? 'Uva' : /\buj\b|unijorge/.test(o) ? 'UJ' : ''; if (op && ies) cel.value = op + ' ' + ies; } } }
  });
  const pecs = () => { const r = {}; $$('.pec-bloco', f).forEach(b => { const v = b.querySelector('.pec-seg').dataset.valor; r[b.dataset.pec] = { r: v, itens: v === 'Sim' ? $$('.pec-sub input:checked', b).map(i => i.value) : [] }; }); return r; };
  const atual = () => { document.getElementById('monNotaV').innerHTML = tagNota(notaPEC(pecs())); };
  f.addEventListener('click', e => {
    const bt = e.target.closest('.seg button'); if (!bt || so) return; const sg = bt.parentElement; sg.dataset.valor = bt.dataset.v; $$('button', sg).forEach(x => x.classList.toggle('on', x === bt));
    const bl = bt.closest('.pec-bloco');
    if (bl) { const subs = bl.querySelector('.pec-subs'); subs.hidden = bt.dataset.v !== 'Sim'; if (bt.dataset.v === 'Sim') subs.querySelector('input').focus(); else { const nx = bl.nextElementSibling; if (nx && nx.classList.contains('pec-bloco')) nx.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } }
    atual();
  });
  f.addEventListener('change', atual); atual();
  f.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault(); });
  document.getElementById('monFechar').onclick = () => { est.form = false; est.editando = null; w.innerHTML = ''; };
  f.addEventListener('submit', e => {
    e.preventDefault();
    const msg = document.getElementById('monMsg'), P = pecs(), val = id => document.getElementById(id).value.trim();
    const erro = t => { msg.textContent = t; msg.className = 'msg erro'; };
    if (!val('pfData')) return erro('Informe a Data Chamada.');
    if (!val('pfTipo')) return erro('Escolha o Tipo de Monitoria.');
    if (!val('pfCel')) return erro('Escolha a Célula.');
    if (!alvo) return erro('Escolha o colaborador na lista.');
    if (!val('pfLig')) return erro('Informe o ID Ligação.');
    if (val('pfIdCol') && !/^\d+$/.test(val('pfIdCol'))) return erro('ID Colaborador deve ser um número.');
    if (val('pfServ') && !/^\d+$/.test(val('pfServ'))) return erro('Serviço deve ser um número.');
    const semResp = PECS.filter(p => !P[p.k].r).map(p => p.nome); if (semResp.length) return erro('Responda se houve sinalização em: ' + semResp.join(', ') + '.');
    const semSub = PECS.filter(p => P[p.k].r === 'Sim' && !P[p.k].itens.length).map(p => p.nome); if (semSub.length) return erro('Marque ao menos uma subPEC em: ' + semSub.join(', ') + '.');
    const campos = { 'Data Chamada': val('pfData'), 'Tipo de Monitoria': val('pfTipo'), 'Célula': val('pfCel'), 'ID Colaborador': val('pfIdCol'), 'ID Ligação': val('pfLig'), 'Serviço': val('pfServ'), 'Cumprimento de Perfil Comercial?': f.querySelector('.pec-seg[data-k="perfil"]').dataset.valor || '', 'Tipo de tipificação': val('pfTipif') };
    PECS.forEach(p => { campos[p.nome] = P[p.k].r; campos['Eixo ' + p.nome] = P[p.k].itens.join(';'); });
    const reg = m || { id: uid(), criadoEm: new Date().toISOString() };
    Object.assign(reg, { nome: alvo.nome, matricula: alvo.mat || '', supervisor: alvo.supervisor || '', data: m ? m.data : hoje(), canal: val('pfTipo'), atendimento: val('pfLig'), avaliador: val('monAval'), positivos: val('monPos'), melhorias: val('monMel'), pecs: P, campos, modelo: 'pec' });
    reg.nota = notaPEC(P);
    if (!m) lista.push(reg);
    salvar();
    const g = document.getElementById('monGerar');
    const sinal = PECS.filter(p => P[p.k].r === 'Sim').map(p => p.nome + ': ' + P[p.k].itens.join(', ')).join(' · ');
    if (g && g.checked && A.registrarFeedback) A.registrarFeedback({ nome: reg.nome, matricula: reg.matricula, supervisor: reg.supervisor, data: reg.data, feedbackTipo: reg.nota >= META ? 'Positivo' : 'Construtivo', descricao: `Monitoria (${reg.canal}, ${campos['Célula']}) — nota ${fmt(reg.nota, 2)}%.${sinal ? ' Sinalizações: ' + sinal + '.' : ' Sem sinalizações.'}${reg.melhorias ? ' Melhoria: ' + reg.melhorias : ''}`, combinado: reg.melhorias, prazoDias: +(document.getElementById('monPrazo') || {}).value || 15 });
    est.form = false; est.editando = null; est.mes = reg.data.slice(0, 7); w.innerHTML = ''; render();
    toast(`Monitoria de ${reg.nome.split(' ')[0]} salva: ${fmt(reg.nota, 2)}%`);
  });
  w.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
/* ---------- histórico no padrão da Fonte ----------
   Tudo o que veio da Fonte importada + o que foi lançado na plataforma, com as colunas da Fonte (Form1 e Feedback),
   para baixar e alimentar a Fonte oficial sempre que quiser. */
const COLS_FORM1 = ['ID', 'Email', 'Nome', 'Data Chamada', 'Tipo de Monitoria', 'Célula', 'ID Colaborador', 'ID Ligação', 'Serviço', 'Cumprimento de Perfil Comercial?', 'Tipo de tipificação', 'Qualidade', 'Eixo Qualidade', 'Condução', 'Eixo Condução', 'Negócio', 'Eixo Negócio', 'Negócio Critico', 'Eixo Negócio Crítico', 'Informação', 'Eixo Informação', 'Não Conformidade Grave', 'Eixo Não Conformidade Grave', 'Pontos Fortes', 'Pontos de Melhoria', 'Feedback', 'Data Lançamento', 'ID²', 'Colaborador', 'Supervisor', 'Monitoria', 'Feedback realizado', 'Nota Final', 'Origem'];
const COLS_FB = ['Id', 'Nome', 'ID Monitoria', 'Data da Monitoria', 'Data do Feedback', 'Comentário do Colaborador', 'Colaborador.Concorda com Feedback?', 'Nota Final', 'Origem'];
function linhaForm1(m, P) {
  const c = m.campos || {}, g = (...ks) => { for (const k of ks) { if (c[k] !== undefined && c[k] !== null && c[k] !== '') return c[k]; } return ''; };
  const pec = (nome, alt) => g(nome, alt), eixo = (nome, alt) => g('Eixo ' + nome, 'Eixo ' + (alt || nome));
  return [m.id, g('Email'), m.avaliador || '', dataBR(String(g('Data Chamada') || '').slice(0, 10)) || '', g('Tipo de Monitoria') || m.canal || '', g('Célula'), g('ID Colaborador') || m.matricula || '', m.atendimento || g('ID Ligação'), g('Serviço'), g('Cumprimento de Perfil Comercial?'), g('Tipo de tipificação'),
    pec('Qualidade'), eixo('Qualidade'), pec('Condução'), eixo('Condução'), pec('Negócio'), eixo('Negócio'), pec('Negócio Critico', 'Negócio Crítico'), eixo('Negócio Crítico', 'Negócio Critico'), pec('Informação'), eixo('Informação'), pec('Não Conformidade Grave'), eixo('Não Conformidade Grave'),
    m.positivos || g('Pontos Fortes'), m.melhorias || g('Pontos de Melhoria'), g('Feedback'), dataBR(String(m.data || '').slice(0, 10)), m.matricula || '', m.nome || '', m.supervisor || '', m._t || '', P ? P.fbN(m) : '', m.nota === null || m.nota === undefined ? '' : String(Math.round(m.nota * 100) / 10000).replace('.', ','), m.origem === 'importada' ? 'Fonte importada' : 'Plataforma'];
}
function abrirHistorico() {
  const w = wrapForm(); if (!w) return;
  const tudo = todas(), P = perfilBase(tudo); tudo.forEach(m => { if (m._t === undefined) { m._t = P.tipoDe(m); m._fb = P.fbDe(m); m._fbN = P.fbN(m); } });
  const fbs = feedbacks().lista;
  const monF = tudo.filter(m => m.origem === 'importada').length, monP = tudo.length - monF, fbF = fbs.filter(f => f.origem === 'importada').length, fbP = fbs.length - fbF;
  const ult = tudo.filter(m => m.origem !== 'importada').sort((a, b) => String(b.criadoEm || b.data).localeCompare(String(a.criadoEm || a.data))).slice(0, 15);
  const ultF = fbs.filter(f => f.origem !== 'importada').sort((a, b) => String(b.criadoEm || '').localeCompare(String(a.criadoEm || ''))).slice(0, 15);
  const meses = [...new Set(tudo.map(m => String(m.data || '').slice(0, 7)).filter(Boolean))].sort().reverse();
  w.innerHTML = `<article class="cartao mon-form"><header class="cab-card"><span class="icb">${G.ic('layers')}</span><div><h2>Histórico de monitorias e feedbacks</h2><p>Fonte importada + lançamentos da plataforma, no mesmo padrão da Fonte (Form1 e Feedback)</p></div><button type="button" class="mon-fechar" id="hiFechar" title="Fechar o histórico (Esc)" aria-label="Fechar o histórico">✕<span>Fechar</span></button></header>
    <section class="q-fbres">
      <div class="q-fbk"><small>Monitorias · Fonte</small><b>${monF.toLocaleString('pt-BR')}</b><em>importadas da Fonte</em></div>
      <div class="q-fbk"><small>Monitorias · plataforma</small><b>${monP.toLocaleString('pt-BR')}</b><em>lançadas aqui</em></div>
      <div class="q-fbk"><small>Feedbacks · Fonte</small><b>${fbF.toLocaleString('pt-BR')}</b><em>da aba Feedback</em></div>
      <div class="q-fbk"><small>Feedbacks · plataforma</small><b>${fbP.toLocaleString('pt-BR')}</b><em>lançados aqui</em></div>
    </section>
    <div class="hi-exp"><label class="campo"><span>Período</span><select id="hiMes"><option value="">Todos os meses e anos</option>${meses.map(k => `<option value="${k}">${mesTxt(k)}</option>`).join('')}</select></label>
      <label class="campo"><span>Origem</span><select id="hiOrig"><option value="">Fonte + plataforma</option><option value="plat">Só o lançado na plataforma</option></select></label>
      <button type="button" class="btn btn-pri" id="hiForm1">${G.ic('upload', '')}Baixar monitorias (padrão Form1)</button><button type="button" class="btn btn-sec" id="hiFbs">${G.ic('upload', '')}Baixar feedbacks (padrão Feedback)</button></div>
    <p class="dica">Os arquivos saem com as colunas da Fonte e a coluna "Origem". Para alimentar a Fonte oficial, use "Só o lançado na plataforma" e cole as linhas no fim de cada aba. Se a mesma ligação vier depois na Fonte, a plataforma não duplica.</p>
    <div class="hi-cols"><div><h3 class="db-h3">Últimas monitorias lançadas na plataforma</h3>${ult.length ? `<table class="tabela"><thead><tr><th>Lançada</th><th>Colaborador</th><th>Célula</th><th>ID Ligação</th><th class="dir">Nota</th></tr></thead><tbody>${ult.map(m => `<tr><td>${dataBR(String(m.criadoEm || m.data).slice(0, 10))}</td><td>${esc(tituloNome(m.nome))}</td><td>${esc((m.campos || {})['Célula'] || '—')}</td><td>${esc(m.atendimento || '—')}</td><td class="dir">${tagNota(m.nota)}</td></tr>`).join('')}</tbody></table>` : '<p class="dica">Nenhuma ainda.</p>'}</div>
      <div><h3 class="db-h3">Últimos feedbacks lançados na plataforma</h3>${ultF.length ? `<table class="tabela"><thead><tr><th>Feedback</th><th>ID Monitoria</th><th>Concorda</th><th class="dir">Nota</th></tr></thead><tbody>${ultF.map(f => `<tr><td>${dataBR(f.dataFeedback)}</td><td>${esc(f.idMonitoria)}</td><td>${esc(f.concorda)}</td><td class="dir">${f.nota != null ? fmt(f.nota, 2) + '%' : '—'}</td></tr>`).join('')}</tbody></table>` : '<p class="dica">Nenhum ainda.</p>'}</div></div>
  </article>`;
  G.icones(w);
  const sel = () => ({ mes: document.getElementById('hiMes').value, plat: document.getElementById('hiOrig').value === 'plat' });
  const csv = (nome, cab, linhas) => A.baixar(nome, '﻿' + [cab, ...linhas].map(l => l.map(A.csvCel).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
  const fechar = () => { w.innerHTML = ''; document.removeEventListener('keydown', esc_); const bt = document.getElementById('monHist'); if (bt) bt.classList.remove('on'); };
  const esc_ = e => { if (e.key === 'Escape' && document.getElementById('hiFechar')) fechar(); };
  document.addEventListener('keydown', esc_);
  document.getElementById('hiFechar').onclick = fechar;
  const btH = document.getElementById('monHist'); if (btH) btH.classList.add('on');
  document.getElementById('hiForm1').onclick = () => { const { mes, plat } = sel(); const xs = tudo.filter(m => (!mes || String(m.data || '').startsWith(mes)) && (!plat || m.origem !== 'importada')).sort((a, b) => String(a.data).localeCompare(String(b.data))); if (!xs.length) return toast('Nada para baixar nesse filtro'); csv(`Form1-monitorias-${mes || 'todos'}${plat ? '-plataforma' : ''}-${hoje()}.csv`, COLS_FORM1, xs.map(m => linhaForm1(m, P))); };
  document.getElementById('hiFbs').onclick = () => { const { mes, plat } = sel(); const xs = fbs.filter(f => (!mes || String(f.dataFeedback || '').startsWith(mes)) && (!plat || f.origem !== 'importada')); if (!xs.length) return toast('Nada para baixar nesse filtro'); csv(`Feedback-${mes || 'todos'}${plat ? '-plataforma' : ''}-${hoje()}.csv`, COLS_FB, xs.map(f => [f.id || '', f.nome || '', f.idMonitoria, dataBR(f.dataMonitoria), dataBR(f.dataFeedback), f.comentario || '', f.concorda || '', f.nota == null ? '' : String(Math.round((f.nota > 1 ? f.nota / 100 : f.nota) * 10000) / 10000).replace('.', ','), f.origem === 'importada' ? 'Fonte importada' : 'Plataforma'])); };
  w.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
/* lançamento de feedback (modelo do formulário de feedback da Qualidade) */
function formFeedback() {
  const w = wrapForm(); if (!w) return;
  const usuario = (window.NUVEM && NUVEM.usuario && NUVEM.usuario()) || {};
  w.innerHTML = `<article class="cartao mon-form"><form id="fbForm" novalidate autocomplete="off">
    <header class="cab-card"><span class="icb">${G.ic('clipboard')}</span><div><h2>Lançar feedback</h2><p>O feedback cruza com a monitoria pelo ID Monitoria (o ID Ligação lançado na monitoria)</p></div></header>
    <ol class="pec-form">
      <li><label class="campo"><span>ID Monitoria <i class="obr">*</i></span><input id="fbId" placeholder="Insira sua resposta"></label><div class="fb-achou dica" id="fbAchou">Digite o ID para localizar a monitoria</div></li>
      <li><label class="campo"><span>Data da Monitoria <i class="obr">*</i></span><input type="date" id="fbDm"></label></li>
      <li><label class="campo"><span>Data do Feedback <i class="obr">*</i></span><input type="date" id="fbDf" value="${hoje()}"></label></li>
      <li><label class="campo"><span>Comentário do Colaborador <i class="obr">*</i></span><textarea id="fbCom" rows="3" placeholder="Insira sua resposta"></textarea></label></li>
      <li><div class="campo"><span>Colaborador concorda com o feedback? <i class="obr">*</i></span><div class="seg pec-seg" id="fbConc" data-valor="">${['Sim', 'Não'].map(o => `<button type="button" data-v="${o}">${o}</button>`).join('')}</div></div></li>
      <li><label class="campo"><span>Nota Final <i class="obr">*</i></span><input id="fbNota" inputmode="decimal" placeholder="O valor deve ser um número"></label></li>
    </ol>
    <div class="barra-acoes mon-barra"><div class="msg" id="fbMsg"></div><button type="button" class="btn btn-sec" id="fbCancelar">${G.ic('x', '')}Cancelar</button><button type="submit" class="btn btn-pri">${G.ic('check')}Lançar feedback</button></div>
  </form></article>`;
  G.icones(w);
  const f = document.getElementById('fbForm'), $ = id => document.getElementById(id);
  let mon = null;
  $('fbId').addEventListener('input', () => {
    const k = idKey($('fbId').value); mon = k ? todas().find(m => idKey(m.atendimento || (m.campos || {})['ID Ligação']) === k) : null;
    const ja = k ? (feedbacks().map.get(k) || []).length : 0;
    $('fbAchou').innerHTML = !k ? 'Digite o ID para localizar a monitoria' : mon ? `${G.ic('check', '')} Monitoria de <b>${esc(mon.nome)}</b> em ${dataBR(mon.data)} · nota ${fmt(mon.nota, 2)}%${mon.avaliador ? ' · ' + esc(mon.avaliador) : ''}${ja ? ` · <b>já tem ${ja} feedback(s)</b>` : ''}` : 'Nenhuma monitoria com esse ID na plataforma (o feedback fica guardado e cruza quando a monitoria entrar)';
    if (mon) { if (!$('fbDm').value) $('fbDm').value = String(mon.data || '').slice(0, 10); if (!$('fbNota').value && mon.nota !== null && mon.nota !== undefined) $('fbNota').value = String(mon.nota).replace('.', ','); }
  });
  f.addEventListener('click', e => { const bt = e.target.closest('#fbConc button'); if (!bt) return; $('fbConc').dataset.valor = bt.dataset.v; $$('#fbConc button').forEach(x => x.classList.toggle('on', x === bt)); });
  $('fbCancelar').onclick = () => { w.innerHTML = ''; toast('Lançamento cancelado'); };
  f.addEventListener('submit', e => {
    e.preventDefault(); const msg = $('fbMsg'), erro = t => { msg.textContent = t; msg.className = 'msg erro'; };
    const nota = A.num(String($('fbNota').value).replace('%', ''));
    if (!idKey($('fbId').value)) return erro('Informe o ID Monitoria.');
    if (!$('fbDm').value) return erro('Informe a Data da Monitoria.');
    if (!$('fbDf').value) return erro('Informe a Data do Feedback.');
    if (!$('fbCom').value.trim()) return erro('Escreva o comentário do colaborador.');
    if (!$('fbConc').dataset.valor) return erro('Marque se o colaborador concorda com o feedback.');
    if (!isFinite(nota)) return erro('A Nota Final deve ser um número.');
    lista.push({ id: uid(), tipo: 'feedback', idMonitoria: $('fbId').value.trim(), dataMonitoria: $('fbDm').value, dataFeedback: $('fbDf').value, comentario: $('fbCom').value.trim(), concorda: $('fbConc').dataset.valor, nota: nota > 0 && nota <= 1 ? nota * 100 : nota, nome: usuario.nome || '', criadoEm: new Date().toISOString(), origem: 'manual' });
    salvar(); cacheTxt = null; w.innerHTML = ''; render();
    toast(mon ? `Feedback de ${mon.nome.split(' ')[0]} lançado` : 'Feedback lançado');
  });
  w.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function formulario() {
  const w = wrapForm(); if (!w) return;
  const m = est.editando ? (lista.find(x => x.id === est.editando) || todas().find(x => x.id === est.editando)) : null;
  if (m && m.origem === 'importada') return verImportada(m);
  if (!m || m.pecs) return formularioPEC(m); // novas monitorias no modelo das PECs; antigas abrem no modelo antigo
  const so = m && !pode('monitorar');
  const usuario = (window.NUVEM && NUVEM.usuario && NUVEM.usuario()) || {};
  w.innerHTML = `<article class="cartao mon-form"><form id="monForm" novalidate autocomplete="off">
    <header class="cab-card"><span class="icb">${G.ic('headset')}</span><div><h2>${m ? 'Monitoria de ' + esc(m.nome) : 'Nova monitoria'}</h2><p>Marque cada critério. N/A não entra no cálculo.</p></div><button type="button" class="btn btn-sec" id="monFechar">Fechar</button></header>
    <div class="grade g4">
      <div class="campo c2"><span>Consultor <i class="obr">*</i></span><div class="auto" id="monAuto"><input id="monNome" placeholder="Digite o nome" value="${esc(m ? m.nome : '')}"${so ? ' disabled' : ''}><ul class="auto-lista" hidden></ul></div></div>
      <label class="campo"><span>Data <i class="obr">*</i></span><input type="date" id="monData" value="${m ? m.data : hoje()}"></label>
      <label class="campo"><span>Canal</span><select id="monCanal">${['Ligação', 'WhatsApp', 'E-mail', 'Chat'].map(c => `<option${m && m.canal === c ? ' selected' : ''}>${c}</option>`).join('')}</select></label>
      <label class="campo c2"><span>Atendimento (ID da ligação, negócio ou link)</span><input id="monAt" value="${esc(m ? m.atendimento || '' : '')}"></label>
      <label class="campo c2"><span>Avaliador(a)</span><input id="monAval" value="${esc(m ? m.avaliador : usuario.nome || '')}"></label>
    </div>
    <div class="mon-checklist">${CRITERIOS.map(([k, t, peso, d]) => `<div class="mon-item"><div><b>${esc(t)}</b> <small class="tag neutro">peso ${peso}</small><small class="dica">${esc(d)}</small></div><div class="seg mon-seg" data-k="${k}" data-valor="${m ? (m.respostas || {})[k] || '' : ''}">${RESP.map(([v, txt]) => `<button type="button" data-v="${v}" class="${m && (m.respostas || {})[k] === v ? 'on' : ''}">${txt}</button>`).join('')}</div></div>`).join('')}</div>
    <div class="mon-criticas"><b>${G.ic('alert', '')}Falha crítica (zera a nota)</b>${CRITICAS.map(c => `<label class="ck"><input type="checkbox" value="${esc(c)}"${m && (m.criticas || []).includes(c) ? ' checked' : ''}> ${esc(c)}</label>`).join('')}</div>
    <div class="grade g4">
      <label class="campo c2"><span>Pontos positivos</span><textarea id="monPos" rows="2">${esc(m ? m.positivos || '' : '')}</textarea></label>
      <label class="campo c2"><span>Pontos de melhoria</span><textarea id="monMel" rows="2">${esc(m ? m.melhorias || '' : '')}</textarea></label>
    </div>
    ${m ? '' : `<label class="ck mon-gerar"><input type="checkbox" id="monGerar" checked> Registrar o feedback desta monitoria no histórico do consultor (Buscar), com prazo de reavaliação em <input type="number" id="monPrazo" value="15" min="1" max="90" style="width:64px"> dias</label>`}
    <div class="barra-acoes mon-barra"><div class="msg" id="monMsg"></div><div class="mon-nota">Nota: <b id="monNotaV">—</b></div>${so ? '' : `<button type="submit" class="btn btn-pri">${G.ic('check')}Salvar monitoria</button>`}</div>
  </form></article>`;
  G.icones(w);
  const f = document.getElementById('monForm');
  let alvo = m ? { nome: m.nome, mat: m.matricula, supervisor: m.supervisor } : null;
  A.autocomplete(document.getElementById('monAuto'), {
    fonte: () => vigentes().map(c => c.nome).sort(cmpTxt),
    aoEscolher: v => { const c = vigentes().find(x => norm(x.nome) === norm(v)); alvo = c ? { nome: c.nome, mat: c.mat, supervisor: c.supervisor } : null; }
  });
  const ler_ = () => { const r = {}; $$('.mon-seg', f).forEach(s => { if (s.dataset.valor) r[s.dataset.k] = s.dataset.valor; }); return r; };
  const crits = () => $$('.mon-criticas input:checked', f).map(i => i.value);
  const atual = () => { const n = notaDe(ler_(), crits()); document.getElementById('monNotaV').innerHTML = tagNota(n); };
  f.addEventListener('click', e => { const bt = e.target.closest('.mon-seg button'); if (!bt || so) return; const s = bt.parentElement; s.dataset.valor = bt.dataset.v; $$('button', s).forEach(x => x.classList.toggle('on', x === bt)); atual(); });
  f.addEventListener('change', atual); atual();
  f.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault(); });
  document.getElementById('monFechar').onclick = () => { est.form = false; est.editando = null; w.innerHTML = ''; };
  f.addEventListener('submit', e => {
    e.preventDefault();
    const msg = document.getElementById('monMsg'), resp = ler_();
    const falta = CRITERIOS.filter(([k]) => !resp[k]).map(c => c[1]);
    if (!alvo) { msg.textContent = 'Escolha o consultor na lista.'; msg.className = 'msg erro'; return; }
    if (falta.length) { msg.textContent = 'Marque todos os critérios (ou N/A): ' + falta.join(', ') + '.'; msg.className = 'msg erro'; return; }
    const reg = m || { id: uid(), criadoEm: new Date().toISOString() };
    Object.assign(reg, { nome: alvo.nome, matricula: alvo.mat || '', supervisor: alvo.supervisor || '', data: document.getElementById('monData').value || hoje(), canal: document.getElementById('monCanal').value, atendimento: document.getElementById('monAt').value.trim(), avaliador: document.getElementById('monAval').value.trim(), respostas: resp, criticas: crits(), positivos: document.getElementById('monPos').value.trim(), melhorias: document.getElementById('monMel').value.trim(), atualizadoEm: new Date().toISOString() });
    reg.nota = notaDe(resp, reg.criticas);
    if (!m) lista.push(reg);
    salvar();
    const g = document.getElementById('monGerar');
    if (g && g.checked && A.registrarFeedback) A.registrarFeedback({ nome: reg.nome, matricula: reg.matricula, supervisor: reg.supervisor, data: reg.data, feedbackTipo: reg.nota >= META ? 'Positivo' : 'Construtivo', descricao: `Monitoria ${reg.canal.toLowerCase()} ${dataBR(reg.data)} · nota ${fmt(reg.nota, 1)}%.${reg.positivos ? ' Positivo: ' + reg.positivos + '.' : ''}${reg.melhorias ? ' Melhorar: ' + reg.melhorias + '.' : ''}${reg.criticas.length ? ' Falha crítica: ' + reg.criticas.join(', ') + '.' : ''}`, combinado: reg.melhorias, prazoDias: +(document.getElementById('monPrazo').value || 15), origem: 'Monitoria' });
    est.form = false; est.editando = null; est.mes = reg.data.slice(0, 7); w.innerHTML = ''; render();
    toast(`Monitoria de ${reg.nome.split(' ')[0]} salva: ${fmt(reg.nota, 1)}%`);
  });
  w.scrollIntoView({ behavior: 'smooth', block: 'start' });
}


/* ---------------- importação de monitorias (planilha da qualidade) ----------------
   Lê .xlsx/.csv, reconhece as colunas principais e guarda as demais como estão,
   para a análise por critério. Reimportar o mesmo arquivo atualiza (não duplica). */
const KEY_MODIMP = 'inovacao_mon_importacao_v1c'; // v1c: Colaborador = consultor e Nome/Email = avaliador (modelo Form1 da qualidade)
const P_CONS = ['colaborador', 'consultor', 'nome do consultor', 'nome do colaborador', 'agente', 'atendente', 'operador', 'nome'];
const P_MAT = ['id²', 'id2', 'id olos', 'matricula', 'mat', 'login'];
const P_DATA = ['data lancamento', 'data de lancamento', 'data da monitoria', 'data monitoria', 'data', 'dia', 'date', 'data chamada', 'data da ligacao', 'data do atendimento'];
const P_NOTA = ['nota final', 'nota', 'score', 'pontuacao', 'resultado', 'nota monitoria', '%'];
const P_AVAL = ['avaliador', 'avaliadora', 'nome do avaliador', 'monitor', 'monitora', 'nome do monitor', 'auditor', 'analista', 'monitor responsavel', 'responsavel'];
const P_CANAL = ['canal', 'tipo de monitoria', 'tipo de atendimento', 'midia'];
const P_AT = ['protocolo', 'id da ligacao', 'id ligacao', 'ligacao', 'id atendimento', 'atendimento', 'negocio', 'link', 'telefone'];
const P_SUP = ['supervisor', 'supervisora', 'lider'];
const P_POS = ['pontos positivos', 'positivo', 'pontos fortes'];
const P_MEL = ['pontos de melhoria', 'ponto de melhoria', 'melhorias', 'oportunidade de melhoria']; // comentários longos não entram por padrão (pesam muito)
const hashTxt = t => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const dataISO = v => { if (v === null || v === undefined || v === '') return ''; const t = String(v).trim(), m = t.match(/^(\d{4})[\/-](\d{1,2})$/) || t.match(/^(\d{1,2})[\/-](\d{4})$/); if (m) { const [ano, mes] = m[1].length === 4 ? [m[1], m[2]] : [m[2], m[1]]; return `${ano}-${String(mes).padStart(2, '0')}-01`; } const d = XLSXLeitor.dataExcel(typeof v === 'number' ? Math.floor(v) : v); return d || ''; };
const txtCel = v => v === null || v === undefined ? '' : typeof v === 'number' ? String(Math.round(v * 10000) / 10000).replace('.', ',') : String(v).trim();
let dlgImp = null;
// mesmo "tipo" de arquivo em meses diferentes (Dashboard Qualidade - Outubro / - Novembro) tem a mesma chave:
// o arquivo importado depois substitui os meses que ele traz, sem duplicar monitorias
const MESES_NOMES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const chaveDoArquivo = nome => hashTxt(norm(String(nome || '').replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' ')).replace(new RegExp('\\b(' + MESES_NOMES.join('|') + '|jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\\b', 'g'), ' ').replace(/\(\d+\)|\d+/g, ' ').replace(/[\s_.-]+/g, ' ').trim());
// mês pelo nome do arquivo ("… - Novembro") com o ano dos dados
function mesDoNomeArq(nome, meses) {
  const n = norm(String(nome || '')).replace(/\.[a-z0-9]+$/, '').replace(/[_]+/g, ' ');
  const ABR = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  let i = MESES_NOMES.findIndex(m => new RegExp('\\b' + m + '\\b').test(n));
  if (i < 0) i = ABR.findIndex(m => new RegExp('\\b' + m + '\\b').test(n));
  let ano = (n.match(/\b(20\d\d)\b/) || [])[1] || '';
  if (i < 0) { // 2026-09 / 09-2026 / 09.2026 / 09 26
    const a = n.match(/\b(20\d\d)[ .\/-](0?[1-9]|1[0-2])\b/), b = n.match(/\b(0?[1-9]|1[0-2])[ .\/-](20\d\d|\d\d)\b/);
    if (a) { ano = a[1]; i = +a[2] - 1; } else if (b) { i = +b[1] - 1; ano = b[2].length === 2 ? '20' + b[2] : b[2]; }
  }
  if (i < 0) return '';
  const mm = String(i + 1).padStart(2, '0'), anos = (meses || []).filter(m => m.slice(5) === mm).map(m => m.slice(0, 4)).sort();
  return (ano || anos.pop() || hoje().slice(0, 4)) + '-' + mm;
}
let filaImp = [], filaTot = 0, filaModo = 'tudo', filaMes = '', filaAuto = true, filaRes = [];
async function lerArquivoImp(file) {
  const msg = document.getElementById('miMsg');
  if (msg) { msg.textContent = 'Lendo o arquivo… (bases grandes levam alguns segundos)'; msg.className = 'msg'; }
  await new Promise(r => setTimeout(r, 40));
  // aba mais provável: a que tem coluna de consultor/nota (só ela é lida inteira); dashboards: a base da tabela dinâmica
  const pont = a => { const i = cabDe(a.linhas); const c = (a.linhas[i] || []).map(x => norm(String(x ?? ''))); return [P_CONS, P_NOTA, P_DATA, P_AVAL].filter(p => c.some(x => p.some(q => x === q || x.includes(q)))).length * 1000 + a.linhas.filter(Boolean).length + (/tabela dinamica/.test(norm(a.nome)) ? 500 : 0); };
  const prog = XLSXLeitor.barra(msg);
  const abas = (/\.csv$|\.txt$/i.test(file.name) ? [{ nome: file.name, linhas: A.parseCSV(await file.text()) }] : await XLSXLeitor.lerPlanilha(await file.arrayBuffer(), { progresso: prog, escolher: previas => { const boas = previas.filter(a => a.linhas.filter(Boolean).length > 1 && !/^bd\b|bd geral/.test(norm(a.nome)) && !/^feedbacks?$/.test(norm(a.nome).trim())).sort((a, b) => pont(b) - pont(a)); const metas = previas.filter(a => /meta/.test(norm(a.nome)) || /^feedbacks?$/.test(norm(a.nome).trim())).map(a => a.nome); return boas.length ? [...new Set([boas[0].nome, ...metas])] : previas.map(a => a.nome); } })).filter(a => a.linhas && a.linhas.filter(Boolean).length > 1);
  if (!abas.length) throw new Error('O arquivo não tem linhas.');
  const abaIA = abas.find(a => ehArquivoIA(a.linhas || []));
  if (abaIA) { importarIA(abaIA, file.name); return; }
  const secund = a => /^feedbacks?$|^meta$/.test(norm(a.nome).trim()) ? 1 : 0; // abas de apoio (Feedback, META) nunca são a base principal
  abas.sort((a, b) => secund(a) - secund(b) || pont(b) - pont(a) || (/^bd geral/.test(norm(a.nome)) ? 1 : 0) - (/^bd geral/.test(norm(b.nome)) ? 1 : 0));
  const mesArq = mesDoNomeArq(file.name, []);
  // base completa da qualidade (Fonte: Form1 com Colaborador, Nome, Monitoria e Data Lançamento) também entra sozinha
  const cab0 = (abas[0].linhas[cabDe(abas[0].linhas)] || []).map(c => norm(String(c ?? '')));
  const ehFonte = ['colaborador', 'nome', 'monitoria'].every(h => cab0.includes(h)) && cab0.some(h => h.startsWith('data lancamento'));
  mapear({ nome: file.name, abas, mes: filaMes || hoje().slice(0, 7), soMes: filaModo === 'mes', mesArq, auto: filaAuto && (!!mesArq || ehFonte), fila: filaTot > 1 ? `Arquivo ${filaTot - filaImp.length} de ${filaTot}` : '' }, 0);
}
/* ---------- seção da auditoria automática (IA) na guia Monitorias: separada das monitorias humanas ---------- */
const durTxt = s_ => { if (!s_) return '—'; const m = Math.floor(s_ / 60), x = Math.round(s_ % 60); return `${m}:${String(x).padStart(2, '0')}`; };
const corN = n => n === null || n === undefined ? '#8a96a8' : n >= 95 ? '#1b8a5a' : n >= 85 ? '#2a78d6' : n >= 70 ? '#b26b00' : '#c0362f';
const fpN = (v, d = 1) => v === null || v === undefined || !isFinite(v) ? '—' : fmt(v, d) + '%';
const gapTag = g => g === null || g === undefined || !isFinite(g) ? '<span class="dica">—</span>' : `<span class="ia-gap ${Math.abs(g) <= 5 ? 'ok' : g < 0 ? 'neg' : 'pos'}">${g > 0 ? '+' : ''}${fmt(g, 1)} p.p.</span>`;
// ligações auditadas com a justificativa da IA: só qualidade, coordenação e gerência
const veLigacoesIA = () => { const u = window.NUVEM && NUVEM.ativo && NUVEM.ativo() && NUVEM.usuario ? NUVEM.usuario() : null; return !u || ['Qualidade', 'Coordenação', 'Gerência', 'Administrador'].includes(u.perfil); };
// a mesma seção da IA para o Resultado gerencial (mês escolhido lá, sem filtro de equipe)
window.IA_SECAO = mes => { const salvo = { mes: est.mes, sup: est.sup, q: est.q }; try { est.mes = mes; est.sup = ''; est.q = ''; return secaoIA(); } catch (e) { console.error(e); return ''; } finally { Object.assign(est, salvo); } };
function secaoIA() {
  const alvo = est.q && A.identificarConsultor ? A.identificarConsultor(est.q.trim()) : null;
  const R = window.IA_RESUMO(est.mes, { sup: est.sup, alvo });
  if (!R.meses.length) return '';
  if (!R.n) return `<details class="cartao ia-sec"><summary class="cab-card"><span class="icb ia-ic">${G.ic('sparkles')}</span><div><h2>Auditoria automática (IA)</h2><p>Nenhuma ligação auditada pela IA em ${mesTxt(est.mes)}${est.sup || est.q ? ' com este filtro' : ''} · meses com auditoria: ${R.meses.map(mesTxt).join(', ')}</p></div></summary></details>`;
  const t = R.n, fx = R.faixas, mxI = Math.max(...R.itens.map(i => Math.max(i.ia, i.hum || 0)), .01);
  const kpi = (r, v, sub, cor) => `<div class="ia-k" style="--c:${cor}"><span>${r}</span><b>${v}</b><small>${sub}</small></div>`;
  return `<details class="cartao ia-sec" open><summary class="cab-card"><span class="icb ia-ic">${G.ic('sparkles')}</span><div><h2>Auditoria automática (IA) · ${mesTxt(est.mes)}</h2><p>${t} ligação(ões) auditada(s) pela IA${R.modelos.length ? ' · modelo ' + esc(R.modelos.join(', ')) : ''} · comparada com as monitorias humanas dos mesmos consultores no mês · clique para fechar</p></div></summary>
    <div class="ia-corpo">
      <div class="ia-ks">${kpi('Ligações auditadas', fmt(t, 0), `${R.cons.length} consultor(es)`, '#6250d6')}${kpi('Nota média IA', fpN(R.notaIA), 'score da auditoria', corN(R.notaIA))}${kpi('Nota média humana', fpN(R.notaH), `${R.nh} monitoria(s) dos mesmos consultores`, corN(R.notaH))}${kpi('Diferença IA − humana', R.gap === null ? '—' : `${R.gap > 0 ? '+' : ''}${fmt(R.gap, 1)} p.p.`, R.gap === null ? 'sem monitoria humana para comparar' : Math.abs(R.gap) <= 5 ? 'IA e humana alinhadas' : R.gap < 0 ? 'IA mais rigorosa' : 'IA mais branda', R.gap === null ? '#8a96a8' : Math.abs(R.gap) <= 5 ? '#1b8a5a' : '#b26b00')}${kpi('Abaixo de 70', `${R.baixo}`, fpN(R.baixo / t * 100, 0) + ' das ligações', R.baixo ? '#c0362f' : '#1b8a5a')}${kpi('Erro crítico', `${R.critico}`, 'apontado pela IA', R.critico ? '#c0362f' : '#1b8a5a')}${kpi('Duração média', durTxt(R.dur), 'das ligações auditadas', '#2a78d6')}</div>
      <div class="ia-faixas"><span>Faixas de nota da IA</span><div class="ia-fbar">${[['≥ 95', '#1b8a5a'], ['85–95', '#2a78d6'], ['70–85', '#e0a100'], ['< 70', '#c0362f']].map(([r, c], i) => fx[i] ? `<i style="flex:${fx[i]};background:${c}" title="${r}: ${fx[i]}">${r} · ${fx[i]}</i>` : '').join('')}</div></div>
      <div class="ia-g2">
        <div><h3 class="db-h3">Itens mais apontados · IA × humana</h3><p class="dica">% das ligações (IA) e das monitorias humanas dos mesmos consultores em que o item foi apontado</p>
          <div class="ia-itens">${R.itens.slice(0, 10).map(i => `<div><span title="${esc(i.pec)}"><i style="background:${COR_PEC[i.pec] || '#8a96a8'}"></i>${esc(i.item)}</span><div class="ia-bb"><i class="a" style="width:${i.ia / mxI * 100}%"></i><i class="h" style="width:${(i.hum || 0) / mxI * 100}%"></i></div><b>${fpN(i.ia * 100, 0)}<small>${i.hum === null ? '—' : fpN(i.hum * 100, 0)}</small></b></div>`).join('')}</div>
          <div class="ia-leg"><span><i class="a"></i>IA</span><span><i class="h"></i>Humana</span></div></div>
        <div><h3 class="db-h3">Por supervisor</h3><div class="tabela-wrap"><table class="tabela ia-tab"><thead><tr><th>Equipe</th><th class="dir">Ligações IA</th><th class="dir">Nota IA</th><th class="dir">Nota humana</th><th class="dir">Diferença</th></tr></thead><tbody>
          ${R.sups.map(g => `<tr><td><b>${esc(g.k)}</b><small>${g.cons} consultor(es)</small></td><td class="dir">${g.n}</td><td class="dir" style="color:${corN(g.nota)};font-weight:800">${fpN(g.nota)}</td><td class="dir">${fpN(g.notaH)}</td><td class="dir">${gapTag(g.nota !== null && g.notaH !== null ? g.nota - g.notaH : null)}</td></tr>`).join('')}</tbody></table></div>
          <h3 class="db-h3">PECs apontados pela IA</h3><div class="ia-pecs">${R.pecs.map(([pc, n]) => `<span style="--c:${COR_PEC[pc] || '#8a96a8'}"><b>${n}</b> ${esc(pc)}<small>${fpN(n / t * 100, 0)}</small></span>`).join('')}</div></div>
      </div>
      <h3 class="db-h3">Comparativo por consultor</h3>
      <div class="tabela-wrap ia-cons"><table class="tabela ia-tab"><thead><tr><th>Consultor</th><th>Supervisor</th><th class="dir">Ligações IA</th><th class="dir">Nota IA</th><th class="dir">Monitorias humanas</th><th class="dir">Nota humana</th><th class="dir">Diferença</th></tr></thead><tbody>
        ${R.cons.map(c => `<tr class="ia-ficha" data-nome="${esc(c.nome)}"><td><b>${esc(tituloNome(c.nome))}</b>${c.crit ? ' <span class="tag ruim">erro crítico</span>' : ''}</td><td>${esc(tituloNome(baseSup(c.sup || '')))}</td><td class="dir">${c.n}</td><td class="dir" style="color:${corN(c.nota)};font-weight:800">${fpN(c.nota)}</td><td class="dir">${c.nh || '—'}</td><td class="dir">${fpN(c.notaH)}</td><td class="dir">${gapTag(c.gap)}</td></tr>`).join('')}</tbody></table></div>
      ${veLigacoesIA() ? `<h3 class="db-h3">Ligações auditadas · menores notas primeiro (${t}) · clique para ver a justificativa da IA</h3>
      <div class="ia-lig">${R.ia.slice().sort((a, b) => (a.nota ?? 999) - (b.nota ?? 999)).map(x => `<details class="ia-l"><summary><span class="ia-n" style="--c:${corN(x.nota)}">${x.nota === null ? '—' : fmt(x.nota, 1)}</span><div><b>${esc(tituloNome(x.nome))}</b><small>${dataBR(x.data)} · ${durTxt(x.dur)} · ${esc(tituloNome(baseSup(x.sup || '')))}${x.critico ? ' · <b class="ruim">erro crítico</b>' : ''}</small></div><span class="ia-tags">${x.pecs.slice(0, 4).map(p => `<i style="--c:${COR_PEC[p.pec] || '#8a96a8'}" title="${esc(p.pec)}">${esc(p.item)}</i>`).join('')}${x.pecs.length > 4 ? `<i class="mais">+${x.pecs.length - 4}</i>` : ''}</span></summary>
        <div class="ia-just"><p><b>Justificativa da IA:</b> ${esc(x.just || '—')}</p><p class="dica">Arquivo ${esc(x.arquivo || '—')}${x.id ? ' · ID ' + esc(x.id) : ''}${x.modelo ? ' · ' + esc(x.modelo) : ''}</p></div></details>`).join('')}</div>` : ''}
    </div></details>`;
}
// arquivo da auditoria automática: guarda à parte (não mistura com as monitorias humanas); a mesma ligação (ID) importada de novo é atualizada
async function importarIA(aba, nomeArq) {
  const novas = parseIA(aba.linhas || []), msg = document.getElementById('miMsg');
  if (!novas.length) { if (msg) { msg.textContent = `${nomeArq}: não encontrei ligações auditadas (colunas Agente, Score e Data da chamada).`; msg.className = 'msg erro'; } if (filaImp.length) proximoDaFila(); return; }
  lista = ler(KEY, []) || [];
  const mapa = new Map(); lista.filter(r => r.tipo === 'loteia').forEach(r => (r.linhas || []).forEach(l => mapa.set(l[0] || (l[1] + '|' + l[3] + '|' + l[9]), l)));
  novas.forEach(l => mapa.set(l[0] || (l[1] + '|' + l[3] + '|' + l[9]), l));
  const todasIA = [...mapa.values()]; const saiIA = lista.filter(r => r.tipo === 'loteia').map(r => r.id); lista = lista.filter(r => r.tipo !== 'loteia');
  let i = 0; while (i < todasIA.length) { let j = i, tam = 0; while (j < todasIA.length && tam < 150000) { tam += JSON.stringify(todasIA[j]).length; j++; } lista.push({ id: uid(), tipo: 'loteia', arquivo: nomeArq, importadoEm: new Date().toISOString(), linhas: todasIA.slice(i, j) }); i = j; }
  const meses = [...new Set(novas.map(l => String(l[9]).slice(0, 7)))].sort();
  const listaIA = lista; await registrarImport('auditoria', nomeArq, saiIA.concat(listaIA.filter(r => r.tipo === 'loteia').map(r => r.id)), meses, novas.length, `${novas.length} ligação(ões) auditada(s)`); lista = listaIA;
  salvar();
  est.mes = meses[meses.length - 1] || est.mes;
  filaRes.push({ arquivo: nomeArq, mesArq: '', meses, n: novas.length, nMes: `${novas.length} auditoria(s) da IA`, ia: true, sup: 0, mon: 0, mesMeta: '' });
  toast(`${novas.length} auditoria(s) automática(s) importada(s)`);
  if (window.NUVEM && NUVEM.ativo && NUVEM.ativo()) NUVEM.publicarAgora();
  if (filaImp.length) { render(); proximoDaFila(); } else { render(); resumoImport(); }
}
function resumoImport() {
  const f = document.getElementById('monImpForm');
  f.innerHTML = `<header class="cab-card"><span class="icb">${G.ic('check')}</span><div><h2>Importação concluída</h2><p>${filaRes.length} arquivo(s) · cada um atualizou o mês do nome do arquivo</p></div></header>
    <table class="tabela"><thead><tr><th>Arquivo</th><th>Mês do arquivo</th><th class="dir">Monitorias do mês</th><th>Outros meses preenchidos</th><th>Metas (aba META)</th></tr></thead><tbody>${filaRes.map(x => `<tr><td>${esc(x.arquivo)}</td><td><b>${x.mesArq ? mesTxt(x.mesArq) : '—'}</b></td><td class="dir">${x.nMes ?? x.n}</td><td>${x.meses.filter(k => k !== x.mesArq).map(mesTxt).join(', ') || '—'}</td><td>${x.ia ? '<span class="tag ia">Auditoria automática (IA) · guardada à parte</span>' : x.mesMeta ? `${mesTxt(x.mesMeta)}: ${x.sup} supervisor(es), ${x.mon} monitor(es)` : '<span class="dica">sem aba META</span>'}</td></tr>`).join('')}</tbody></table>
    <div class="dlg-rod"><small class="msg"></small><span><button class="btn btn-pri" value="ok">${G.ic('check')}OK</button></span></div>`;
  G.icones(f);
}
async function proximoDaFila() {
  const file = filaImp.shift(); if (!file) return false;
  try { await lerArquivoImp(file); } catch (e) { const msg = document.getElementById('miMsg'); if (msg) { msg.textContent = `Não consegui ler ${file.name}: ${e.message}`; msg.className = 'msg erro'; } }
  return true;
}
// importação direta da base da IA: escolhe o arquivo e guarda à parte das monitorias humanas
async function importarArquivoIA(file) {
  if (!file) return;
  toast('Lendo a auditoria da IA…');
  try {
    const abas = /\.csv$|\.txt$/i.test(file.name) ? [{ nome: file.name, linhas: A.parseCSV(await file.text()) }] : await XLSXLeitor.lerPlanilha(await file.arrayBuffer(), {});
    const aba = abas.find(a => ehArquivoIA(a.linhas || []));
    if (!aba) { toast('Esse arquivo não parece a base da IA (faltam as colunas Agente, Score e PECs).', 'erro'); return; }
    abrirImportMon(); filaImp = []; filaRes = []; importarIA(aba, file.name);
  } catch (er) { toast('Não consegui ler o arquivo: ' + er.message, 'erro'); }
}
function abrirImportMon() {
  if (!dlgImp) { document.body.insertAdjacentHTML('beforeend', `<dialog class="dlg dlg-grande" id="dlgMonImp"><form method="dialog" class="dlg-in" id="monImpForm" novalidate></form></dialog>`); dlgImp = document.getElementById('dlgMonImp'); }
  const f = document.getElementById('monImpForm');
  f.innerHTML = `<header class="cab-card"><span class="icb">${G.ic('upload')}</span><div><h2>Importar monitorias</h2><p>Planilha (.xlsx/.xlsm), dashboard da qualidade ou CSV · pode escolher vários arquivos de uma vez</p></div></header>
    <div class="grade g3">
      <label class="campo c2"><span>Arquivo <i class="obr">*</i></span><input type="file" id="miArq" accept=".xlsx,.xlsm,.csv,.txt" multiple></label>
      <div class="campo"><span>O que ler</span><div class="seg mi-modo" id="miModo"><button type="button" data-v="tudo" class="on">Base toda</button><button type="button" data-v="mes">Só um mês</button></div></div>
      <label class="campo"><span id="miMesRot">Mês (para linhas sem data)</span><input type="month" id="miMes" value="${hoje().slice(0, 7)}"></label>
      <label class="ck c3 mi-auto"><input type="checkbox" id="miAuto" checked> <span><b>Automático</b> — a Fonte da qualidade (Form1) é lida e salva sozinha e atualiza todos os meses que ela traz; um dashboard com o mês no nome (ex.: "Dashboard Qualidade - Novembro") atualiza esse mês e as metas da aba META</span></label>
    </div>
    <div class="dlg-rod"><small class="msg" id="miMsg"></small><span><button class="btn btn-sec" value="cancelar" formnovalidate>Cancelar</button> <button type="button" class="btn btn-pri" id="miLer">${G.ic('arrow-right')}Continuar</button></span></div>`;
  G.icones(f); dlgImp.showModal();
  let modo = 'tudo';
  f.querySelectorAll('#miModo button').forEach(bt => bt.onclick = () => { modo = bt.dataset.v; f.querySelectorAll('#miModo button').forEach(x => x.classList.toggle('on', x === bt)); document.getElementById('miMesRot').textContent = modo === 'mes' ? 'Mês que quero ver' : 'Mês (para linhas sem data)'; });
  document.getElementById('miLer').onclick = async () => {
    const files = [...document.getElementById('miArq').files], msg = document.getElementById('miMsg');
    if (!files.length) { msg.textContent = 'Escolha o arquivo.'; msg.className = 'msg erro'; return; }
    // vários arquivos: um de cada vez, do mês mais antigo para o mais novo (o mais novo fica por último e vale para os meses repetidos)
    const ord = f => mesDoNomeArq(f.name, []) || '9999';
    filaAuto = document.getElementById('miAuto').checked; filaRes = [];
    filaImp = files.sort((a, b) => ord(a).localeCompare(ord(b)) || a.lastModified - b.lastModified); filaTot = files.length; filaModo = modo; filaMes = document.getElementById('miMes').value || hoje().slice(0, 7);
    await proximoDaFila();
  };
}
function cabDe(linhas) {
  for (let i = 0; i < Math.min(30, linhas.length); i++) { const l = linhas[i] || []; if (l.filter(c => c !== null && c !== undefined && String(c).trim() !== '' && isNaN(+c)).length >= 3) return i; }
  return 0;
}
function mapear(arq, iAba) {
  const f = document.getElementById('monImpForm'), aba = arq.abas[iAba], iCab = cabDe(aba.linhas);
  const cab = (aba.linhas[iCab] || []).map(c => String(c ?? '').replace(/\s+/g, ' ').trim());
  const salvo = (ler(KEY_MODIMP, {}) || {})[hashTxt(cab.join('|'))] || {};
  // na ordem de prioridade da lista: primeiro o nome exato, depois o que contém
  const exato = l_ => { for (const p of l_) { const i = cab.findIndex(c => c && norm(c) === p); if (i >= 0) return i; } return -1; };
  const palpite = l_ => { const i = exato(l_); if (i >= 0) return i; for (const p of l_) { const k = cab.findIndex(c => c && norm(c).includes(p)); if (k >= 0) return k; } return -1; };
  const cons = palpite(P_CONS);
  // Form1 da qualidade: Colaborador = consultor; Nome (ou Email) = quem avaliou
  const aval = (() => { const i = exato(P_AVAL); if (i >= 0) return i; const r = cab.findIndex(c => c && /avaliad|auditor|monitor(a)?\b/.test(norm(c)) && !/monitoria|tipo|modalidade/.test(norm(c))); if (r >= 0) return r; const n = cab.findIndex((c, i) => c && i !== cons && norm(c) === 'nome'); return n >= 0 ? n : cab.findIndex((c, i) => c && i !== cons && /^e-?mail$/.test(norm(c))); })();
  const g = { cons, mat: exato(P_MAT), data: palpite(P_DATA), nota: palpite(P_NOTA), aval, canal: palpite(P_CANAL), at: exato(P_AT), sup: palpite(P_SUP), pos: palpite(P_POS), mel: palpite(P_MEL), ...salvo };
  const sel = (id, rot, v, obr) => `<label class="campo"><span>${rot}${obr ? ' <i class="obr">*</i>' : ''}</span><select id="${id}"><option value="-1">—</option>${cab.map((c, i) => c ? `<option value="${i}"${i === v ? ' selected' : ''}>${esc(c)}</option>` : '').join('')}</select></label>`;
  f.innerHTML = `<header class="cab-card"><span class="icb">${G.ic('layers')}</span><div><h2>${esc(arq.nome)}</h2><p>${arq.fila ? `<b>${esc(arq.fila)}</b> · ` : ''}Confira as colunas. As que não forem escolhidas aqui ficam guardadas como estão (critérios, comentários…).</p></div></header>
    ${arq.abas.length > 1 ? `<label class="campo"><span>Aba</span><select id="miAba">${arq.abas.map((a, i) => `<option value="${i}"${i === iAba ? ' selected' : ''}>${esc(a.nome)} (${a.linhas.filter(Boolean).length} linhas)</option>`).join('')}</select></label>` : ''}
    <div class="grade g4">
      ${sel('miCons', 'Consultor (nome)', g.cons, true)}${sel('miMat', 'Matrícula / login', g.mat)}${sel('miData', 'Data da monitoria', g.data)}${sel('miNota', 'Nota final', g.nota)}
      ${sel('miAval', 'Avaliador(a)', g.aval)}${sel('miCanal', 'Canal', g.canal)}${sel('miAt', 'Atendimento (ID/protocolo)', g.at)}${sel('miSup', 'Supervisor', g.sup)}
      ${sel('miPos', 'Pontos positivos', g.pos)}${sel('miMel', 'Pontos de melhoria / obs.', g.mel)}
    </div>
    <div class="dlg-rod"><small class="msg" id="miMsg"></small><span><button type="button" class="btn btn-sec" id="miVoltar">Voltar</button> <button type="button" class="btn btn-pri" id="miProc">${G.ic('check')}Conferir</button></span></div>`;
  G.icones(f);
  if (document.getElementById('miAba')) document.getElementById('miAba').onchange = e => mapear(arq, +e.target.value);
  document.getElementById('miVoltar').onclick = abrirImportMon;
  document.getElementById('miProc').onclick = () => {
    const v = id => +document.getElementById(id).value;
    const m = { cons: v('miCons'), mat: v('miMat'), data: v('miData'), nota: v('miNota'), aval: v('miAval'), canal: v('miCanal'), at: v('miAt'), sup: v('miSup'), pos: v('miPos'), mel: v('miMel') };
    if (m.cons < 0 && m.mat < 0) { const x = document.getElementById('miMsg'); x.textContent = 'Escolha a coluna do consultor (nome ou matrícula).'; x.className = 'msg erro'; return; }
    const mods = ler(KEY_MODIMP, {}) || {}; mods[hashTxt(cab.join('|'))] = m; gravar(KEY_MODIMP, mods);
    conferir(arq, aba, iCab, cab, m);
  };
  // automático: colunas obrigatórias reconhecidas → segue sozinho
  if (arq.auto && (g.cons >= 0 || g.mat >= 0) && g.data >= 0 && g.nota >= 0 && g.aval >= 0) setTimeout(() => document.getElementById('miProc') && document.getElementById('miProc').click(), 60);
}
/* respostas de critério (Sim/Não/NA…) → 1 / 0,5 / 0 / vazio */
const CONF = { sim: 1, s: 1, ok: 1, conforme: 1, atende: 1, atendeu: 1, '1': 1, x: 1, yes: 1, nao: 0, n: 0, nok: 0, 'nao conforme': 0, 'nao atende': 0, 'nao atendeu': 0, '0': 0, no: 0, parcial: .5, 'atende parcialmente': .5, 'parcialmente': .5, na: null, 'n/a': null, 'nao se aplica': null, '-': null };
const confDe = v => { const k = norm(String(v ?? '')).replace(/\s+/g, ' '); return Object.prototype.hasOwnProperty.call(CONF, k) ? CONF[k] : undefined; };
/* classifica as colunas extras: critério (Sim/Não), número, categoria (poucos valores) ou texto livre (descartado) */
function classificar(linhas, extras) {
  const crit = [], num_ = [], cat = [], fora = [];
  extras.forEach(([h, i]) => {
    const vs = []; for (const { l } of linhas) { const v = l[i]; if (v !== null && v !== undefined && String(v).trim() !== '') vs.push(v); }
    if (!vs.length) return;
    const conf = vs.filter(v => confDe(v) !== undefined).length;
    const soNum = vs.every(v => typeof v === 'number' || /^\d+([.,]\d+)?$/.test(String(v).trim())), maior1 = soNum && vs.some(v => +String(v).replace(',', '.') > 1); // "Feedback realizado" 0 a 3 (às vezes como texto)
    if (!maior1 && conf / vs.length >= .8 && new Set(vs.map(v => norm(String(v)))).size <= 6) crit.push([h, i]);
    else if (vs.every(v => typeof v === 'number' || (A.num(String(v).replace('%', '')) !== null && /^[\d.,%\s-]+$/.test(String(v))))) num_.push([h, i]);
    else if (new Set(vs.map(v => String(v).trim())).size <= 40) cat.push([h, i]);
    else fora.push(h);
  });
  return { crit, num: num_, cat, fora };
}
const FIXAS = 10; // data, nome, mat, sup, aval, canal, atendimento, nota, positivos, melhorias
function processarMon(arq, aba, iCab, cab, m) {
  const linhas = []; for (let i = iCab + 1; i < aba.linhas.length; i++) { const l = aba.linhas[i]; if (l && l.some(c => c !== null && c !== undefined && String(c).trim() !== '')) linhas.push({ l, r: i }); }
  const notasBrutas = m.nota < 0 ? [] : linhas.map(x => x.l[m.nota]).map(v => typeof v === 'number' ? v : A.num(String(v ?? '').replace('%', ''))).filter(v => v !== null && isFinite(v));
  let mx = 0; notasBrutas.forEach(v => { if (v > mx) mx = v; });
  const fmtNota = m.nota < 0 ? '' : ((aba.formatos || [])[linhas[0] && linhas[0].r] || [])[m.nota];
  const escala = fmtNota === 'pct' || mx <= 1.0001 ? 100 : mx <= 10 ? 10 : 1;
  const usadas = new Set(Object.values(m).filter(i => i >= 0));
  const extras = cab.map((c, i) => [c, i]).filter(([c, i]) => c && !usadas.has(i));
  const cls = classificar(linhas, extras);
  const idx = A.indiceConsultores ? A.indiceConsultores() : null;
  const achar_ = v => idx && A.identificarCom ? A.identificarCom(v, idx) : null;
  const regs = [], fora = new Map(), vistas = new Set(); let semData = 0, duplicadas = 0, ignoradas = 0;
  const cel = (l, i) => i >= 0 ? txtCel(l[i]) : '';
  for (const { l } of linhas) {
    const nomeTxt = cel(l, m.cons), matTxt = cel(l, m.mat);
    if (!nomeTxt && !matTxt) continue;
    const c = (window.PESSOAS && PESSOAS.achar({ mat: matTxt, nome: nomeTxt })) || (matTxt && achar_(matTxt)) || (nomeTxt && achar_(nomeTxt)) || null;
    if (!c && window.PESSOAS && PESSOAS.ignorado(nomeTxt || matTxt)) { ignoradas++; continue; }
    // a mesma monitoria repetida no arquivo (mesmo atendimento, ou mesma pessoa, data, avaliador e nota) entra uma vez
    const atTxt = cel(l, m.at), kDup = atTxt ? 'a:' + atTxt.replace(/\D/g, '') + '|' + (m.data >= 0 ? String(l[m.data]) : '') : 'p:' + [nomeTxt || matTxt, m.data >= 0 ? String(l[m.data]) : '', cel(l, m.aval), m.nota >= 0 ? String(l[m.nota]) : ''].join('|');
    if (vistas.has(kDup)) { duplicadas++; continue; } vistas.add(kDup);
    let data = m.data >= 0 ? dataISO(l[m.data]) : '';
    if (!data) { semData++; data = arq.mes + '-01'; }
    if (arq.soMes && data.slice(0, 7) !== arq.mes) continue;
    let nota = null;
    if (m.nota >= 0) { const raw = l[m.nota]; const n = typeof raw === 'number' ? raw : A.num(String(raw ?? '').replace('%', '')); if (n !== null && isFinite(n)) nota = Math.round(n * escala * 10) / 10; }
    const nome = c ? c.nome : nomeTxt.toUpperCase();
    if (!c) { const k = nomeTxt || matTxt, x = fora.get(k) || { texto: k, mat: matTxt && matTxt !== k ? matTxt : '', n: 0 }; x.n++; fora.set(k, x); }
    regs.push([data, nome, (c && c.mat) || matTxt, (m.sup >= 0 && cel(l, m.sup).toUpperCase()) || (c && c.supervisor) || '', cel(l, m.aval), cel(l, m.canal), cel(l, m.at).slice(0, 60), nota, cel(l, m.pos).slice(0, 2000), cel(l, m.mel).slice(0, 2000),
      ...cls.crit.map(([, i]) => { const v = confDe(l[i]); return v === undefined ? null : v; }),
      ...cls.num.map(([, i]) => { const v = typeof l[i] === 'number' ? l[i] : A.num(String(l[i] ?? '').replace('%', '')); return v === null || !isFinite(v) ? null : Math.round(v * 10000) / 10000; }),
      ...cls.cat.map(([, i]) => cel(l, i).slice(0, 60) || null)]);
  }
  return { regs, fora: [...fora.values()].sort((a, b) => b.n - a.n), semData, escala, cls, duplicadas, ignoradas };
}
/* grava em lotes por mês (um registro por mês, com as linhas compactadas) */
function montarLotes(arq, r, mesesSel) {
  const chaveArq = chaveDoArquivo(arq.nome);
  const porMes = {}; r.regs.forEach(x => { const m = x[0].slice(0, 7); if (!mesesSel || mesesSel.includes(m)) (porMes[m] = porMes[m] || []).push(x); });
  const lotes = [], agora = new Date().toISOString(), nc = r.cls.crit.length, nn = r.cls.num.length;
  // compacto: dia do mês e textos repetidos (nome, matrícula, supervisor, avaliador, canal, categorias) viram índice num dicionário
  const ehDic = k => (k >= 1 && k <= 5) || k >= FIXAS + nc + nn;
  Object.entries(porMes).forEach(([mes, xs]) => {
    let parte = 1, atual = [], tam = 0, dic = [], idx = new Map();
    const cod = v => { if (v === null || v === undefined || v === '') return null; let i = idx.get(v); if (i === undefined) { i = dic.length; dic.push(v); idx.set(v, i); tam += String(v).length + 3; } return i; };
    const fecha = () => { if (!atual.length) return; lotes.push({ id: `monlote-${chaveArq}-${mes}-${parte}`, tipo: 'lote', v: 2, arquivo: arq.nome, chaveArq, mes, parte, importadoEm: agora, atualizadoEm: agora, crit: r.cls.crit.map(c => c[0]), num: r.cls.num.map(c => c[0]), cat: r.cls.cat.map(c => c[0]), dic, linhas: atual }); parte++; atual = []; tam = 0; dic = []; idx = new Map(); };
    xs.forEach(x => {
      const l = x.map((v, k) => k === 0 ? +v.slice(8, 10) : ehDic(k) ? cod(v) : v === '' ? null : v);
      while (l.length && l[l.length - 1] === null) l.pop();
      const t = JSON.stringify(l).length + 1; if (tam + t > 140000) fecha();
      atual.push(l); tam += t;
    });
    fecha();
  });
  return { lotes, chaveArq, meses: Object.keys(porMes).sort() };
}
/* histórico de importações (Configuração → Importações): o servidor guarda o que vai mudar para poder desfazer */
async function registrarImport(tipo, arquivo, ids, meses, linhas, resumo) {
  if (!window.NUVEM || !NUVEM.ativo || !NUVEM.ativo() || !NUVEM.api) return null;
  try { const r = await NUVEM.api('POST', '/importacao/iniciar', { tipo, arquivo, ids, meses, linhas, resumo }); return r && r.id; }
  catch (e) { console.warn('Histórico da importação não registrado:', e.message); return null; }
}
A.registrarImport = registrarImport;
function conferir(arq, aba, iCab, cab, m) {
  const f = document.getElementById('monImpForm');
  f.querySelector('.dlg-rod .msg').textContent = 'Processando…';
  setTimeout(() => {
    let r = processarMon(arq, aba, iCab, cab, m);
    const contaMes = {}; r.regs.forEach(x => { const k = x[0].slice(0, 7); contaMes[k] = (contaMes[k] || 0) + 1; });
    const todosMeses = Object.keys(contaMes).sort();
    // base muito grande: sugere os 6 meses mais recentes (o navegador tem espaço limitado)
    // mês no nome do arquivo: atualiza esse mês; os outros meses do arquivo só entram se ainda não houver monitorias deles
    const jaTem = new Set((ler(KEY, []) || []).filter(x => x.tipo === 'lote' || x.data).map(x => x.mes || String(x.data || '').slice(0, 7)));
    // a Fonte é a base oficial e mais atual: substitui todos os meses que traz. O dashboard (mês no nome) só preenche meses
    // que ainda não têm monitorias — dele vêm as metas da aba META — para não voltar a um retrato mais antigo da base
    const padrao = arq.mesArq ? todosMeses.filter(k => !jaTem.has(k)) : r.regs.length > 25000 ? todosMeses.slice(-6) : todosMeses;
    let { lotes, chaveArq, meses } = montarLotes(arq, r, padrao);
    const notas = r.regs.map(x => x[7]).filter(v => v !== null);
    const tam = JSON.stringify(lotes).length;
    // aba META do arquivo (metas de supervisores e monitores do mês do arquivo)
    const metaAba = { sup: [], mon: [], tot: {} }; arq.abas.filter(a => a !== aba && /meta/.test(norm(a.nome))).forEach(a => { const x = lerAbaMeta(a); metaAba.sup.push(...x.sup); metaAba.mon.push(...x.mon); Object.assign(metaAba.tot, x.tot); });
    // aba Feedback da Fonte: ID Monitoria, datas, comentário, concorda e nota — substitui os feedbacks importados antes
    const fbsArq = (() => { const a = arq.abas.find(x => x !== aba && /^feedbacks?$/.test(norm(x.nome).trim())); if (!a) return null; const L = a.linhas || []; const iH = L.findIndex(l => (l || []).some(v => /^id monitoria/.test(norm(String(v ?? ''))))); if (iH < 0) return null;
      const H = L[iH].map(v => norm(String(v ?? ''))), c = re => H.findIndex(h => re.test(h)), iId = c(/^id monitoria/), iDm = c(/^data da monitoria/), iDf = c(/^data do feedback/), iCo = c(/comentario/), iCc = c(/concorda/), iNt = c(/^nota final/), iNm = c(/^nome$/);
      const out = []; L.slice(iH + 1).forEach(l => { if (!l || l[iId] === null || l[iId] === undefined || l[iId] === '') return; out.push([String(l[iId]).replace(/\.0+$/, ''), XLSXLeitor.dataExcel(l[iDm]) || '', XLSXLeitor.dataExcel(l[iDf]) || '', iCc >= 0 ? String(l[iCc] ?? '') : '', iNt >= 0 && l[iNt] !== null && l[iNt] !== '' ? +l[iNt] : null, iCo >= 0 ? String(l[iCo] ?? '').slice(0, 300) : '', iNm >= 0 ? String(l[iNm] ?? '') : '']); });
      return out; })();
    const mesMeta = () => mesDoNomeArq(arq.nome, todosMeses); // metas só com o mês no nome do arquivo (evita gravar a meta de um mês em outro) // o mês do dashboard (nome do arquivo) ou o mais recente dele
    f.innerHTML = `<header class="cab-card"><span class="icb">${G.ic('check')}</span><div><h2>Conferir antes de salvar</h2><p>${esc(arq.nome)} · ${meses.map(mesTxt).join(', ') || '—'}</p></div></header>
      <div class="an-chips"><span><small>Monitorias</small><b>${r.regs.length.toLocaleString('pt-BR')}</b></span><span><small>Nota média</small><b>${notas.length ? fmt(notas.reduce((a, b) => a + b, 0) / notas.length, 1) + '%' : '—'}</b></span><span><small>Critérios (Sim/Não)</small><b>${r.cls.crit.length}</b></span><span><small>Outros campos</small><b>${r.cls.num.length + r.cls.cat.length}</b></span><span><small>Fora do BD</small><b>${r.fora.length}</b></span></div>
      ${r.semData ? `<p class="aviso-fluxo">${r.semData} linha(s) sem data: ficam em ${mesTxt(arq.mes)}.</p>` : ''}
      ${todosMeses.length > 1 ? `<div class="mi-meses"><b>Meses a importar</b>${todosMeses.map(k => `<label class="ck"><input type="checkbox" value="${k}"${padrao.includes(k) ? ' checked' : ''}> ${mesTxt(k)} <small>${contaMes[k].toLocaleString('pt-BR')}</small></label>`).join('')}${r.regs.length > 25000 ? '<small class="dica">Base grande: marcamos os 6 meses mais recentes para o site continuar leve.</small>' : ''}</div>` : ''}
      ${fbsArq ? `<p class="aviso-fluxo">${G.ic('clipboard', '')} <b>Aba Feedback encontrada:</b> ${fbsArq.length.toLocaleString('pt-BR')} feedback(s). Eles cruzam com as monitorias pelo ID Monitoria (= ID Ligação) e substituem os feedbacks importados antes.</p>` : ''}
      ${metaAba.sup.length + metaAba.mon.length ? `<p class="aviso-fluxo">${G.ic('target', '')} <b>Aba META encontrada:</b> ${metaAba.sup.length} supervisor(es) e ${metaAba.mon.length} monitor(es), com Qtd e meta. ${mesMeta() ? `Ela passa a definir quem estava ativo e as metas de <b id="miMesMeta">${mesTxt(mesMeta())}</b>.` : '<b>O nome do arquivo não tem o mês: as metas desta aba não serão usadas.</b> Renomeie com o mês (ex.: "Dashboard Qualidade - Setembro") e importe de novo.'}</p>` : ''}
      ${r.cls.crit.length ? `<p class="dica"><b>Critérios:</b> ${r.cls.crit.map(c => esc(c[0])).join(' · ')}</p>` : ''}
      ${r.cls.num.length + r.cls.cat.length ? `<p class="dica"><b>Também guardados:</b> ${r.cls.num.concat(r.cls.cat).map(c => esc(c[0])).join(' · ')}</p>` : ''}
      ${r.cls.fora.length ? `<p class="dica">Texto livre não guardado (deixa o site leve): ${r.cls.fora.slice(0, 10).map(esc).join(', ')}${r.cls.fora.length > 10 ? '…' : ''}</p>` : ''}
      <div id="miComp"></div>
      ${r.duplicadas || r.ignoradas ? `<p class="dica">${r.duplicadas ? `${r.duplicadas.toLocaleString('pt-BR')} linha(s) repetida(s) no arquivo entraram uma vez só. ` : ''}${r.ignoradas ? `${r.ignoradas.toLocaleString('pt-BR')} linha(s) de quem não é consultor ficaram de fora.` : ''}</p>` : ''}
      ${r.fora.length ? `<div class="ps-box"><p class="aviso-fluxo">${G.ic('alert', '')} <b>${r.fora.length} nome(s) do arquivo não foram encontrados no BD.</b> Escolha a pessoa de cada um — a ligação fica guardada e as próximas importações já encontram sozinhas.</p><div id="miPessoas"></div></div>` : ''}
      <p class="dica">Nota na escala ${r.escala === 100 ? '0 a 1 (convertida para %)' : r.escala === 10 ? '0 a 10 (convertida para %)' : '0 a 100'} · <span id="miTam">${lotes.length} pacote(s) · ${fmt(tam / 1024, 0)} KB</span>. Importar de novo um arquivo com o mesmo nome substitui os meses dele.</p>
      <div class="dlg-rod"><small class="msg" id="miMsg"></small><span><button type="button" class="btn btn-sec" id="miVoltar2">Voltar</button> <button type="button" class="btn btn-pri" id="miSalvar"${r.regs.length ? '' : ' disabled'}>${G.ic('check')}Salvar ${r.regs.length.toLocaleString('pt-BR')} monitoria(s)</button></span></div>`;
    G.icones(f);
    let uiP = null;
    if (r.fora.length && window.PESSOAS) uiP = PESSOAS.resolverUI(document.getElementById('miPessoas'), r.fora, falta => { const b = document.getElementById('miSalvar'); if (b) { b.dataset.falta = falta; b.title = falta ? `Escolha a pessoa dos ${falta} nome(s) não encontrado(s)` : ''; } const x = document.getElementById('miMsg'); if (x) { x.textContent = falta ? `Falta escolher ${falta} pessoa(s).` : ''; x.className = 'msg' + (falta ? ' erro' : ''); } });
    // o que muda em relação ao que já está no site (nos meses que serão substituídos)
    const comparar = () => { const el = document.getElementById('miComp'); if (!el) return; const sel = new Set(meses);
      const kM = x => (x.atendimento ? 'a:' + String(x.atendimento).replace(/\D/g, '') : 'p:' + norm(x.nome) + '|' + x.data + '|' + norm(String(x.avaliador || ''))) ;
      const antes = new Map(todas().filter(x => x.origem === 'importada' && sel.has(String(x.data).slice(0, 7))).map(x => [kM(x), x]));
      let novas = 0, alteradas = 0, iguais = 0; const agora_ = new Set();
      r.regs.filter(x => sel.has(x[0].slice(0, 7))).forEach(x => { const k = x[6] ? 'a:' + String(x[6]).replace(/\D/g, '') : 'p:' + norm(x[1]) + '|' + x[0] + '|' + norm(String(x[4] || '')); agora_.add(k); const a = antes.get(k); if (!a) novas++; else if (a.nota !== x[7] || norm(a.nome) !== norm(x[1])) alteradas++; else iguais++; });
      const saem = [...antes.keys()].filter(k => !agora_.has(k)).length;
      el.innerHTML = antes.size || novas ? `<div class="an-chips mi-comp"><span><small>Novas</small><b>${novas.toLocaleString('pt-BR')}</b></span><span><small>Alteradas</small><b>${alteradas.toLocaleString('pt-BR')}</b></span><span><small>Iguais</small><b>${iguais.toLocaleString('pt-BR')}</b></span><span class="${saem ? 'alerta' : ''}"><small>Saem (não estão no arquivo)</small><b>${saem.toLocaleString('pt-BR')}</b></span></div>` : ''; };
    comparar();
    document.getElementById('miVoltar2').onclick = () => mapear(arq, arq.abas.indexOf(aba));
    const atualizarSel = () => { const sel = [...f.querySelectorAll('.mi-meses input:checked')].map(i => i.value); ({ lotes, chaveArq, meses } = montarLotes(arq, r, sel)); const n = meses.reduce((a, k) => a + contaMes[k], 0); document.getElementById('miTam').textContent = `${lotes.length} pacote(s) · ${fmt(JSON.stringify(lotes).length / 1024, 0)} KB`; document.getElementById('miSalvar').innerHTML = `${G.ic('check', '')}Salvar ${n.toLocaleString('pt-BR')} monitoria(s)`; document.getElementById('miSalvar').disabled = !n && !(metaAba.sup.length + metaAba.mon.length && mesMeta()) && !(fbsArq && fbsArq.length); if (!n && metaAba.sup.length + metaAba.mon.length && mesMeta()) document.getElementById('miSalvar').innerHTML = `${G.ic('check', '')}Salvar só as metas`; };
    f.querySelectorAll('.mi-meses input').forEach(i => i.onchange = () => { atualizarSel(); comparar(); });
    if (arq.auto && !r.fora.length) setTimeout(() => { const b = document.getElementById('miSalvar'); if (b) b.click(); }, 80);
    if (todosMeses.length > 1) atualizarSel();
    document.getElementById('miSalvar').onclick = async () => {
      const bS = document.getElementById('miSalvar');
      if (uiP && uiP.faltando()) { const x = document.getElementById('miMsg'); x.textContent = `Escolha a pessoa dos ${uiP.faltando()} nome(s) não encontrado(s) antes de salvar.`; x.className = 'msg erro'; document.getElementById('miPessoas').scrollIntoView({ block: 'center' }); return; }
      if (uiP) { uiP.gravar(); r = processarMon(arq, aba, iCab, cab, m); const sel = [...f.querySelectorAll('.mi-meses input:checked')].map(i => i.value); ({ lotes, chaveArq, meses } = montarLotes(arq, r, sel.length ? sel : padrao)); }
      bS.disabled = true;
      lista = ler(KEY, []) || [];
      // histórico: o servidor guarda uma cópia do que será substituído (para poder desfazer)
      const sai = lista.filter(x => (x.tipo === 'lote' && meses.includes(x.mes)) || (x.origem === 'importada' && (meses.includes(String(x.data || '').slice(0, 7)) || x.arquivo === arq.nome)) || (fbsArq && fbsArq.length && x.tipo === 'lotefb')).map(x => x.id);
      await registrarImport('monitorias', arq.nome, sai.concat(lotes.map(x => x.id)), meses, r.regs.length, `${meses.map(mesTxt).join(', ')}${fbsArq && fbsArq.length ? ' · com feedbacks' : ''}`);
      bS.disabled = false;
      // atualização mês a mês: o mês importado substitui tudo o que havia dele (de qualquer arquivo), sem somar bases repetidas
      lista = lista.filter(x => !(x.tipo === 'lote' && meses.includes(x.mes)) && !(x.origem === 'importada' && meses.includes(String(x.data || '').slice(0, 7))) && !(x.origem === 'importada' && x.arquivo === arq.nome)).concat(lotes);
      if (fbsArq && fbsArq.length) { lista = lista.filter(x => x.tipo !== 'lotefb'); { let i = 0; while (i < fbsArq.length) { let j = i, tam = 0; while (j < fbsArq.length && tam < 150000) { tam += JSON.stringify(fbsArq[j]).length; j++; } lista.push({ id: uid(), tipo: 'lotefb', arquivo: arq.nome, importadoEm: new Date().toISOString(), linhas: fbsArq.slice(i, j) }); i = j; } } }
      const novo = JSON.stringify(lista); let ok = true; try { localStorage.setItem(KEY, novo); } catch (e) { ok = false; } invalidarK();
      if (!ok || (localStorage.getItem(KEY) || '').length !== novo.length) { const x = document.getElementById('miMsg'); x.textContent = 'O navegador ficou sem espaço para guardar tantas monitorias. Desmarque alguns meses e salve de novo.'; x.className = 'msg erro'; return; }
      if (metaAba.sup.length + metaAba.mon.length && mesMeta()) { const D2 = ler(KEY_DES, {}) || {}, mm = D2.metasMon = D2.metasMon || {}; mm.planilha = Object.fromEntries(Object.entries(mm.planilha || {}).filter(([k, v]) => v && mesDoNomeArq(v.arquivo, [k]) === k)); mm.planilha[mesMeta()] = { arquivo: arq.nome, em: new Date().toISOString(), sup: metaAba.sup, mon: metaAba.mon, tot: metaAba.tot }; gravar(KEY_DES, D2); }
      est.mes = meses[meses.length - 1] || est.mes; est.pag = 1;
      filaRes.push({ arquivo: arq.nome, mesArq: arq.mesArq, meses: meses.slice(), n: meses.reduce((a, k) => a + contaMes[k], 0), nMes: arq.mesArq ? (meses.includes(arq.mesArq) ? contaMes[arq.mesArq] || 0 : 'mantidas as da Fonte') : null, sup: metaAba.sup.length, mon: metaAba.mon.length, mesMeta: metaAba.sup.length + metaAba.mon.length ? mesMeta() : '' });
      if (filaImp.length) { render(); proximoDaFila(); }
      else if (filaRes.length > 1 || arq.auto) { render(); resumoImport(); }
      else { dlgImp.close(); render(); }
      toast(`${meses.reduce((a, k) => a + contaMes[k], 0).toLocaleString('pt-BR')} monitoria(s) importada(s)`);
      if (window.NUVEM && NUVEM.ativo && NUVEM.ativo()) NUVEM.publicarAgora();
    };
  }, 30);
}
/* lotes viram registros na tela (sem gravar de novo) */
let cacheTxt = null, cacheTodas = [];
function todas() {
  const t = textoKEY() || '[]';
  if (t === cacheTxt) return cacheTodas;
  const raw = JSON.parse(t) || [], out = [];
  // a mesma monitoria vinda de arquivos diferentes (ex.: dashboards de meses diferentes com o histórico inteiro) conta uma vez só:
  // vale a do arquivo importado por último
  raw.sort((a, b) => String(b.importadoEm || '').localeCompare(String(a.importadoEm || '')));
  const visto = new Map(), idsFonte = new Set();
  raw.forEach(r => {
    if (r.tipo === 'feedback' || r.tipo === 'lotefb' || r.tipo === 'loteia') return; // feedbacks e auditoria da IA têm visão própria
    // lançada na plataforma: se a mesma ligação (ID Ligação) já veio na Fonte importada, vale a da Fonte (sem duplicar)
    if (r.tipo !== 'lote') { if (r && r.data && !(r.atendimento && idsFonte.has(idKey(r.atendimento)))) out.push(r); return; }
    const nc = (r.crit || []).length, nn = (r.num || []).length;
    const dz = r.v === 2 ? (v => typeof v === 'number' ? r.dic[v] : v) : (v => v);
    (r.linhas || []).forEach((l0, i) => {
      const l = r.v === 2 ? l0.map((v, k) => k === 0 ? `${r.mes}-${String(v).padStart(2, '0')}` : (k >= 1 && k <= 5) || k >= FIXAS + nc + nn ? dz(v) : v) : l0;
      const crit = {}, campos = {};
      (r.crit || []).forEach((h, k) => { const v = l[FIXAS + k]; if (v !== null && v !== undefined) { crit[h] = v; campos[h] = v === 1 ? 'Sim' : v === 0 ? 'Não' : 'Parcial'; } });
      (r.num || []).forEach((h, k) => { const v = l[FIXAS + nc + k]; if (v !== null && v !== undefined) campos[h] = v; });
      (r.cat || []).forEach((h, k) => { const v = l[FIXAS + nc + nn + k]; if (v) campos[h] = v; });
      const ch = [l[0], norm(String(l[1] || '')), limpaAval(l[4]), l[7]].join('|'), dono = visto.get(ch);
      if (dono !== undefined && dono !== r.chaveArq) return; visto.set(ch, r.chaveArq); if (l[6]) idsFonte.add(idKey(l[6]));
      out.push({ id: r.id + ':' + i, loteId: r.id, idx: i, origem: 'importada', arquivo: r.arquivo, data: l[0], nome: l[1], matricula: l[2], supervisor: l[3], avaliador: l[4], canal: l[5], atendimento: l[6], nota: l[7], positivos: l[8], melhorias: l[9], crit, campos, respostas: {}, criticas: [] });
    });
  });
  cacheTxt = t; cacheTodas = out; return out;
}
A.monitorias = todas;
/* monitorias de uma pessoa num período (para as análises de treinamento e supervisão) */
A.analiseMonitorias = (nome, mat, ini, fim) => {
  const tudo = todas(); if (!tudo.length) return null;
  const c = A.identificarConsultor ? (mat && A.identificarConsultor(String(mat))) || A.identificarConsultor(nome) : null;
  const nomes = [nome, c && c.nome].filter(Boolean);
  const xs = tudo.filter(m => (m.data || '') >= (ini || '0') && (m.data || '') <= (fim || '9') && ((mat && String(m.matricula) === String(mat)) || nomes.some(n => norm(m.nome) === norm(n) || mesmoNome(m.nome, n)))).sort((a, b) => (a.data || '').localeCompare(b.data || ''));
  const P = perfilBase(tudo);
  xs.forEach(m => { if (m._t === undefined) { m._t = P.tipoDe(m); m._fb = P.fbDe(m); m._fbN = P.fbN(m); } });
  const falhas = {}; xs.forEach(m => P.falha.forEach(k => { if ((m.crit || {})[k] >= .5) falhas[k] = (falhas[k] || 0) + 1; }));
  return { lista: xs, media: media_(xs.map(m => m.nota)), sup: media_(xs.filter(m => m._t === 'Supervisor').map(m => m.nota)), mon: media_(xs.filter(m => m._t === 'Monitor').map(m => m.nota)), nSup: xs.filter(m => m._t === 'Supervisor').length, nMon: xs.filter(m => m._t === 'Monitor').length, fb: xs.filter(m => m._fb).length, falhas: Object.entries(falhas).sort((a, b) => b[1] - a[1]), bd: c };
};
function excluirImportada(m) {
  lista = ler(KEY, []) || [];
  const lt = lista.find(x => x.id === m.loteId); if (!lt) return;
  lt.linhas.splice(m.idx, 1); lt.atualizadoEm = new Date().toISOString();
  if (!lt.linhas.length) lista = lista.filter(x => x !== lt);
  salvar();
}
function verImportada(m) {
  const w = wrapForm(); if (!w) return;
  w.innerHTML = `<article class="cartao mon-form"><header class="cab-card"><span class="icb">${G.ic('headset')}</span><div><h2>Monitoria de ${esc(m.nome)}</h2><p>${dataBR(m.data)} · importada de ${esc(m.arquivo || 'planilha')}${m.avaliador ? ' · avaliador(a) ' + esc(m.avaliador) : ''}</p></div><button type="button" class="btn btn-sec" id="monFechar">Fechar</button></header>
    <div class="an-chips"><span><small>Nota</small><b>${tagNota(m.nota)}</b></span><span><small>Supervisor</small><b>${esc(m.supervisor || '—')}</b></span><span><small>Canal</small><b>${esc(m.canal || '—')}</b></span><span><small>Atendimento</small><b>${esc(m.atendimento || '—')}</b></span></div>
    ${m.positivos ? `<p><b>Pontos positivos:</b> ${esc(m.positivos)}</p>` : ''}${m.melhorias ? `<p><b>Pontos de melhoria:</b> ${esc(m.melhorias)}</p>` : ''}
    ${Object.keys(m.campos || {}).length ? `<div class="tabela-wrap"><table class="tabela mon-campos"><tbody>${Object.entries(m.campos).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${typeof v === 'number' ? fmt(v, v % 1 ? 2 : 0) : esc(v)}</td></tr>`).join('')}</tbody></table></div>` : ''}
  </article>`;
  G.icones(w);
  document.getElementById('monFechar').onclick = () => { est.form = false; est.editando = null; w.innerHTML = ''; };
  w.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* bloco da ficha (Buscar) */
A.blocoMonitorias = p => {
  const xs = window.MON_PESSOA ? MON_PESSOA({ nome: p.nome, mat: p.matricula }) : [];
  if (!xs.length) return '';
  const med = a => { const v = a.filter(x => x !== null && x !== undefined && isFinite(x)); return v.length ? v.reduce((s, b) => s + b, 0) / v.length : null; };
  const cor = v => v === null ? '#8a96a8' : v >= META ? '#1b8a5a' : v >= 70 ? '#b26b00' : '#c0362f';
  const fp = v => v === null ? '—' : fmt(v, 1) + '%';
  // por mês (últimos 6 com monitoria)
  const pm = {}; xs.forEach(m => { const k = String(m.data).slice(0, 7); (pm[k] = pm[k] || []).push(m); });
  const meses = Object.keys(pm).sort().slice(-6);
  const serie = meses.map(k => ({ k, n: pm[k].length, v: med(pm[k].map(m => m.nota)) }));
  const ult = serie[serie.length - 1], ant = serie[serie.length - 2];
  const mUlt = pm[ult.k], fbOk = mUlt.filter(m => m.feedbacks.length).length;
  const dl = ult.v !== null && ant && ant.v !== null ? ult.v - ant.v : null;
  const lo = Math.max(0, Math.floor((Math.min(...serie.map(x => x.v ?? 100), META) - 10) / 10) * 10);
  const h = v => v === null ? 0 : Math.max(4, (v - lo) / (100 - lo) * 100);
  // pontos que mais se repetem (6 meses)
  const rep = {}; meses.forEach(k => pm[k].forEach(m => m.falhas.forEach(f => { const c = f.pec + '|' + f.item; (rep[c] = rep[c] || { ...f, n: 0 }).n++; })));
  const foco = Object.values(rep).sort((a, b) => b.n - a.n).slice(0, 4);
  const linha = m => `<li><span class="fm-d">${dataBR(m.data)}</span><b class="fm-n" style="--c:${cor(m.nota)}">${fp(m.nota)}</b><span class="fm-t">${m.tipo ? 'por ' + esc(m.tipo.toLowerCase()) : ''}</span><span class="fm-f">${m.falhas.length ? m.falhas.map(f => `<em>${esc(f.item)}</em>`).join('') : '<small>sem pontos sinalizados</small>'}</span><span class="fm-fb ${m.feedbacks.length ? 'ok' : ''}">${m.feedbacks.length ? 'feedback ✓' : 'sem feedback'}</span></li>`;
  return `<article class="cartao fm"><header class="cab-card"><span class="icb">${G.ic('headset')}</span><div><h2>Monitorias</h2><p>${xs.length} monitoria(s) · última em ${dataBR(xs[0].data)}</p></div></header>
    <div class="fm-kpis">
      <div><small>Nota · ${mesTxt(ult.k)}</small><b style="color:${cor(ult.v)}">${fp(ult.v)}</b><span class="${dl === null ? '' : dl >= 0 ? 'sobe' : 'desce'}">${dl === null ? `${ult.n} monitoria(s)` : `${dl >= 0 ? '▲' : '▼'} ${fmt(Math.abs(dl), 1)} p.p. vs ${mesTxt(ant.k)}`}</span></div>
      <div><small>Monitorias no mês</small><b>${ult.n}</b><span>meta de nota ${fmt(META, 0)}%</span></div>
      <div><small>Feedback realizado</small><b>${fbOk}<i> / ${mUlt.length}</i></b><span>${mUlt.length ? fmt(fbOk / mUlt.length * 100, 0) + '% das monitorias do mês' : ''}</span></div>
      <div><small>Média ${serie.length} meses</small><b style="color:${cor(med(meses.flatMap(k => pm[k].map(m => m.nota))))}">${fp(med(meses.flatMap(k => pm[k].map(m => m.nota))))}</b><span>${meses.reduce((a, k) => a + pm[k].length, 0)} monitoria(s)</span></div>
    </div>
    <div class="fm-corpo">
      <div class="fm-g"><h4>Nota média por mês</h4><div class="fm-barras" style="--meta:${h(META)}%"><span class="fm-meta" title="Meta ${fmt(META, 0)}%"><i>meta ${fmt(META, 0)}%</i></span>${serie.map(x => `<div title="${mesTxt(x.k)} · ${fp(x.v)} · ${x.n} monitoria(s)"><b>${x.v === null ? '—' : fmt(x.v, 1)}</b><i style="height:${h(x.v)}%;--c:${cor(x.v)}"></i><small>${mesTxt(x.k).slice(0, 3)}/${x.k.slice(2, 4)}</small><em>${x.n}</em></div>`).join('')}</div></div>
      <div class="fm-foco"><h4>Pontos que mais se repetem</h4>${foco.length ? foco.map(f => `<div><b>${f.n}×</b><span><i>${esc(f.pec)}</i>${esc(f.item)}</span></div>`).join('') : '<p class="dica">Nenhum ponto sinalizado nos últimos meses.</p>'}</div>
    </div>
    <h4 class="fm-h">Últimas monitorias</h4><ul class="fm-lista">${xs.slice(0, 6).map(linha).join('')}</ul></article>`;
};
A.mediaMonitoria = (p, desdeISO) => { const xs = todas().filter(m => (!desdeISO || m.data >= desdeISO) && ((p.matricula && String(m.matricula) === String(p.matricula)) || norm(m.nome) === norm(p.nome))).map(m => m.nota).filter(v => v !== null); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null; };

document.addEventListener('aba-aberta', e => { if (e.detail === 'monitorias') render(); });
window.addEventListener('dados-atualizados', () => { if (document.getElementById('aba-monitorias').classList.contains('ativo') && !est.form) render(); });
A.monConfig = { importar: () => abrirImportMon(), importarIA: importarArquivoIA, metas: () => { if (!est._M) render(); abrirMetasMon(est._M); } };
if (document.getElementById('aba-monitorias').classList.contains('ativo')) render();
})();
