/* =========================================================
   Painel de Controle · Resumo executivo
   Uma página com o essencial de todas as bases do site no mês:
   quadro (BD), desempenho por operação, monitorias e metas,
   feedbacks, ocorrências e pendências.
   ========================================================= */
(function () {
'use strict';
const A = window.APP;
const { norm, fmt, esc, hoje, cmpTxt, ler, toast } = A;
const raiz = document.getElementById('resRaiz');
if (!raiz) return;
const est = { mes: '' };
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mesTxt = m => m ? `${MESES[+m.slice(5, 7) - 1]}/${m.slice(0, 4)}` : '';
const mesCurto = m => m ? `${MESES[+m.slice(5, 7) - 1].slice(0, 3)}/${m.slice(2, 4)}` : '';
const pct = (a, b) => b ? a / b * 100 : null;
const fp = (v, d = 1) => v === null || v === undefined || !isFinite(v) ? '—' : fmt(v, d) + '%';
const tit = s => String(s || '').toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase()).replace(/\b(De|Da|Do|Dos|Das|E)\b/g, x => x.toLowerCase());
const corAt = a => a === null || a === undefined ? '#8a96a8' : a >= 100 ? '#1b8a5a' : a >= 85 ? '#2a78d6' : a >= 70 ? '#b26b00' : '#c0362f';
const corNota = n => n === null || n === undefined ? '#8a96a8' : n >= 95 ? '#1b8a5a' : n >= 85 ? '#2a78d6' : n >= 70 ? '#b26b00' : '#c0362f';
const delta = (v, a, suf = ' p.p.', inv = false) => {
  if (v === null || v === undefined || a === null || a === undefined || !isFinite(v) || !isFinite(a)) return '';
  const d = v - a; if (Math.abs(d) < 0.05) return '<span class="rx-d neutro">estável</span>';
  const bom = inv ? d < 0 : d > 0;
  return `<span class="rx-d ${bom ? 'sobe' : 'desce'}">${d > 0 ? '▲' : '▼'} ${fmt(Math.abs(d), 1)}${suf}</span>`;
};
const podeVer = aba => !window.NUVEM || !NUVEM.pode || NUVEM.pode(aba);

/* ---------- quadro do mês (BD importado do mês; sem ele, o mais recente antes) ---------- */
let cacheQ = { t: null, v: {} };
const lerQuadro = () => { const t = localStorage.getItem('inovacao_treinamento_quadro_v1') || ''; if (t !== cacheQ.t) { let v = {}; try { v = JSON.parse(t || '{}') || {}; } catch (e) { /* vazio */ } cacheQ = { t, v }; } return cacheQ.v; };
function quadroDoMes(mes) {
  const q = lerQuadro();
  const bds = Object.values(q.bds || {}).filter(b => b && b.periodo && Array.isArray(b.itens)).sort((a, b) => a.periodo.localeCompare(b.periodo) || String(a.em || '').localeCompare(String(b.em || '')));
  const ok = bds.filter(b => b.periodo <= mes), bd = ok.length ? ok[ok.length - 1] : null;
  const itens = bd && bd.periodo !== q.periodo ? bd.itens : (q.itens || []);
  const ativos = itens.filter(c => c.status !== 'Desligado' && !c.supForaQuadro);
  const desl = (bd && bd.periodo === mes ? bd.desl || [] : []).concat(itens.filter(c => c.status === 'Desligado' && String(c.desligamento || c.dataDesligamento || '').startsWith(mes)));
  const gest = (bd && bd.gestao && bd.gestao.length ? bd.gestao : q.gestao) || [];
  const sups = gest.filter(g => /supervis/i.test(g.cargo || '') && !/deslig/i.test(norm(g.status || '')));
  const mons = gest.filter(g => /monitor/i.test(g.cargo || '') && !/deslig/i.test(norm(g.status || '')));
  const ferias = gest.filter(g => /ferias/.test(norm(g.status || '')));
  const admitidos = ativos.filter(c => String(c.admissao || '').startsWith(mes));
  const porOp = {}; ativos.forEach(c => { const o = /admiss|capta/i.test(c.operacao || c.grupo || '') ? 'Admissão' : /servi|perman/i.test(c.operacao || c.grupo || '') ? 'Serviços' : 'Outras'; porOp[o] = (porOp[o] || 0) + 1; });
  const porIes = {}; ativos.forEach(c => { const i = /uva/i.test(c.ies || '') ? 'UVA' : /jorge|\buj\b/i.test(c.ies || '') ? 'Unijorge' : 'Outras'; porIes[i] = (porIes[i] || 0) + 1; });
  return { periodo: bd ? bd.periodo : q.periodo || '', exato: (bd ? bd.periodo : q.periodo) === mes, ativos, desl, sups, mons, ferias, admitidos, porOp, porIes, cob: A.coberturasBD ? A.coberturasBD(mes) || [] : [] };
}

function ocorrDoMes(mes) {
  const oc = (ler('inovacao_treinamento_ocorrencias_v1', []) || []).filter(o => String(o.data || '').startsWith(mes));
  const c = t => oc.filter(o => o.tipo === t);
  return { faltas: c('Falta').length, atest: c('Atestado').length, diasAtest: c('Atestado').reduce((a, o) => a + (o.dias || 0), 0), atrasos: c('Atraso').length, advert: c('Advertência').length, susp: c('Suspensão').length, fb: c('Feedback').length, total: oc.length };
}

/* ---------- blocos visuais ---------- */
const kpi = (rot, val, sub, cor, ic) => `<div class="kpi" style="--c:${cor}"><div class="kpi-top"><span>${rot}</span><span class="kpi-ic">${G.ic(ic)}</span></div><b>${val}</b><small>${sub}</small></div>`;
const barra = (rot, feitas, meta, cor) => {
  const a = meta ? feitas / meta * 100 : null;
  return `<div class="rx-barra"><div class="rx-barra-t"><span>${rot}</span><b>${fmt(feitas, 0)}<small> / ${meta ? fmt(meta, 0) : '—'}</small></b><em style="color:${corAt(a)}">${fp(a, 0)}</em></div><div class="rx-trilho"><i style="width:${Math.min(100, a || 0)}%;background:${cor}"></i></div></div>`;
};
const card = (ic, titulo, sub, corpo, extra = '') => `<article class="cartao rx-card"><header class="cab-card"><span class="icb">${G.ic(ic)}</span><div><h2>${titulo}</h2><p>${sub}</p></div>${extra}</header>${corpo}</article>`;
const qbar = qs => { const t = qs.reduce((a, b) => a + b, 0); return t ? `<div class="db-qbar rx-qbar">${qs.map((n, i) => n ? `<i class="q${i + 1}" style="flex:${n}" title="Q${i + 1}: ${n}">Q${i + 1} · ${n}</i>` : '').join('')}</div>` : '<p class="rx-vazio">Sem quartil no mês.</p>'; };

// os números pesados (painel de monitorias e indicadores) ficam guardados por mês até os dados mudarem
let cache = {};
window.addEventListener('dados-atualizados', () => { cache = {}; });
let agendado = 0;
function render() {
  if (!raiz.innerHTML.trim()) raiz.innerHTML = '<div class="vazio"><b>Montando o resumo…</b><p>Cruzando BD, desempenho, monitorias e feedbacks.</p></div>';
  else raiz.classList.add('rx-carregando');
  clearTimeout(agendado); agendado = setTimeout(() => { try { montar(); } finally { raiz.classList.remove('rx-carregando'); } }, 30);
}
function montar() {
  const meses = [...new Set([...(window.MON_MESES ? MON_MESES() : []), ...(window.DES_MESES ? DES_MESES() : [])])].filter(m => /^\d{4}-\d{2}$/.test(m)).sort().reverse();
  if (!meses.length) meses.push(hoje().slice(0, 7));
  if (!est.mes || !meses.includes(est.mes)) est.mes = meses[0];
  const mes = est.mes, mAnt = (() => { const d = new Date(mes + '-15'); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); })();
  const c = cache[mes] = cache[mes] || { mon: window.MON_RESUMO ? window.MON_RESUMO(mes) : null, des: window.DES_RESUMO ? window.DES_RESUMO(mes) : null };
  const mon = c.mon, k = mon && mon.kpi;
  const des = c.des, opsDes = des && des.mes === mes ? des.ops : [];
  c.Q = c.Q || quadroDoMes(mes); c.Qa = c.Qa || quadroDoMes(mAnt); if (!cache._pn) cache._pn = window.PAINEL_RESUMO ? window.PAINEL_RESUMO() : null;
  const Q = c.Q, Qa = c.Qa, OC = ocorrDoMes(mes);
  const PN = cache._pn, pend = PN ? PN.pend : [];
  const pAlta = pend.filter(p => p.nivel === 'alta'), nPend = pend.filter(p => p.nivel !== 'baixa').reduce((a, p) => a + p.itens.length, 0);

  const mesesAsc = meses.slice().reverse(), iMes = mesesAsc.indexOf(mes);
  const evo = (k && k.evo) || [], serieNota = evo.map(e => e.nota), serieFb = evo.map(e => e.fb === undefined ? null : e.fb);

  /* destaques: frases curtas, a mais importante primeiro */
  const dest = [];
  const add = (tom, ic, tit_, txt) => dest.push({ tom, ic, tit: tit_, txt });
  if (k) {
    const ag = pct(k.geral.feitas, k.geral.meta);
    add(ag === null ? 'neutro' : ag >= 100 ? 'bom' : ag >= 85 ? 'neutro' : 'ruim', 'headset', 'Monitorias', `${fmt(k.geral.feitas, 0)} de ${k.geral.meta ? fmt(k.geral.meta, 0) : '—'} (${fp(ag, 0)} da meta). Supervisores ${fp(pct(k.sup.feitas, k.sup.meta), 0)} · monitores ${fp(pct(k.mon.feitas, k.mon.meta), 0)}.`);
    const melhor = k.ops.filter(o => o.nota !== null).sort((a, b) => b.nota - a.nota)[0], pior = k.ops.filter(o => o.nota !== null).sort((a, b) => a.nota - b.nota)[0];
    add(k.nota >= (k.metaNota || 85) ? 'bom' : 'ruim', 'star', 'Qualidade', `Nota média ${fp(k.nota)}${k.notaAnt !== null && k.notaAnt !== undefined ? ` (${k.nota - k.notaAnt >= 0 ? '+' : ''}${fmt(k.nota - k.notaAnt, 1)} p.p.)` : ''}.${melhor && pior && melhor !== pior ? ` Melhor: ${esc(melhor.o)} (${fp(melhor.nota)}); atenção: ${esc(pior.o)} (${fp(pior.nota)}).` : ''}`);
    if (k.total) { const cf = pct(k.fb.com, k.total); add(cf >= 90 ? 'bom' : cf >= 70 ? 'neutro' : 'ruim', 'send', 'Feedback', `${fp(cf, 0)} das monitorias com devolutiva; ${k.fb.pend} pendente(s)${k.fb.n ? ` · ${fp(pct(k.fb.conc, k.fb.n), 0)} concordam` : ''}.`); }
    if (k.pecs.length) add('ruim', 'alert', 'Maior ofensor', `PEC ${esc(k.pecs[0].pec)}: ${k.pecs[0].oc} ocorrência(s) em ${k.pecs[0].mons} monitoria(s).`);
    if (k.ativos) add(pct(k.cobertos, k.ativos) >= 90 ? 'bom' : 'neutro', 'users', 'Cobertura', `${fmt(k.cobertos, 0)} de ${fmt(k.ativos, 0)} consultores monitorados; ${k.semMon} sem monitoria.`);
  }
  opsDes.forEach(o => { const t = o.quartis.reduce((a, b) => a + b, 0); if (t) add(o.quartis[3] / t > .3 ? 'ruim' : 'neutro', 'trophy', o.op, `${fp(pct(o.quartis[0], t), 0)} no Q1 e ${fp(pct(o.quartis[3], t), 0)} no Q4${o.taxaRev && o.taxaRev.v !== null ? ` · reversão ${fp(o.taxaRev.v * 100)}` : ''}.`); });
  if (Q.ativos.length) add('neutro', 'database', 'Quadro', `${fmt(Q.ativos.length, 0)} ativos; ${Q.admitidos.length} admissão(ões), ${Q.desl.length} desligamento(s)${Q.ferias.length ? `, ${Q.ferias.length} da gestão em férias` : ''}.`);
  // pendências não entram nos destaques (ficam só no painel de pendências)

  /* números do topo */
  const chip = (v, a, suf, inv) => { const d = delta(v, a, suf, inv); return d ? `<span class="rx2-chip">${d}</span>` : ''; };
  const ag = k ? pct(k.geral.feitas, k.geral.meta) : null, cobP = k && k.ativos ? pct(k.cobertos, k.ativos) : null, fbP = k && k.total ? pct(k.fb.com, k.total) : null;
  const hero = [
    { rot: 'Quadro ativo', val: fmt(Q.ativos.length, 0), sub: Q.periodo ? `BD de ${mesCurto(Q.periodo)}` : 'BD não importado', chip: Qa.ativos.length && Qa.periodo !== Q.periodo ? chip(Q.ativos.length, Qa.ativos.length, '', false).replace(/p\.p\./, '') : '' },
    { rot: 'Monitorias × meta', val: fp(ag, 0), sub: k ? `${fmt(k.geral.feitas, 0)} de ${k.geral.meta ? fmt(k.geral.meta, 0) : '—'}` : 'sem monitorias', barra: ag },
    { rot: 'Nota de qualidade', val: k ? fp(k.nota) : '—', sub: k ? `meta ${fp(k.metaNota || 85, 0)}` : '', chip: k ? chip(k.nota, k.notaAnt) : '', spark: serieNota },
    { rot: 'Feedback devolvido', val: fp(fbP, 0), sub: k ? `${k.fb.pend} sem feedback` : '', spark: serieFb },
    { rot: 'Cobertura', val: fp(cobP, 0), sub: k ? `${k.semMon} consultor(es) sem monitoria` : '', barra: cobP }
  ];
  const heroHtml = hero.map(h => `<div class="rx2-hk"><span>${h.rot}</span><b>${h.val}</b>${h.chip || ''}<small>${h.sub}</small>${h.barra !== undefined ? `<i class="rx2-hbar"><i style="width:${Math.min(100, h.barra || 0)}%"></i></i>` : ''}${h.spark ? DB.spark(h.spark, '#f5c542') : ''}</div>`).join('');

  /* desempenho por operação: quartis + indicadores em blocos */
  const tile = (rot, txt, antTxt, dl, at) => `<div class="rx2-tile"><span>${esc(rot)}</span><b>${esc(txt)}</b><small>${antTxt ? `ant. ${esc(antTxt)} ` : ''}${dl}</small>${at === null || at === undefined ? '' : `<em class="rx-at" style="--c:${corAt(at * 100)}">${fp(at * 100, 0)} da meta</em>`}</div>`;
  const desHtml = opsDes.length ? opsDes.map(o => {
    const t = o.quartis.reduce((a, b) => a + b, 0);
    const tiles = o.ind.map(i => { const neg = i.sentido === -1 || /abs|tma|pausa|cancel/i.test(i.rot); const num = typeof i.v === 'number' && typeof i.ant === 'number'; const dv = num ? (i.tipo === 'pct' ? (i.v - i.ant) * 100 : i.ant ? (i.v - i.ant) / Math.abs(i.ant) * 100 : null) : null; return tile(i.rot, i.txt, i.antTxt, dv === null ? '' : delta(dv, 0, i.tipo === 'pct' ? ' p.p.' : '%', neg), i.ating); });
    if (o.taxaRev && o.taxaRev.v !== null) tiles.push(tile('Taxa de reversão', fp(o.taxaRev.v * 100), o.taxaRev.ant !== null ? fp(o.taxaRev.ant * 100) : '', o.taxaRev.ant !== null ? delta(o.taxaRev.v * 100, o.taxaRev.ant * 100) : '', null));
    return `<div class="rx2-op"><div class="rx2-op-q"><h3>${esc(o.op)}</h3><p>${fmt(o.consultores, 0)} consultores · ${o.equipes} equipe(s)</p>
      ${t ? `<div class="rx2-qs">${o.quartis.map((n, i) => `<div class="q${i + 1}"><b>${n}</b><span>Q${i + 1}</span><i style="height:${Math.max(6, n / Math.max(...o.quartis) * 70)}px"></i><small>${fp(pct(n, t), 0)}</small></div>`).join('')}</div>` : '<p class="rx-vazio">Sem quartil no mês.</p>'}</div>
      <div class="rx2-tiles">${tiles.join('')}</div></div>`;
  }).join('') : `<p class="rx-vazio">Nenhum relatório de desempenho importado para ${mesTxt(mes)}.</p>`;

  /* qualidade */
  const anel = (tit_, f, m, cor) => `<div class="rx2-anel">${DB.anel({ titulo: '', pct: m ? f / m : 0, centro: m ? fp(f / m * 100, 0) : '—', sub: `${fmt(f, 0)} de ${m ? fmt(m, 0) : '—'}`, cor })}<b style="color:${cor}">${tit_}</b></div>`;
  const maxPec = k && k.pecs.length ? k.pecs[0].oc : 1;
  const qualHtml = k ? `<div class="rx2-aneis">${anel('Geral', k.geral.feitas, k.geral.meta, '#d4a20b')}${anel('Supervisores', k.sup.feitas, k.sup.meta, '#1d5fae')}${anel('Monitores', k.mon.feitas, k.mon.meta, '#8e44c9')}</div>
      <h3 class="rx-h3">Nota por operação</h3>
      <div class="rx2-barras">${k.ops.slice().sort((a, b) => (b.nota || 0) - (a.nota || 0)).map(o => `<div><span>${esc(o.o)}<small>${o.n} mon.</small></span><i><i style="width:${Math.max(2, Math.min(100, o.nota || 0))}%;background:${corNota(o.nota)}"></i></i><b style="color:${corNota(o.nota)}">${fp(o.nota)}</b></div>`).join('') || '<p class="rx-vazio">—</p>'}</div>
      ${evo.length > 1 ? `<h3 class="rx-h3">Evolução da nota</h3><div class="rx2-evo">${evo.map(e => { const lo = Math.max(0, Math.floor(Math.min(...evo.map(x => x.nota || 100)) / 5) * 5 - 10); return `<div><span class="rx2-ec"><b>${e.nota === null ? '—' : fmt(e.nota, 1)}</b><i style="height:${Math.max(6, ((e.nota || lo) - lo) / (100 - lo) * 100)}%;background:${corNota(e.nota)}"></i></span><small>${mesCurto(e.k)}</small></div>`; }).join('')}</div>` : ''}` : `<p class="rx-vazio">Nenhuma monitoria em ${mesTxt(mes)}.</p>`;
  const ofHtml = k ? `<h3 class="rx-h3">PECs com mais ocorrências</h3>
      <div class="rx2-barras">${k.pecs.map(p => `<div><span>${esc(p.pec)}<small>${p.mons} mon.</small></span><i><i style="width:${p.oc / maxPec * 100}%;background:#c0362f"></i></i><b>${p.oc}</b></div>`).join('') || '<p class="rx-vazio">Sem ocorrências.</p>'}</div>
      <h3 class="rx-h3">Feedback das monitorias</h3>
      <div class="rx2-mini"><div><b>${k.fb.com}<small>/${k.total}</small></b><span>com feedback</span></div><div><b>${k.fb.n ? fp(pct(k.fb.conc, k.fb.n), 0) : '—'}</b><span>concordam</span></div><div><b>${k.fb.prazo === null ? '—' : fmt(k.fb.prazo, 1)}</b><span>dias até a devolutiva</span></div></div>
      ${k.semBaseFb ? '<p class="q-fbaviso">Importe a Fonte de novo para trazer a guia Feedback.</p>' : ''}
      <h3 class="rx-h3">Menores notas do mês</h3><ul class="rx-lista">${k.ofensores.map(x => `<li class="rx-ficha" data-nome="${esc(x.nome)}"><span>${esc(x.nome)}</span><small>${x.q} mon.</small><b style="color:${corNota(x.v)}">${fp(x.v)}</b></li>`).join('') || '<li><small>—</small></li>'}</ul>
      ${k.abaixoMeta.length ? `<h3 class="rx-h3">Abaixo da meta de monitorias</h3><ul class="rx-lista">${k.abaixoMeta.slice(0, 6).map(l => `<li><span>${esc(l.nome)}</span><small>${l.tipo}</small><b style="color:${corAt(pct(l.feitas, l.meta))}">${l.feitas}/${l.meta}</b></li>`).join('')}</ul>` : ''}` : '';

  /* pessoas */
  const pt = (v, r, s = '') => `<div><b>${v}</b><span>${r}</span>${s ? `<small>${s}</small>` : ''}</div>`;
  const pesHtml = `<div class="rx2-mini rx2-mini4">${pt(fmt(Q.ativos.length, 0), 'ativos')}${pt(Q.admitidos.length, 'admissões')}${pt(Q.desl.length, 'desligamentos')}${pt(Q.ativos.length ? fp(pct(Q.desl.length, Q.ativos.length + Q.desl.length)) : '—', 'turnover')}</div>
    <div class="rx2-pes"><div><h3 class="rx-h3">Distribuição</h3><ul class="rx-lista">${Object.entries(Q.porOp).sort().map(([o, n]) => `<li><span>${esc(o)}</span><b>${n}</b></li>`).join('')}${Object.entries(Q.porIes).sort().map(([o, n]) => `<li><span>${esc(o)}</span><small>IES</small><b>${n}</b></li>`).join('')}<li><span>Supervisores</span><b>${Q.sups.length}</b></li><li><span>Monitores</span><b>${Q.mons.length}</b></li></ul></div>
    <div><h3 class="rx-h3">Ocorrências do mês</h3><ul class="rx-lista"><li><span>Faltas</span><b>${OC.faltas}</b></li><li><span>Atestados</span><small>${OC.diasAtest} dia(s)</small><b>${OC.atest}</b></li><li><span>Atrasos</span><b>${OC.atrasos}</b></li><li><span>Advertências</span><b>${OC.advert}</b></li><li><span>Suspensões</span><b>${OC.susp}</b></li></ul></div>
    <div>${Q.cob.length ? `<h3 class="rx-h3">Coberturas de equipe</h3><ul class="rx-lista rx-cob">${Q.cob.map(c_ => `<li><span>${esc(tit(c_.sup))}</span><small>${c_.substituido ? 'cobre ' + esc(tit(c_.substituido)) : esc(c_.sufixo || '')}${c_.motivo ? ' · ' + esc(c_.motivo) : ''}</small><b>${(c_.cons || []).length}</b></li>`).join('')}</ul>` : `<h3 class="rx-h3">Coberturas de equipe</h3><p class="rx-vazio">Nenhuma equipe coberta por outro supervisor neste mês.</p>`}</div></div>`;
  // pendências: cada uma abre com o detalhe (quem, de qual equipe, o quê) e o atalho para resolver
  const nomeSup = t => tit(String(t || 'Sem supervisor').replace(/\s+-\s+.*$/, ''));
  const contar = (xs, f) => { const o = {}; xs.forEach(x => [].concat(f(x)).filter(Boolean).forEach(k => { o[k] = (o[k] || 0) + 1; })); return Object.entries(o).sort((a, b) => b[1] - a[1]); };
  const barrinhas = (tit_, pares, cor) => { const mx = pares.length ? pares[0][1] : 1; return `<div class="rx2-pb"><h4>${tit_}</h4>${pares.slice(0, 8).map(([k, n]) => `<div><span>${esc(k)}</span><i><i style="width:${n / mx * 100}%;background:${cor}"></i></i><b>${n}</b></div>`).join('')}</div>`; };
// quadro dos consultores com Q4 em 2+ indicadores (usado também na guia Monitorias, sem virar notificação)
window.RX_DETALHE_Q4 = xs => {
  const contar = (ys, f) => { const o = {}; ys.forEach(x => [].concat(f(x)).filter(Boolean).forEach(k => { o[k] = (o[k] || 0) + 1; })); return Object.entries(o).sort((a, b) => b[1] - a[1]); };
  const nomeSup = t => tit(String(t || 'Sem supervisor').replace(/\s+-\s+.*$/, ''));
  const barrinhas = (tit_, pares, cor) => { const mx = pares.length ? pares[0][1] : 1; return `<div class="rx2-pb"><h4>${tit_}</h4>${pares.slice(0, 8).map(([k, n]) => `<div><span>${esc(k)}</span><i><i style="width:${n / mx * 100}%;background:${cor}"></i></i><b>${n}</b></div>`).join('')}</div>`; };
  const sups = contar(xs, x => nomeSup(x.sup)), inds = contar(xs, x => [...new Set(x.q4)]), grav = contar(xs, x => x.q4.length + ' indicadores');
  return `<div class="rx2-pgr">${barrinhas('Por supervisor', sups, '#1d5fae')}${barrinhas('Indicadores em Q4', inds, '#d32f2f')}</div>
    <div class="rx2-pchips">${grav.map(([k, n]) => `<span><b>${n}</b> com Q4 em ${esc(k)}</span>`).join('')}</div>
    <div class="tabela-wrap rx2-pt"><table class="tabela"><thead><tr><th>Consultor</th><th>Supervisor</th><th>Indicadores em Q4</th><th class="dir">Geral</th></tr></thead><tbody>
    ${xs.slice(0, 60).map(x => `<tr class="rx-ficha" data-nome="${esc(x.nome)}"><td><b>${esc(tit(x.nome))}</b></td><td>${esc(nomeSup(x.sup))}</td><td>${[...new Set(x.q4)].map(q => `<span class="rx2-q4">${esc(q)}</span>`).join('')}</td><td class="dir">${x.geral ? `<span class="meu-q" style="--c:${['#8a96a8', '#0f9d58', '#7cb342', '#f2a900', '#d32f2f'][+x.geral] || '#8a96a8'}">Q${x.geral}</span>` : '—'}</td></tr>`).join('')}</tbody></table></div>
    ${xs.length > 60 ? `<p class="dica">e mais ${xs.length - 60} consultor(es) na guia Desempenho.</p>` : ''}`;
};
  const corpoPend = p => {
    const xs = p.itens || [], q4 = xs.some(x => Array.isArray(x.q4));
    if (q4) {
      const sups = contar(xs, x => nomeSup(x.sup)), inds = contar(xs, x => [...new Set(x.q4)]), grav = contar(xs, x => x.q4.length + ' indicadores');
      return `<div class="rx2-pgr">${barrinhas('Por supervisor', sups, '#1d5fae')}${barrinhas('Indicadores em Q4', inds, '#d32f2f')}</div>
        <div class="rx2-pchips">${grav.map(([k, n]) => `<span><b>${n}</b> com Q4 em ${esc(k)}</span>`).join('')}</div>
        <div class="tabela-wrap rx2-pt"><table class="tabela"><thead><tr><th>Consultor</th><th>Supervisor</th><th>Indicadores em Q4</th><th class="dir">Geral</th></tr></thead><tbody>
        ${xs.slice(0, 40).map(x => `<tr class="rx-ficha" data-nome="${esc(x.nome)}"><td><b>${esc(tit(x.nome))}</b></td><td>${esc(nomeSup(x.sup))}</td><td>${[...new Set(x.q4)].map(q => `<span class="rx2-q4">${esc(q)}</span>`).join('')}</td><td class="dir">${x.geral ? `<span class="meu-q" style="--c:${['#8a96a8', '#0f9d58', '#7cb342', '#f2a900', '#d32f2f'][+x.geral] || '#8a96a8'}">Q${x.geral}</span>` : '—'}</td></tr>`).join('')}</tbody></table></div>
        ${xs.length > 40 ? `<p class="dica">e mais ${xs.length - 40} consultor(es) na guia Desempenho.</p>` : ''}`;
    }
    return `<ul class="rx-lista rx2-pl">${xs.slice(0, 25).map(x => `<li${x.nome && !/^BD\b/.test(x.nome) ? ` class="rx-ficha" data-nome="${esc(x.nome)}"` : ''}><span>${esc(tit(x.nome || ''))}</span><small>${esc(x.info || '')}</small></li>`).join('')}</ul>${xs.length > 25 ? `<p class="dica">e mais ${xs.length - 25}.</p>` : ''}`;
  };
  const descCurta = p => String(p.desc || '').split(/(?<=\.)\s+Por supervisor:/)[0];
  const ABA_TXT = { desempenho: 'Desempenho', buscar: 'Buscar consultor', 'at-base': 'Base de dados (BD)', 'analise-sup': 'Análise supervisão', 'analise-trein': 'Análise treinamento', painel: 'Minha área', admissao: 'Checklist de admissão', agenda: 'Planejamento', monitorias: 'Monitorias', cadastro: 'Cadastro de formação' };
  const pendImp = pend.filter(p => p.nivel === 'alta'); // no resumo só as pendências de prioridade alta
  const pendHtml = pendImp.length ? `<div class="rx2-pend">${pendImp.map((p, i) => `<details class="rx2-pi n-${p.nivel}"${i === 0 ? ' open' : ''}><summary><span class="rx-niv">${p.nivel === 'media' ? 'média' : p.nivel}</span><div><b>${esc(p.titulo)}</b><small>${esc(descCurta(p))}</small></div><em>${p.itens.length}</em></summary>
      <div class="rx2-pc">${corpoPend(p)}${podeVer(p.aba) ? `<button type="button" class="btn btn-sec btn-mini rx2-ir" data-aba="${esc(p.aba)}">${G.ic('arrow-right')}Resolver em ${esc(ABA_TXT[p.aba] || p.aba)}</button>` : ''}</div></details>`).join('')}</div>` : '<p class="rx-vazio">Nenhuma pendência. Tudo em dia.</p>';

  const painel = (ic, t, sub, corpo, cls = '') => `<section class="rx2-p ${cls}"><header><span class="icb">${G.ic(ic)}</span><div><h2>${t}</h2>${sub ? `<p>${sub}</p>` : ''}</div></header><div class="rx2-corpo">${corpo}</div></section>`;
  raiz.innerHTML = `
  <section class="rx2-hero">
    <div class="rx2-hero-top"><div><small>Resumo executivo · Inovação Casa</small><h1>${mesTxt(mes).replace(/^./, x => x.toUpperCase())}</h1><p>Quadro, desempenho, qualidade, feedbacks e pendências num só lugar</p></div>
      <div class="rx2-nav"><button type="button" class="rx2-seta" id="resAnt" title="Mês anterior"${iMes <= 0 ? ' disabled' : ''}>‹</button><select id="resMes" aria-label="Mês">${meses.map(m => `<option value="${m}"${m === mes ? ' selected' : ''}>${mesTxt(m)}</option>`).join('')}</select><button type="button" class="rx2-seta" id="resProx" title="Próximo mês"${iMes >= mesesAsc.length - 1 ? ' disabled' : ''}>›</button>
        <button type="button" class="rx2-bt" id="resCopiar">${G.ic('clipboard')}Copiar</button><button type="button" class="rx2-bt" id="resImprimir">${G.ic('print')}Imprimir</button></div></div>
    <div class="rx2-hks">${heroHtml}</div>
  </section>
  ${dest.length ? `<section class="rx2-dest">${dest.map(d => `<div class="rx2-d ${d.tom}"><span class="rx2-di">${G.ic(d.ic)}</span><div><b>${esc(d.tit)}</b><p>${d.txt}</p></div></div>`).join('')}</section>` : '<p class="rx-vazio">Importe o BD, o relatório de desempenho e a base de monitorias para ver o resumo.</p>'}
  ${painel('trophy', 'Desempenho por operação', `Indicadores de ${mesTxt(mes)} · comparação com o mês anterior e meta`, `<div class="rx2-ops">${desHtml}</div>`, 'rx2-full')}
  <div class="rx2-grid">
    ${painel('headset', 'Metas e nota de qualidade', 'Atingimento da meta de monitorias (aba META) e nota por operação', qualHtml)}
    ${painel('alert', 'Ofensores e feedback', 'PECs sinalizados, devolutivas e quem precisa de atenção', ofHtml ? `<div class="rx2-sec"><div>${ofHtml.trim().replace(/^<h3 class="rx-h3">/, '\u0000').replace(/<h3 class="rx-h3">/g, '</div><div><h3 class="rx-h3">').replace('\u0000', '<h3 class="rx-h3">')}</div></div>` : '<p class="rx-vazio">—</p>', 'rx2-espalha')}
  </div>
  ${pendImp.length ? painel('flag', 'Pendências importantes', 'Prioridade alta, situação de hoje · abra cada uma para ver quem, de qual equipe e o quê', pendHtml, 'rx2-full') : ''}
  ${painel('users', 'Pessoas', `BD da operação${Q.periodo ? ' de ' + mesTxt(Q.periodo) : ''}`, pesHtml, 'rx2-full')}`;
  G.icones(raiz);
  const el = id => document.getElementById(id);
  const ir = m => { if (m) { est.mes = m; render(); } };
  el('resMes').onchange = e => ir(e.target.value);
  el('resAnt').onclick = () => ir(mesesAsc[iMes - 1]);
  el('resProx').onclick = () => ir(mesesAsc[iMes + 1]);
  el('resImprimir').onclick = () => window.print();
  el('resCopiar').onclick = () => {
    const txt = `RESUMO EXECUTIVO · ${mesTxt(mes).toUpperCase()}\n\n` + dest.map(d => `• ${d.tit}: ` + d.txt.replace(/<[^>]+>/g, '')).join('\n');
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('Resumo copiado.')).catch(() => toast('Não foi possível copiar.', 'erro'));
  };
  raiz.querySelectorAll('.rx2-ir[data-aba]').forEach(x => x.onclick = () => { if (podeVer(x.dataset.aba)) A.abrirAba(x.dataset.aba); });
  raiz.querySelectorAll('.rx-ficha[data-nome]').forEach(x => x.onclick = () => A.abrirFicha && A.abrirFicha(x.dataset.nome));
}

document.addEventListener('aba-aberta', e => { if (e.detail === 'resumo') render(); });
window.addEventListener('dados-atualizados', () => { if (document.getElementById('aba-resumo').classList.contains('ativo')) render(); });
if (document.getElementById('aba-resumo').classList.contains('ativo')) render();
})();
