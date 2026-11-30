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

  /* destaques em texto (o que um gestor leria primeiro) */
  const dest = [];
  if (k) {
    const ag = pct(k.geral.feitas, k.geral.meta);
    dest.push([ag === null ? 'neutro' : ag >= 100 ? 'bom' : ag >= 85 ? 'neutro' : 'ruim', `<b>Monitorias:</b> ${fmt(k.geral.feitas, 0)} de ${k.geral.meta ? fmt(k.geral.meta, 0) : '—'} (${fp(ag, 0)} da meta) — supervisores ${fp(pct(k.sup.feitas, k.sup.meta), 0)}, monitores ${fp(pct(k.mon.feitas, k.mon.meta), 0)}.`]);
    dest.push([k.nota >= (k.metaNota || 85) ? 'bom' : 'ruim', `<b>Nota de qualidade:</b> ${fp(k.nota)}${k.notaAnt !== null && k.notaAnt !== undefined ? ` (${k.nota - k.notaAnt >= 0 ? '+' : ''}${fmt(k.nota - k.notaAnt, 1)} p.p. sobre o mês anterior)` : ''}${k.ops.length ? `; melhor operação: ${esc(k.ops.slice().sort((a, b) => (b.nota || 0) - (a.nota || 0))[0].o)}` : ''}.`]);
    if (k.total) { const cf = pct(k.fb.com, k.total); dest.push([cf >= 90 ? 'bom' : cf >= 70 ? 'neutro' : 'ruim', `<b>Feedback:</b> ${fp(cf, 0)} das monitorias com devolutiva (${k.fb.pend} pendente(s))${k.fb.n ? `; ${fp(pct(k.fb.conc, k.fb.n), 0)} dos colaboradores concordam` : ''}.`]); }
    if (k.ativos) dest.push([pct(k.cobertos, k.ativos) >= 90 ? 'bom' : 'neutro', `<b>Cobertura:</b> ${fmt(k.cobertos, 0)} de ${fmt(k.ativos, 0)} consultores ativos monitorados (${fp(pct(k.cobertos, k.ativos), 0)}); ${k.semMon} sem monitoria.`]);
    if (k.pecs.length) dest.push(['ruim', `<b>Maior ofensor:</b> PEC ${esc(k.pecs[0].pec)} com ${k.pecs[0].oc} ocorrência(s) em ${k.pecs[0].mons} monitoria(s).`]);
  }
  opsDes.forEach(o => { const q4 = o.quartis[3], t = o.quartis.reduce((a, b) => a + b, 0); if (t) dest.push([q4 / t > .3 ? 'ruim' : 'neutro', `<b>${esc(o.op)}:</b> ${fmt(o.consultores, 0)} consultores no relatório; ${fp(pct(o.quartis[0], t), 0)} no Q1 e ${fp(pct(q4, t), 0)} no Q4.`]); });
  if (Q.ativos.length) dest.push(['neutro', `<b>Quadro:</b> ${fmt(Q.ativos.length, 0)} ativos${Qa.ativos.length && Qa.periodo !== Q.periodo ? ` (${Q.ativos.length - Qa.ativos.length >= 0 ? '+' : ''}${Q.ativos.length - Qa.ativos.length} no mês)` : ''}; ${Q.admitidos.length} admissão(ões) e ${Q.desl.length} desligamento(s)${Q.ferias.length ? `; ${Q.ferias.length} da gestão em férias` : ''}.`]);
  if (nPend) dest.push([pAlta.length ? 'ruim' : 'neutro', `<b>Pendências:</b> ${nPend} item(ns) a resolver${pAlta.length ? `, ${pAlta.reduce((a, p) => a + p.itens.length, 0)} de prioridade alta` : ''}.`]);

  const kpis = [
    kpi('Quadro ativo', fmt(Q.ativos.length, 0), Q.periodo ? `BD ${mesCurto(Q.periodo)}${Q.exato ? '' : ' (último disponível)'}` : 'BD não importado', '#0f3a6b', 'users'),
    kpi('Monitorias', k ? fmt(k.geral.feitas, 0) : '—', k && k.geral.meta ? `${fp(pct(k.geral.feitas, k.geral.meta), 0)} da meta de ${fmt(k.geral.meta, 0)}` : 'sem meta no mês', '#f5c542', 'headset'),
    kpi('Nota de qualidade', k ? fp(k.nota) : '—', k ? `${delta(k.nota, k.notaAnt) || 'média do mês'}` : 'sem monitorias', k ? corNota(k.nota) : '#8a96a8', 'star'),
    kpi('Feedback devolvido', k && k.total ? fp(pct(k.fb.com, k.total), 0) : '—', k ? `${k.fb.pend} sem feedback${k.semBaseFb ? ' · reimporte a Fonte (guia Feedback)' : ''}` : '—', '#6250d6', 'send'),
    kpi('Pendências', fmt(nPend, 0), pAlta.length ? `${pAlta.length} grupo(s) de prioridade alta` : 'nenhuma de prioridade alta', nPend ? '#c0362f' : '#1b8a5a', 'alert')
  ].join('');

  /* desempenho por operação */
  const desHtml = opsDes.length ? `<div class="rx-ops">${opsDes.map(o => `<div class="rx-op"><div class="rx-op-cab"><b>${esc(o.op)}</b><small>${fmt(o.consultores, 0)} consultores · ${o.equipes} equipe(s)</small></div>
      ${qbar(o.quartis)}
      <table class="tabela rx-tab"><thead><tr><th>Indicador</th><th class="dir">${mesCurto(mes)}</th><th class="dir">Mês ant.</th><th class="dir">Meta</th></tr></thead><tbody>
      ${o.ind.map(i => { const neg = i.sentido === -1 || /abs|tma|pausa/i.test(i.rot); const num = typeof i.v === 'number' && typeof i.ant === 'number'; const dv = num ? (['pct'].includes(i.tipo) ? (i.v - i.ant) * 100 : i.ant ? (i.v - i.ant) / Math.abs(i.ant) * 100 : null) : null;
        return `<tr><td>${esc(i.rot)}</td><td class="dir"><b>${esc(i.txt)}</b></td><td class="dir"><small>${esc(i.antTxt || '—')}</small> ${dv === null ? '' : delta(dv, 0, i.tipo === 'pct' ? ' p.p.' : '%', neg)}</td><td class="dir">${i.ating === null ? '<small>—</small>' : `<span class="rx-at" style="--c:${corAt(i.ating * 100)}">${fp(i.ating * 100, 0)}</span>`}</td></tr>`; }).join('')}
      </tbody></table></div>`).join('')}</div>` : `<p class="rx-vazio">Nenhum relatório de desempenho importado para ${mesTxt(mes)}.</p>`;

  /* qualidade */
  const qualHtml = k ? `<div class="rx-qual">
      <div class="rx-col">${barra('Geral', k.geral.feitas, k.geral.meta, '#f5c542')}${barra('Supervisores', k.sup.feitas, k.sup.meta, '#1d5fae')}${barra('Monitores', k.mon.feitas, k.mon.meta, '#b06ad9')}
        <h3 class="rx-h3">Nota por operação</h3><ul class="rx-lista">${k.ops.sort((a, b) => cmpTxt(a.o, b.o)).map(o => `<li><span>${esc(o.o)}</span><small>${o.n} mon.</small><b style="color:${corNota(o.nota)}">${fp(o.nota)}</b></li>`).join('') || '<li><small>—</small></li>'}</ul></div>
      <div class="rx-col"><h3 class="rx-h3">PECs com mais ocorrências</h3><ul class="rx-lista">${k.pecs.map(p => `<li><span>${esc(p.pec)}</span><small>${p.mons} monitoria(s)</small><b>${p.oc}</b></li>`).join('') || '<li><small>Sem ocorrências</small></li>'}</ul>
        <h3 class="rx-h3">Abaixo da meta de monitorias</h3><ul class="rx-lista">${k.abaixoMeta.slice(0, 8).map(l => `<li><span>${esc(l.nome)}</span><small>${l.tipo}</small><b style="color:${corAt(pct(l.feitas, l.meta))}">${l.feitas}/${l.meta}</b></li>`).join('') || '<li><small>Todos dentro da meta</small></li>'}</ul></div>
      <div class="rx-col"><h3 class="rx-h3">Feedback</h3><ul class="rx-lista">
        <li><span>Monitorias com feedback</span><b>${k.fb.com} <small>de ${k.total}</small></b></li>
        <li><span>Colaborador concorda</span><b>${k.fb.n ? fp(pct(k.fb.conc, k.fb.n), 0) : '—'}</b></li>
        <li><span>Não concorda</span><b>${k.fb.n - k.fb.conc}</b></li>
        <li><span>Prazo médio</span><b>${k.fb.prazo === null ? '—' : fmt(k.fb.prazo, 1) + ' dia(s)'}</b></li></ul>
        <h3 class="rx-h3">Menores notas do mês</h3><ul class="rx-lista">${k.ofensores.map(x => `<li class="rx-ficha" data-nome="${esc(x.nome)}"><span>${esc(x.nome)}</span><small>${x.q} mon.</small><b style="color:${corNota(x.v)}">${fp(x.v)}</b></li>`).join('') || '<li><small>—</small></li>'}</ul></div>
    </div>
    ${k.evo && k.evo.length > 1 ? `<div class="rx-evo"><h3 class="rx-h3">Evolução da nota (últimos meses)</h3><div class="rx-evo-l">${k.evo.map(e => `<div><small>${mesCurto(e.k)}</small><b style="color:${corNota(e.nota)}">${fp(e.nota)}</b><em>${e.n} mon.</em></div>`).join('')}</div></div>` : ''}` : `<p class="rx-vazio">Nenhuma monitoria em ${mesTxt(mes)}.</p>`;

  /* pessoas */
  const pesHtml = `<div class="rx-qual">
      <div class="rx-col"><h3 class="rx-h3">Quadro ativo</h3><ul class="rx-lista">${Object.entries(Q.porOp).sort().map(([o, n]) => `<li><span>${esc(o)}</span><b>${n}</b></li>`).join('')}${Object.entries(Q.porIes).sort().map(([o, n]) => `<li><span>${esc(o)}</span><small>IES</small><b>${n}</b></li>`).join('')}
        <li><span>Supervisores</span><b>${Q.sups.length}</b></li><li><span>Monitores</span><b>${Q.mons.length}</b></li></ul></div>
      <div class="rx-col"><h3 class="rx-h3">Movimentação do mês</h3><ul class="rx-lista"><li><span>Admissões</span><b>${Q.admitidos.length}</b></li><li><span>Desligamentos</span><b>${Q.desl.length}</b></li><li><span>Turnover</span><b>${Q.ativos.length ? fp(pct(Q.desl.length, Q.ativos.length + Q.desl.length)) : '—'}</b></li></ul>
        <h3 class="rx-h3">Coberturas de equipe</h3><ul class="rx-lista">${Q.cob.length ? Q.cob.map(c => `<li><span>${esc(tit(c.sup))}</span><small>${c.substituido ? 'cobre ' + esc(tit(c.substituido)) : esc(c.sufixo || '')}${c.motivo ? ' · ' + esc(c.motivo) : ''}</small><b>${(c.cons || []).length}</b></li>`).join('') : '<li><small>Nenhuma cobertura no BD</small></li>'}</ul></div>
      <div class="rx-col"><h3 class="rx-h3">Ocorrências registradas</h3><ul class="rx-lista"><li><span>Faltas</span><b>${OC.faltas}</b></li><li><span>Atestados</span><small>${OC.diasAtest} dia(s)</small><b>${OC.atest}</b></li><li><span>Atrasos</span><b>${OC.atrasos}</b></li><li><span>Advertências</span><b>${OC.advert}</b></li><li><span>Suspensões</span><b>${OC.susp}</b></li><li><span>Feedbacks (ficha)</span><b>${OC.fb}</b></li></ul></div>
    </div>`;

  const pendHtml = pend.length ? `<ul class="rx-pend">${pend.map(p => `<li class="n-${p.nivel}" data-aba="${esc(p.aba)}"><span class="rx-niv">${p.nivel}</span><div><b>${esc(p.titulo)}</b><small>${esc(p.desc || '')}</small></div><em>${p.itens.length}</em></li>`).join('')}</ul>` : '<p class="rx-vazio">Nenhuma pendência. Tudo em dia.</p>';

  raiz.innerHTML = `
  <div class="cab-pagina"><div><h1>Resumo executivo</h1><p class="sub">Visão consolidada de ${mesTxt(mes)} · quadro, desempenho, qualidade, feedbacks e pendências</p></div>
    <div class="cab-acoes"><label class="mini">Mês <select id="resMes">${meses.map(m => `<option value="${m}"${m === mes ? ' selected' : ''}>${mesTxt(m)}</option>`).join('')}</select></label>
    <button type="button" class="btn btn-sec" id="resCopiar">${G.ic('clipboard')}Copiar resumo</button><button type="button" class="btn btn-sec" id="resImprimir">${G.ic('print')}Imprimir</button></div></div>
  <div class="kpis rx-kpis">${kpis}</div>
  ${card('sparkles', 'Destaques do mês', 'Leitura automática dos números de todas as bases', dest.length ? `<ul class="rx-dest">${dest.map(([c, t]) => `<li class="${c}">${t}</li>`).join('')}</ul>` : '<p class="rx-vazio">Importe o BD, o relatório de desempenho e a base de monitorias para ver o resumo.</p>')}
  ${card('trophy', 'Desempenho por operação', `Relatório de indicadores de ${mesTxt(mes)} · variação sobre o mês anterior e atingimento da meta`, desHtml)}
  ${card('headset', 'Qualidade e monitorias', 'Metas da aba META, notas, PECs ofensores e feedbacks cruzados pelo ID da monitoria', qualHtml)}
  ${card('users', 'Pessoas', `BD da operação${Q.periodo ? ' de ' + mesTxt(Q.periodo) : ''} · ocorrências lançadas no mês`, pesHtml)}
  ${card('alert', 'Pendências em aberto', 'Situação atual (não depende do mês escolhido) · clique para resolver', pendHtml)}`;
  G.icones(raiz);
  const el = id => document.getElementById(id);
  el('resMes').onchange = e => { est.mes = e.target.value; render(); };
  el('resImprimir').onclick = () => window.print();
  el('resCopiar').onclick = () => {
    const txt = `RESUMO EXECUTIVO · ${mesTxt(mes).toUpperCase()}\n\n` + dest.map(([, t]) => '• ' + t.replace(/<[^>]+>/g, '')).join('\n');
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('Resumo copiado.')).catch(() => toast('Não foi possível copiar.', 'erro'));
  };
  raiz.querySelectorAll('.rx-pend li[data-aba]').forEach(x => x.onclick = () => { if (podeVer(x.dataset.aba)) A.abrirAba(x.dataset.aba); });
  raiz.querySelectorAll('.rx-ficha[data-nome]').forEach(x => x.onclick = () => A.abrirFicha && A.abrirFicha(x.dataset.nome));
}

document.addEventListener('aba-aberta', e => { if (e.detail === 'resumo') render(); });
window.addEventListener('dados-atualizados', () => { if (document.getElementById('aba-resumo').classList.contains('ativo')) render(); });
if (document.getElementById('aba-resumo').classList.contains('ativo')) render();
})();
