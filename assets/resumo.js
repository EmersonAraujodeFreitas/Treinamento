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
function quadroDoMes(mes, leve) {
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
  return { periodo: bd ? bd.periodo : q.periodo || '', exato: (bd ? bd.periodo : q.periodo) === mes, ativos, desl, sups, mons, ferias, admitidos, porOp, porIes, cob: !leve && A.coberturasBD ? A.coberturasBD(mes) || [] : [] };
}

function ocorrDoMes(mes) {
  const oc = (ler('inovacao_treinamento_ocorrencias_v1', []) || []).filter(o => String(o.data || '').startsWith(mes));
  const c = t => oc.filter(o => o.tipo === t);
  return { faltas: c('Falta').length, atest: c('Atestado').length, diasAtest: c('Atestado').reduce((a, o) => a + (o.dias || 0), 0), atrasos: c('Atraso').length, advert: c('Advertência').length, susp: c('Suspensão').length, fb: c('Feedback').length, total: oc.length };
}

/* ---------- gráficos (SVG próprios do resumo: grade, meta tracejada, rótulos legíveis) ---------- */
let gid = 0;
const curtoNum = v => v === null || v === undefined || !isFinite(v) ? '—' : Math.abs(v) >= 1e4 ? fmt(v / 1000, 0) + 'k' : Math.abs(v) >= 1e3 ? fmt(v / 1000, 1) + 'k' : fmt(v, Math.abs(v) < 10 && v % 1 ? 1 : 0);
function chLinhas(o) {
  const L = o.labels || [], S = (o.series || []).filter(se => se.vals.some(v => v !== null && v !== undefined && isFinite(v)));
  if (L.length < 2 || !S.length) return `<div class="rx3-vazio">${o.vazio || 'Sem histórico suficiente'}</div>`;
  const W = o.w || 600, H = o.alt || 200, pl = 38, pr = 18, pt = 22, pb = 26, f = o.fmt || curtoNum;
  const vs = S.flatMap(se => se.vals).concat(o.meta ? [o.meta.v] : []).filter(v => v !== null && v !== undefined && isFinite(v));
  let lo = o.min !== undefined ? o.min : Math.min(...vs), hi = o.max !== undefined ? o.max : Math.max(...vs);
  if (hi === lo) { hi += 1; lo -= 1; } const pad = (hi - lo) * .15; if (o.min === undefined) lo = Math.max(o.piso ?? -Infinity, lo - pad); if (o.max === undefined) hi += pad;
  const x = i => pl + 16 + (W - pl - pr - 32) * (L.length === 1 ? .5 : i / (L.length - 1)), y = v => pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo));
  const id = 'rxg' + (++gid);
  let g = `<svg class="rx3-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.titulo || 'gráfico')}"><defs>${S.map((se, k) => `<linearGradient id="${id}${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${se.cor}" stop-opacity=".28"/><stop offset="1" stop-color="${se.cor}" stop-opacity="0"/></linearGradient>`).join('')}</defs>`;
  for (let i = 0; i <= 3; i++) { const v = lo + (hi - lo) * i / 3, yy = y(v); g += `<line class="rx3-grade" x1="${pl}" x2="${W - pr}" y1="${yy}" y2="${yy}"/><text class="rx3-ey" x="${pl - 6}" y="${yy + 3.5}" text-anchor="end">${esc(f(v))}</text>`; }
  if (o.meta && isFinite(o.meta.v)) { const yy = y(o.meta.v); g += `<line class="rx3-meta" x1="${pl}" x2="${W - pr}" y1="${yy}" y2="${yy}"/><text class="rx3-meta-t" x="${pl + 4}" y="${yy + 13}" text-anchor="start">${esc(o.meta.rot || 'meta')} ${esc(f(o.meta.v))}</text>`; }
  const acima = (k, i) => { const v = S[k].vals[i]; return S.every((o2, k2) => k2 === k || !isFinite(o2.vals[i]) || o2.vals[i] === null || o2.vals[i] < v || (o2.vals[i] === v && k2 > k)); };
  S.forEach((se, k) => {
    const pts = se.vals.map((v, i) => v === null || v === undefined || !isFinite(v) ? null : [x(i), y(v), v, i]).filter(Boolean); if (!pts.length) return;
    const d = 'M' + pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' L');
    if (se.area !== false && k === 0 && pts.length > 1) g += `<path d="${d} L${pts[pts.length - 1][0]},${H - pb} L${pts[0][0]},${H - pb} Z" fill="url(#${id}${k})"/>`;
    g += `<path class="rx3-linha${se.tracejada ? ' trac' : ''}" d="${d}" stroke="${se.cor}"/>`;
    pts.forEach(p => { const up = acima(k, p[3]) || p[1] + 17 > H - pb - 4; g += `<g><title>${esc(L[p[3]])} · ${esc(se.nome)}: ${esc((o.fmtTip || f)(p[2]))}</title><circle class="rx3-pt" cx="${p[0]}" cy="${p[1]}" r="${se.tracejada ? 2.5 : 4}" fill="${se.cor}"/>${se.semRotulo ? '' : `<text class="rx3-v" x="${p[0]}" y="${p[1] + (up ? -9 : 17)}" text-anchor="middle" fill="${se.cor}">${esc(f(p[2]))}</text>`}</g>`; });
  });
  L.forEach((l, i) => { g += `<text class="rx3-ex" x="${x(i)}" y="${H - 7}" text-anchor="middle">${esc(l)}</text>`; });
  return g + '</svg>' + (S.length > 1 || o.meta ? `<div class="rx3-leg">${S.map(se => `<span><i style="background:${se.cor}${se.tracejada ? ';opacity:.6' : ''}"></i>${esc(se.nome)}</span>`).join('')}</div>` : '');
}
function chBarras(o) {
  const L = o.labels || [], S = o.series || [];
  if (!L.length || !S.some(se => se.vals.some(v => v))) return `<div class="rx3-vazio">${o.vazio || 'Sem dados no período'}</div>`;
  const W = o.w || 600, H = o.alt || 210, pl = 34, pr = o.linha ? 40 : 14, pt = 22, pb = 26, f = o.fmt || curtoNum;
  const bruto = Math.max(...S.flatMap(se => se.vals).filter(v => isFinite(v)), 1) * (o.linha ? 1.6 : 1.15), passo = (() => { const r = bruto / 3, e = Math.pow(10, Math.floor(Math.log10(r))), f_ = r / e; return Math.max(1, (f_ <= 1 ? 1 : f_ <= 2 ? 2 : f_ <= 5 ? 5 : 10) * e); })(), mx = passo * 3; // escala com números redondos
  const gw = (W - pl - pr) / L.length, bw = Math.min(34, gw * .7 / S.length), y = v => pt + (H - pt - pb) * (1 - v / mx);
  let g = `<svg class="rx3-svg" viewBox="0 0 ${W} ${H}">`;
  for (let i = 0; i <= 3; i++) { const v = mx * i / 3, yy = y(v); g += `<line class="rx3-grade" x1="${pl}" x2="${W - pr}" y1="${yy}" y2="${yy}"/><text class="rx3-ey" x="${pl - 6}" y="${yy + 3.5}" text-anchor="end">${esc(curtoNum(v))}</text>`; }
  L.forEach((l, i) => {
    const cx = pl + gw * i + gw / 2, x0 = cx - bw * S.length / 2;
    S.forEach((se, k) => { const v = se.vals[i]; if (!isFinite(v) || v === null) return; const yy = y(v), h = Math.max(1, H - pb - yy); g += `<g><title>${esc(l)} · ${esc(se.nome)}: ${esc(f(v))}</title><rect class="rx3-bar" x="${x0 + bw * k + 1}" y="${yy}" width="${bw - 2}" height="${h}" rx="3" fill="${se.cor}"/>${v ? `<text class="rx3-v" x="${x0 + bw * k + bw / 2}" y="${yy - 5}" text-anchor="middle">${esc(f(v))}</text>` : ''}</g>`; });
    g += `<text class="rx3-ex" x="${cx}" y="${H - 7}" text-anchor="middle">${esc(l)}</text>`;
  });
  if (o.linha) {
    const lv = o.linha.vals.filter(v => v !== null && isFinite(v)), lmn = Math.min(...lv), lmx2 = Math.max(...lv), yl = v => pt + 10 + (H - pt - pb) * .22 * (lmx2 > lmn ? 1 - (v - lmn) / (lmx2 - lmn) : .5);
    const pts = o.linha.vals.map((v, i) => v === null || !isFinite(v) ? null : [pl + gw * i + gw / 2, yl(v), v]).filter(Boolean);
    if (pts.length) { g += `<path class="rx3-linha" d="M${pts.map(p => p[0] + ',' + p[1]).join(' L')}" stroke="${o.linha.cor}"/>` + pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="${o.linha.cor}"/><text class="rx3-v" x="${p[0]}" y="${p[1] - 8}" text-anchor="middle" fill="${o.linha.cor}">${esc(o.linha.fmt(p[2]))}</text>`).join(''); }
  }
  return g + `</svg><div class="rx3-leg">${S.map(se => `<span><i style="background:${se.cor}"></i>${esc(se.nome)}</span>`).join('')}${o.linha ? `<span><i class="lin" style="background:${o.linha.cor}"></i>${esc(o.linha.nome)}</span>` : ''}</div>`;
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
  // visão consolidada nova (Planejamento de Admissão e Serviços + Qualidade + Pessoas)
  if (A.renderGerencial) {
    A.renderGerencial(raiz, { pessoas: m => { const Q = quadroDoMes(m, true); if (!Q || (!Q.ativos.length && !Q.periodo)) return null; const O = ocorrDoMes(m);
      return { periodo: Q.periodo, ativos: Q.ativos.length, porOp: Q.porOp, admitidos: Q.admitidos.length, desl: Q.desl.length, sups: Q.sups.length, faltas: O.faltas, atest: O.atest }; } });
    return;
  }
  const meses = [...new Set([...(window.MON_MESES ? MON_MESES() : []), ...(window.DES_MESES ? DES_MESES() : [])])].filter(m => /^\d{4}-\d{2}$/.test(m)).sort().reverse();
  if (!meses.length) meses.push(hoje().slice(0, 7));
  if (!est.mes || !meses.includes(est.mes)) est.mes = meses[0];
  const mes = est.mes, mAnt = (() => { const d = new Date(mes + '-15'); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); })();
  const c = cache[mes] = cache[mes] || { mon: window.MON_RESUMO ? window.MON_RESUMO(mes) : null, des: window.DES_RESUMO ? window.DES_RESUMO(mes) : null };
  const mon = c.mon, k = mon && mon.kpi;
  const des = c.des, opsDes = des && des.mes === mes ? des.ops : [];
  c.Q = c.Q || quadroDoMes(mes); c.Qa = c.Qa || quadroDoMes(mAnt); if (!cache._pn) cache._pn = window.PAINEL_RESUMO ? window.PAINEL_RESUMO() : null;
  const Q = c.Q, Qa = c.Qa, OC = ocorrDoMes(mes);
  c.ser = c.ser || { mon: window.MON_SERIE ? MON_SERIE(mes) : null, des: window.DES_SERIE ? DES_SERIE(mes) : null };
  const MS = c.ser.mon, DSr = c.ser.des;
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

  /* ===== visão macro ===== */
  const mesesT = [...new Set([...((MS && MS.meses) || []), ...((DSr && DSr.meses) || [])])].filter(m => m <= mes).sort().slice(-6);
  const labT = mesesT.map(mesCurto), daSerie = (arr, m, campo) => { const x = (arr || []).find(y => y.mes === m); return x ? x[campo] : null; };
  c.quadros = c.quadros || {}; mesesT.forEach(m => { if (!(m in c.quadros)) { const q = quadroDoMes(m, true); c.quadros[m] = q.periodo === m ? q : null; } });
  const qPct = (m, i) => { let t = 0, n = 0; Object.values((DSr && DSr.ops) || {}).forEach(o => { const x = o.meses.find(y => y.mes === m); if (x) { t += x.q.reduce((a, b) => a + b, 0); n += x.q[i]; } }); return t ? n / t * 100 : null; };
  const fpc = v => v === null || v === undefined || !isFinite(v) ? '—' : fmt(v, 0) + '%', fp1 = v => v === null || v === undefined || !isFinite(v) ? '—' : fmt(v, 1) + '%';
  const metaMon = m => m === mes && k && k.geral.meta ? k.geral.meta : daSerie(MS && MS.serie, m, 'meta');
  const tend = [
    { t: 'Quadro ativo', vals: mesesT.map(m => c.quadros[m] ? c.quadros[m].ativos.length : null), cor: '#2a78d6', f: v => fmt(v, 0), dsuf: '' },
    { t: 'Monitorias realizadas', vals: mesesT.map(m => daSerie(MS && MS.serie, m, 'n')), cor: '#d4a20b', f: v => fmt(v, 0), dsuf: '', extra: mesesT.map(metaMon).filter(v => v).length >= 2 ? { nome: 'Meta', cor: '#8a96a8', vals: mesesT.map(metaMon), tracejada: true, semRotulo: true, area: false } : null },
    { t: 'Nota de qualidade', vals: mesesT.map(m => daSerie(MS && MS.serie, m, 'nota')), cor: '#1b8a5a', f: fp1, meta: { v: (k && k.metaNota) || 85, rot: 'meta' }, dsuf: ' p.p.' },
    { t: '% com feedback', vals: mesesT.map(m => daSerie(MS && MS.serie, m, 'fb')), cor: '#8e44c9', f: fpc, dsuf: ' p.p.' },
    { t: '% no Q1 (melhores)', vals: mesesT.map(m => qPct(m, 0)), cor: '#0f9d58', f: fpc, dsuf: ' p.p.' },
    { t: '% no Q4 (atenção)', vals: mesesT.map(m => qPct(m, 3)), cor: '#d32f2f', f: fpc, dsuf: ' p.p.', inv: true }
  ];
  const tendHtml = mesesT.length > 1 ? `<div class="rx3-tend">${tend.map(t_ => { const v = t_.vals[t_.vals.length - 1], a = t_.vals[t_.vals.length - 2];
    return `<div class="rx3-tc"><div class="rx3-tc-cab"><span>${t_.t}</span><b style="color:${t_.cor}">${v === null || v === undefined ? '—' : esc(t_.f(v))}</b>${delta(v, a, t_.dsuf, t_.inv)}</div>${chLinhas({ labels: labT, series: [{ nome: t_.t, cor: t_.cor, vals: t_.vals }].concat(t_.extra ? [t_.extra] : []), meta: t_.meta, fmt: t_.f, alt: 150, w: 340, titulo: t_.t, vazio: 'Sem dados nos meses' })}</div>`; }).join('')}</div>` : '<p class="rx-vazio">É preciso ter ao menos dois meses importados para ver a tendência.</p>';

  // funil e conversão por operação
  const funHtml = DSr && Object.keys(DSr.ops).length ? Object.entries(DSr.ops).map(([op, o]) => {
    const x = o.meses.find(y => y.mes === mes) || o.meses[o.meses.length - 1] || {}, lab = o.meses.map(y => mesCurto(y.mes));
    const partes = [];
    if (o.tem.cham && o.tem.aceite) {
      const xa = o.meses[o.meses.indexOf(x) - 1] || null, cv = y => y && y.cham ? (o.tem.matr ? y.matr : y.aceite) / y.cham * 100 : null;
      partes.push(`<div><h3 class="rx-h3">Funil de ${esc(mesCurto(x.mes || mes))}</h3>${DB.funil([{ rotulo: 'Chamadas', valor: x.cham || 0, cor: '#2a78d6' }, { rotulo: o.rotAceite, valor: x.aceite || 0, cor: '#8e44c9' }].concat(o.tem.matr ? [{ rotulo: o.rotMatr, valor: x.matr || 0, cor: '#1b8a5a' }] : []))}
        <div class="rx3-fichas"><div><small>Conversão total</small><b>${fp1(cv(x))}</b>${delta(cv(x), cv(xa))}<em>${o.tem.matr ? 'matrículas' : 'aceites'} ÷ chamadas</em></div><div><small>${esc(o.rotAceite)} por consultor</small><b>${x.n ? fmt((x.aceite || 0) / x.n, 1) : '—'}</b>${xa && xa.n ? delta((x.aceite || 0) / x.n, (xa.aceite || 0) / xa.n, '') : ''}<em>${x.n} consultor(es)</em></div>${o.tem.matr ? `<div><small>${esc(o.rotMatr)} por consultor</small><b>${x.n ? fmt((x.matr || 0) / x.n, 1) : '—'}</b>${xa && xa.n ? delta((x.matr || 0) / x.n, (xa.matr || 0) / xa.n, '') : ''}<em>no mês</em></div>` : ''}</div></div>`);
      partes.push(`<div><h3 class="rx-h3">Conversão mês a mês</h3>${chLinhas({ labels: lab, series: [{ nome: `${o.rotAceite} ÷ chamadas`, cor: '#8e44c9', vals: o.meses.map(y => y.cham ? y.aceite / y.cham * 100 : null) }].concat(o.tem.matr ? [{ nome: `${o.rotMatr} ÷ ${o.rotAceite.toLowerCase()}`, cor: '#1b8a5a', vals: o.meses.map(y => y.aceite ? y.matr / y.aceite * 100 : null), area: false }] : []), fmt: fp1, piso: 0, alt: 210, w: 480 })}</div>`);
    }
    if (o.tem.rev && o.tem.canc) partes.push(`<div><h3 class="rx-h3">Pedidos de cancelamento em ${esc(mesCurto(x.mes || mes))}</h3>${DB.funil([{ rotulo: 'Pedidos de cancelamento', valor: (x.rev || 0) + (x.canc || 0), cor: '#2a78d6' }, { rotulo: 'Revertidos', valor: x.rev || 0, cor: '#1b8a5a' }])}<div class="rx3-fichas">${(() => { const xa = o.meses[o.meses.indexOf(x) - 1] || null, tx = y => y && (y.rev || 0) + (y.canc || 0) ? y.rev / ((y.rev || 0) + (y.canc || 0)) * 100 : null; return `<div><small>Taxa de reversão</small><b>${fp1(tx(x))}</b>${delta(tx(x), tx(xa))}<em>revertidos ÷ pedidos</em></div><div><small>Cancelados</small><b>${fmt(x.canc || 0, 0)}</b>${xa ? delta(x.canc || 0, xa.canc || 0, '', true) : ''}<em>no mês</em></div><div><small>Revertidos por consultor</small><b>${x.n ? fmt((x.rev || 0) / x.n, 1) : '—'}</b><em>${x.n} consultor(es)</em></div>`; })()}</div></div>`);
    if (o.tem.rev && o.tem.canc) partes.push(`<div><h3 class="rx-h3">Retenção mês a mês</h3>${chBarras({ labels: lab, series: [{ nome: 'Revertidos', cor: '#1b8a5a', vals: o.meses.map(y => y.rev) }, { nome: 'Cancelados', cor: '#d32f2f', vals: o.meses.map(y => y.canc) }], linha: { nome: 'Taxa de reversão', cor: '#d4a20b', vals: o.meses.map(y => (y.rev || 0) + (y.canc || 0) ? y.rev / ((y.rev || 0) + (y.canc || 0)) * 100 : null), fmt: fpc }, alt: 220, w: 480 })}</div>`);
    if (!partes.length && o.tem.cham) partes.push(`<div><h3 class="rx-h3">Chamadas mês a mês</h3>${chBarras({ labels: lab, series: [{ nome: 'Chamadas', cor: '#2a78d6', vals: o.meses.map(y => y.cham) }], alt: 200, w: 480 })}</div>`);
    return `<div class="rx3-fun"><h3 class="rx3-op">${esc(op)}</h3><div class="rx3-fun-g">${partes.join('') || '<p class="rx-vazio">Sem indicadores de conversão neste relatório.</p>'}</div></div>`;
  }).join('') : `<p class="rx-vazio">Importe o relatório de desempenho para ver o funil.</p>`;

  // mapa das equipes: cada supervisor × indicadores (cor relativa às outras equipes)
  const eqMap = {}; ((DSr && DSr.porSup) || []).forEach(x => { eqMap[norm(x.k)] = { nome: x.k, ops: x.ops, n: x.n, abs: x.abs, csat: x.csat, nm: x.nota, q4: x.q4 }; });
  ((MS && MS.porSup) || []).forEach(x => { const e = eqMap[x.k] || Object.values(eqMap).find(y => norm(y.nome).split(' ')[0] === x.k.split(' ')[0] && norm(y.nome).split(' ').pop() === x.k.split(' ').pop()); const alvo = e || (eqMap[x.k] = { nome: x.k, ops: [], n: x.ativos || null }); alvo.nq = x.nota; alvo.cob = x.cob; alvo.nmon = x.n; });
  const eq = Object.values(eqMap).filter(e => (e.n || e.nmon) && !/^sem\b|deslig/i.test(e.nome));
  const COLS = [['abs', 'ABS', -1, fp1, v => v * 100], ['csat', 'C-SAT', 1, fp1, v => v * 100], ['nm', 'Nota monitor', 1, fp1, v => v > 1.5 ? v : v * 100], ['q4', '% em Q4', -1, fpc, v => v * 100], ['nq', 'Nota qualidade', 1, fp1, v => v], ['cob', 'Cobertura monitoria', 1, fpc, v => v * 100]].filter(([c_]) => eq.some(e => e[c_] !== null && e[c_] !== undefined && isFinite(e[c_])));
  const faixa = {}; COLS.forEach(([c_]) => { const vs = eq.map(e => e[c_]).filter(v => v !== null && v !== undefined && isFinite(v)); faixa[c_] = [Math.min(...vs), Math.max(...vs)]; });
  const corCel = (c_, dir, v) => { if (v === null || v === undefined || !isFinite(v)) return ''; const [a, b] = faixa[c_]; let t = b > a ? (v - a) / (b - a) : .5; if (dir < 0) t = 1 - t; return ` style="--h:${Math.round(t * 125)}"`; };
  const pontos = e => { let s_ = 0, n_ = 0; COLS.forEach(([c_, , dir]) => { const v = e[c_]; if (v === null || v === undefined || !isFinite(v)) return; const [a, b] = faixa[c_]; let t = b > a ? (v - a) / (b - a) : .5; if (dir < 0) t = 1 - t; s_ += t; n_++; }); return n_ ? s_ / n_ : null; };
  eq.forEach(e => { e.sc = pontos(e); }); eq.sort((a, b) => (b.sc ?? -1) - (a.sc ?? -1));
  const mapaHtml = eq.length && COLS.length ? `<div class="tabela-wrap"><table class="tabela rx3-mapa"><thead><tr><th>Equipe</th><th class="dir">Consultores</th>${COLS.map(([, t_]) => `<th class="dir">${t_}</th>`).join('')}<th class="dir">Índice</th></tr></thead><tbody>
    ${eq.map(e => `<tr><td><b>${esc(tit(e.nome))}</b><small>${esc((e.ops || []).join(' · '))}</small></td><td class="dir">${e.n ?? '—'}</td>${COLS.map(([c_, , dir, f_, conv]) => `<td class="dir"><span class="rx3-hm"${corCel(c_, dir, e[c_])}>${e[c_] === null || e[c_] === undefined || !isFinite(e[c_]) ? '—' : esc(f_(conv(e[c_])))}</span></td>`).join('')}<td class="dir"><span class="rx3-idx" style="--h:${Math.round((e.sc ?? 0) * 125)}">${e.sc === null ? '—' : fmt(e.sc * 100, 0)}</span></td></tr>`).join('')}</tbody></table></div>
    <p class="rx3-nota">Cor de cada célula comparada com as outras equipes no mês: verde = melhor, vermelho = pior. Índice = média dessas posições (0 a 100). ABS e % em Q4: quanto menor, melhor.</p>` : '<p class="rx-vazio">Importe o relatório de desempenho e a base de monitorias para comparar as equipes.</p>';

  // UVA × Unijorge
  const iesD = {}; ((DSr && DSr.porIes) || []).forEach(x => { iesD[x.k] = x; });
  const iesM = (MS && MS.porIes) || {};
  const linhasIes = [['Consultores no relatório', d => d.n, 1, v => fmt(v, 0), 0], ['Chamadas', d => d.cham, 1, curtoNum, 0], ['ABS', d => d.abs !== null ? d.abs * 100 : null, -1, fp1, 1], ['C-SAT', d => d.csat !== null ? d.csat * 100 : null, 1, fp1, 1], ['Nota monitor', d => d.nota === null ? null : d.nota > 1.5 ? d.nota : d.nota * 100, 1, fp1, 1], ['% em Q4', d => d.q4 !== null ? d.q4 * 100 : null, -1, fpc, 1]]
    .map(([t_, fn, dir, f_, cmp]) => ({ t: t_, a: iesD.UVA ? fn(iesD.UVA) : null, b: iesD.UJ ? fn(iesD.UJ) : null, dir, f: f_, cmp }))
    .concat([{ t: 'Monitorias', a: iesM.UVA ? iesM.UVA.n : null, b: iesM.UJ ? iesM.UJ.n : null, dir: 1, f: v => fmt(v, 0), cmp: 0 }, { t: 'Nota de qualidade', a: iesM.UVA ? iesM.UVA.nota : null, b: iesM.UJ ? iesM.UJ.nota : null, dir: 1, f: fp1, cmp: 1 }, { t: '% com feedback', a: iesM.UVA && iesM.UVA.fb !== null ? iesM.UVA.fb * 100 : null, b: iesM.UJ && iesM.UJ.fb !== null ? iesM.UJ.fb * 100 : null, dir: 1, f: fpc, cmp: 1 }])
    .filter(l => (l.a !== null && l.a !== undefined && isFinite(l.a)) || (l.b !== null && l.b !== undefined && isFinite(l.b)));
  const duelo = linhasIes.length ? `<div class="rx3-duelo"><div class="rx3-dc"><span style="--c:#2a78d6">UVA</span><span></span><span style="--c:#eb6834">Unijorge</span></div>${linhasIes.map(l => { const mx = Math.max(Math.abs(l.a || 0), Math.abs(l.b || 0), 1e-9), ga = l.cmp && isFinite(l.a) && isFinite(l.b) && l.a !== l.b ? (l.dir > 0 ? l.a > l.b : l.a < l.b) : null;
    return `<div class="rx3-dl"><div class="rx3-da${ga === true ? ' ganha' : ''}"><b>${l.a === null || l.a === undefined ? '—' : esc(l.f(l.a))}</b><i style="width:${(l.a || 0) / mx * 100}%"></i></div><span>${esc(l.t)}</span><div class="rx3-db${ga === false ? ' ganha' : ''}"><i style="width:${(l.b || 0) / mx * 100}%"></i><b>${l.b === null || l.b === undefined ? '—' : esc(l.f(l.b))}</b></div></div>`; }).join('')}<p class="rx3-nota">Destaque = melhor resultado no indicador (ABS e % em Q4: quanto menor, melhor).</p></div>` : '<p class="rx-vazio">Sem dados separados por instituição neste mês.</p>';

  // pessoas mês a mês
  const ocs = ler('inovacao_treinamento_ocorrencias_v1', []) || [], ocM = (m, t_) => ocs.filter(o_ => o_.tipo === t_ && String(o_.data || '').startsWith(m)).length;
  const pesMes = mesesT.map(m => c.quadros[m]);
  const opDeP = c_ => /admiss|capta/i.test((c_ && (c_.operacao || c_.grupo)) || '') ? 'Admissão' : /servi|perman/i.test((c_ && (c_.operacao || c_.grupo)) || '') ? 'Serviços' : '';
  const movOp = op => { const ad = pesMes.map(q => q ? q.admitidos.filter(c_ => opDeP(c_) === op).length : null), de = pesMes.map(q => q ? q.desl.filter(c_ => opDeP(c_) === op).length : null), at = pesMes.map(q => q ? q.ativos.filter(c_ => opDeP(c_) === op).length : null);
    return `<div class="rx3-fun rx3-opbox"><h3 class="rx3-op">Operação ${op}</h3><p class="rx3-nota rx3-opsub">Contratações e desligamentos de consultores da operação ${op}, mês a mês</p>${chBarras({ labels: labT, series: [{ nome: 'Contratados', cor: '#2a78d6', vals: ad }, { nome: 'Desligados', cor: '#d32f2f', vals: de }], linha: { nome: 'Turnover', cor: '#d4a20b', vals: at.map((a, i) => a ? de[i] / (a + de[i]) * 100 : null), fmt: fp1 }, alt: 220, w: 500, vazio: 'Importe o BD de cada mês para ver a movimentação' })}</div>`; };
  const pesGraf = `<div class="rx3-g2">${movOp('Admissão')}${movOp('Serviços')}</div>`;
  /* ===== visão compacta: Captação (Admissão) e Permanência (Serviços) em quadros separados, UVA × Unijorge × total ===== */
  const pc = v => v === null || v === undefined || !isFinite(v) ? null : v * 100, nm = v => v === null || v === undefined || !isFinite(v) ? null : v > 1.5 ? v : v * 100;
  const COLS_IES = [['UVA', 'UVA'], ['UJ', 'Unijorge'], ['T', 'Total']];
  // desempenho: segmento por IES ou a operação inteira (Total)
  const dCel = (op, i, q_) => { const o = DSr && DSr.ops[op]; if (!o) return null; if (i !== 'T') return o.segs && o.segs[i] ? o.segs[i][q_] : null;
    const k_ = o.meses.findIndex(y => y.mes === (DSr.fim)), y = o.meses[q_ === 'cur' ? k_ : k_ - 1]; if (!y) return null; const tq = y.q.reduce((a, b) => a + b, 0); return { ...y, q1: tq ? y.q[0] / tq : null, q4: tq ? y.q[3] / tq : null }; };
  // monitorias: segmento por IES ou a soma dos dois (Total)
  const mCel = (op, i, q_) => { const sg = (MS && MS.segs && MS.segs[q_]) || {}; if (i !== 'T') return sg[op + '|' + i] || null;
    const xs = ['UVA', 'UJ'].map(k_ => sg[op + '|' + k_]).filter(Boolean); if (!xs.length) return null; const n = xs.reduce((a, x) => a + x.n, 0), at = xs.reduce((a, x) => a + (x.ativos || 0), 0);
    const pond = c_ => { const ys = xs.filter(x => x[c_] !== null && x[c_] !== undefined); const t_ = ys.reduce((a, x) => a + (c_ === 'cob' ? x.ativos || 0 : x.n), 0); return t_ ? ys.reduce((a, x) => a + x[c_] * (c_ === 'cob' ? x.ativos || 0 : x.n), 0) / t_ : null; };
    return { n, nota: pond('nota'), fb: pond('fb'), cob: pond('cob'), ativos: at }; };
  const L = (g, t, f, dir, pp, fn) => ({ g, t, f, dir, pp, fn });
  const linhasOp = op => [
    L('Desempenho', 'Consultores', v => fmt(v, 0), 0, false, (i, q_) => { const x = dCel(op, i, q_); return x ? x.n : null; }),
    L('Desempenho', 'Chamadas', curtoNum, 0, false, (i, q_) => { const x = dCel(op, i, q_); return x ? x.cham : null; }),
    ...(op === 'Admissão' ? [
      L('Desempenho', 'Aceites', curtoNum, 0, false, (i, q_) => { const x = dCel(op, i, q_); return x ? x.aceite : null; }),
      L('Desempenho', 'Aceite ÷ chamadas', fp1, 1, true, (i, q_) => { const x = dCel(op, i, q_); return x && x.cham && x.aceite !== null ? x.aceite / x.cham * 100 : null; }),
      L('Desempenho', 'Matrículas', curtoNum, 0, false, (i, q_) => { const x = dCel(op, i, q_); return x ? x.matr : null; }),
      L('Desempenho', 'Matrícula ÷ aceite', fp1, 1, true, (i, q_) => { const x = dCel(op, i, q_); return x && x.aceite && x.matr !== null ? x.matr / x.aceite * 100 : null; })
    ] : [
      L('Desempenho', 'Pedidos de cancelamento', curtoNum, 0, false, (i, q_) => { const x = dCel(op, i, q_); return x && (x.rev !== null || x.canc !== null) ? (x.rev || 0) + (x.canc || 0) : null; }),
      L('Desempenho', 'Revertidos', curtoNum, 0, false, (i, q_) => { const x = dCel(op, i, q_); return x ? x.rev : null; }),
      L('Desempenho', 'Cancelados', curtoNum, 0, false, (i, q_) => { const x = dCel(op, i, q_); return x ? x.canc : null; }),
      L('Desempenho', 'Taxa de reversão', fp1, 1, true, (i, q_) => { const x = dCel(op, i, q_); return x && (x.rev || 0) + (x.canc || 0) ? x.rev / ((x.rev || 0) + (x.canc || 0)) * 100 : null; }),
      L('Desempenho', 'Aceite reingresso', curtoNum, 0, false, (i, q_) => { const x = dCel(op, i, q_); return x && DSr.ops[op].rotAceite !== 'Aceite' ? x.aceite : null; })
    ]),
    L('Desempenho', 'ABS', fp1, -1, true, (i, q_) => { const x = dCel(op, i, q_); return x ? pc(x.abs) : null; }),
    L('Desempenho', 'C-SAT', fp1, 1, true, (i, q_) => { const x = dCel(op, i, q_); return x ? pc(x.csat) : null; }),
    L('Desempenho', 'Nota monitor', fp1, 1, true, (i, q_) => { const x = dCel(op, i, q_); return x ? nm(x.nota) : null; }),
    L('Desempenho', '% no Q1', fpc, 1, true, (i, q_) => { const x = dCel(op, i, q_); return x ? pc(x.q1) : null; }),
    L('Desempenho', '% no Q4', fpc, -1, true, (i, q_) => { const x = dCel(op, i, q_); return x ? pc(x.q4) : null; }),
    L('Monitorias', 'Monitorias realizadas', v => fmt(v, 0), 0, false, (i, q_) => { const x = mCel(op, i, q_); return x ? x.n : null; }),
    L('Monitorias', 'Nota de qualidade', fp1, 1, true, (i, q_) => { const x = mCel(op, i, q_); return x ? x.nota : null; }),
    L('Monitorias', '% com feedback', fpc, 1, true, (i, q_) => { const x = mCel(op, i, q_); return x ? pc(x.fb) : null; }),
    L('Monitorias', 'Cobertura', fpc, 1, true, (i, q_) => { const x = mCel(op, i, q_); return x ? pc(x.cob) : null; })
  ].map(l => ({ ...l, v: COLS_IES.map(([i]) => l.fn(i, 'cur')), a: COLS_IES.map(([i]) => l.fn(i, 'ant')) })).filter(l => l.v.some(v => v !== null && v !== undefined && isFinite(v)));
  const celSeg = (l, j) => {
    const v = l.v[j], a = l.a[j]; if (v === null || v === undefined || !isFinite(v)) return '<td class="dir rx4-nd">—</td>';
    let h = ''; if (l.dir && j < 2) { const u = l.v[0], w = l.v[1]; if (isFinite(u) && isFinite(w) && u !== null && w !== null && u !== w) { const melhor = l.dir > 0 ? v === Math.max(u, w) : v === Math.min(u, w); h = ` style="--h:${melhor ? 125 : 0}"`; } }
    const dl = a === null || a === undefined || !isFinite(a) ? '' : l.pp ? delta(v, a, ' p.p.', l.dir < 0) : delta(a ? (v - a) / Math.abs(a) * 100 : null, 0, '%', l.dir < 0);
    return `<td class="dir${j === 2 ? ' rx4-tot' : ''}"><span class="rx4-c"><span class="rx4-v${h ? ' hm' : ''}"${h}>${esc(l.f(v))}</span><small>${dl}</small></span></td>`;
  };
  const tabOp = (op, nomeOp, cls) => { const LIN = linhasOp(op); let gAnt = ''; if (!LIN.length) return `<p class="rx-vazio">Sem dados de ${nomeOp} em ${mesTxt(mes)}.</p>`;
    return `<div class="tabela-wrap rx4-wrap"><table class="tabela rx4 ${cls}"><thead><tr><th></th>${COLS_IES.map(([, r], j) => `<th class="dir${j === 2 ? ' rx4-tot' : ''}">${r}</th>`).join('')}</tr></thead><tbody>
      ${LIN.map(l => { const cab = l.g !== gAnt ? `<tr class="rx4-g"><td colspan="4">${l.g}</td></tr>` : ''; gAnt = l.g; return cab + `<tr><td class="rx4-t">${esc(l.t)}</td>${COLS_IES.map((_, j) => celSeg(l, j)).join('')}</tr>`; }).join('')}</tbody></table></div>`; };
  const segCap = tabOp('Admissão', 'Captação', 'cap'), segPer = tabOp('Serviços', 'Permanência', 'per');

  /* ===== auditoria automática (IA) × monitoria humana: leitura macro e rápida ===== */
  if (!('ia' in c)) c.ia = window.IA_RESUMO ? IA_RESUMO(mes) : null;
  const IA = c.ia;
  const segNome = k_ => { const [o_, i_] = k_.split('|'); return `${o_ === 'Admissão' ? 'Captação' : o_ === 'Serviços' ? 'Permanência' : o_} ${i_ === 'UJ' ? 'Unijorge' : i_}`; };
  const gapH = g => g === null || g === undefined || !isFinite(g) ? '—' : `<span class="ia-gap ${Math.abs(g) <= 5 ? 'ok' : g < 0 ? 'neg' : 'pos'}">${g > 0 ? '+' : ''}${fmt(g, 1)} p.p.</span>`;
  const iaHtml = !IA || !IA.meses || !IA.meses.length ? '' : !IA.n ? `<p class="rx-vazio">Nenhuma ligação auditada pela IA em ${mesTxt(mes)}. Meses com auditoria: ${IA.meses.map(mesTxt).join(', ')}.</p>` : `
    <div class="rx2-mini rx5-mini">
      <div><b>${fmt(IA.n, 0)}</b><span>ligações auditadas</span><small>${IA.cons.length} consultor(es)</small></div>
      <div><b style="color:${corNota(IA.notaIA)}">${fp1(IA.notaIA)}</b><span>nota média IA</span></div>
      <div><b style="color:${corNota(IA.notaH)}">${fp1(IA.notaH)}</b><span>nota humana</span><small>mesmos consultores</small></div>
      <div><b>${gapH(IA.gap)}</b><span>${IA.gap === null ? 'diferença' : Math.abs(IA.gap) <= 5 ? 'alinhadas' : IA.gap < 0 ? 'IA mais rigorosa' : 'IA mais branda'}</span></div>
      <div><b style="color:${IA.baixo ? '#c0362f' : '#1b8a5a'}">${fpc(IA.baixo / IA.n * 100)}</b><span>abaixo de 70</span><small>${IA.baixo} ligação(ões)</small></div>
    </div>
    <div class="rx5-g">
      <div><h3 class="rx-h3">Por operação</h3><table class="tabela rx5-tab"><thead><tr><th></th><th class="dir">Ligações IA</th><th class="dir">Nota IA</th><th class="dir">Nota humana</th><th class="dir">Diferença</th></tr></thead><tbody>
        ${IA.segs.map(g => `<tr><td><b>${esc(segNome(g.k))}</b></td><td class="dir">${g.n}</td><td class="dir" style="color:${corNota(g.nota)};font-weight:800">${fp1(g.nota)}</td><td class="dir">${fp1(g.notaH)}</td><td class="dir">${gapH(g.nota !== null && g.notaH !== null ? g.nota - g.notaH : null)}</td></tr>`).join('') || '<tr><td colspan="5" class="rx-vazio">—</td></tr>'}</tbody></table></div>
      <div><h3 class="rx-h3">O que a IA mais aponta</h3><ul class="rx-lista">${IA.itens.slice(0, 4).map(i => `<li><span>${esc(i.item)}</span><small>humana ${i.hum === null ? '—' : fpc(i.hum * 100)}</small><b>${fpc(i.ia * 100)}</b></li>`).join('') || '<li><small>Sem itens apontados</small></li>'}</ul></div>
    </div>`;

  const painel = (ic, t, sub, corpo, cls = '') => `<section class="rx2-p ${cls}"><header><span class="icb">${G.ic(ic)}</span><div><h2>${t}</h2>${sub ? `<p>${sub}</p>` : ''}</div></header><div class="rx2-corpo">${corpo}</div></section>`;
  raiz.innerHTML = `
  <section class="rx2-hero">
    <div class="rx2-hero-top"><div><small>Resultado gerencial · Inovação Casa</small><h1>${mesTxt(mes).replace(/^./, x => x.toUpperCase())}</h1><p>Quadro, desempenho, qualidade, feedbacks e pendências num só lugar</p></div>
      <div class="rx2-nav"><button type="button" class="rx2-seta" id="resAnt" title="Mês anterior"${iMes <= 0 ? ' disabled' : ''}>‹</button><select id="resMes" aria-label="Mês">${meses.map(m => `<option value="${m}"${m === mes ? ' selected' : ''}>${mesTxt(m)}</option>`).join('')}</select><button type="button" class="rx2-seta" id="resProx" title="Próximo mês"${iMes >= mesesAsc.length - 1 ? ' disabled' : ''}>›</button>
        <button type="button" class="rx2-bt" id="resCopiar">${G.ic('clipboard')}Copiar</button><button type="button" class="rx2-bt" id="resImprimir">${G.ic('print')}Imprimir</button></div></div>
    <div class="rx2-hks">${heroHtml}</div>
  </section>
  ${dest.length ? `<section class="rx2-dest">${dest.map(d => `<div class="rx2-d ${d.tom}"><span class="rx2-di">${G.ic(d.ic)}</span><div><b>${esc(d.tit)}</b><p>${d.txt}</p></div></div>`).join('')}</section>` : '<p class="rx-vazio">Importe o BD, o relatório de desempenho e a base de monitorias para ver o resumo.</p>'}
  ${painel('activity', 'Tendência dos últimos meses', 'Como os principais números evoluíram · o último ponto é o mês escolhido', tendHtml, 'rx2-full')}
  <div class="rx2-grid">
    ${painel('trophy', 'Captação', `Admissão · ${mesTxt(mes)} · UVA × Unijorge · desempenho e monitorias`, segCap, 'rx4-p cap')}
    ${painel('award', 'Permanência', `Serviços · ${mesTxt(mes)} · UVA × Unijorge · desempenho e monitorias`, segPer, 'rx4-p per')}
  </div>
  <p class="rx3-nota rx4-leg">Verde = instituição com o melhor resultado no indicador; vermelho = a outra. Seta: variação sobre o mês anterior. ABS e % no Q4: quanto menor, melhor.</p>
  ${iaHtml ? painel('sparkles', 'Auditoria automática (IA) × monitoria humana', `${mesTxt(mes)} · nota da IA comparada com as monitorias dos mesmos consultores · detalhes na guia Monitorias`, iaHtml, 'rx2-full rx5') : ''}
  ${painel('target', 'Funil e conversão', 'Do volume de chamadas ao resultado, por operação', `<div class="rx3-funs">${funHtml}</div>`, 'rx2-full')}
  ${painel('layers', 'Mapa das equipes', `${mesTxt(mes)} · cada supervisor nos principais indicadores, do melhor índice para o pior`, mapaHtml, 'rx2-full')}
  <div class="rx2-grid">
    ${painel('headset', 'Metas e nota de qualidade', 'Atingimento da meta de monitorias (aba META) e nota por operação', qualHtml)}
    ${painel('alert', 'Ofensores e feedback', 'PECs sinalizados, devolutivas e quem precisa de atenção', ofHtml ? `<div class="rx2-sec"><div>${ofHtml.trim().replace(/^<h3 class="rx-h3">/, '\u0000').replace(/<h3 class="rx-h3">/g, '</div><div><h3 class="rx-h3">').replace('\u0000', '<h3 class="rx-h3">')}</div></div>` : '<p class="rx-vazio">—</p>', 'rx2-espalha')}
  </div>
  ${pendImp.length ? painel('flag', 'Pendências importantes', 'Prioridade alta, situação de hoje · abra cada uma para ver quem, de qual equipe e o quê', pendHtml, 'rx2-full') : ''}
  ${painel('users', 'Pessoas', `BD da operação${Q.periodo ? ' de ' + mesTxt(Q.periodo) : ''} · movimentação e ocorrências dos últimos meses`, pesGraf + pesHtml, 'rx2-full')}`;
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
