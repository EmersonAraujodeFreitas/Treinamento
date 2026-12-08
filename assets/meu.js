/* =========================================================
   Painel de Controle · Meu resultado (perfil Consultor)
   O consultor vê só o próprio resultado: indicadores do mês,
   quartil, evolução, monitorias e feedbacks. Sem edição e sem
   filtros. O servidor só entrega os dados da própria pessoa.
   ========================================================= */
(function () {
'use strict';
const A = window.APP;
const { norm, fmt, esc, dataBR, ler } = A;
const raiz = document.getElementById('meuRaiz');
if (!raiz) return;
const MESES = COMUM.MESES;
const mesTxt = m => COMUM.mes(m, 'longo');
const mesCurto = m => m ? `${MESES[+m.slice(5, 7) - 1].slice(0, 3)}/${m.slice(2, 4)}` : '';
const tit = COMUM.tit;
const fp = COMUM.fp;
const corNota = COMUM.corNota;
const corQ = q => ['#8a96a8', '#0f9d58', '#7cb342', '#f2a900', '#d32f2f'][q] || '#8a96a8';
const media = COMUM.media;

// o próprio consultor vê só o dele; a gestão escolhe um consultor e vê exatamente a mesma tela
const ehConsultor = () => { const us = window.NUVEM && NUVEM.ativo && NUVEM.ativo() && NUVEM.usuario ? NUVEM.usuario() : null; return !!us && us.perfil === 'Consultor'; };
let alvo = '';
function quem() {
  const q = ler('inovacao_treinamento_quadro_v1', {}) || {};
  const eq = window.NUVEM && NUVEM.equipe ? NUVEM.equipe() : null, us = window.NUVEM && NUVEM.usuario ? NUVEM.usuario() : null;
  if (!ehConsultor()) { const p = alvo ? (q.itens || []).concat(q.saidas || []).find(c => norm(c.nome) === norm(alvo) || String(c.mat) === alvo.trim()) : null; return { nome: p ? p.nome : '', mat: p ? p.mat : '', supervisor: p ? p.supervisor : '', operacao: p ? (p.operacao || p.grupo) : '', ies: p ? p.ies : '', turno: p ? p.turno : '' }; }
  const nome = (eq && eq.consultor) || (us && us.nome) || '';
  const p = (q.itens || []).find(c => norm(c.nome) === norm(nome)) || null;
  return { nome: p ? p.nome : nome, mat: p ? p.mat : '', supervisor: p ? p.supervisor : '', operacao: p ? (p.operacao || p.grupo) : '', ies: p ? p.ies : '', turno: p ? p.turno : '' };
}

function seletor() {
  if (ehConsultor()) return '';
  return `<div class="cartao meu-sel"><span class="meu-sel-t">Ver como o consultor</span><div class="auto meu-auto" id="meuAuto">${G.ic('search', '')}<input id="meuAlvo" placeholder="Digite o nome, matrícula ou login do consultor…" autocomplete="off" spellcheck="false" value="${esc(alvo ? (quem().nome ? tit(quem().nome) : alvo) : '')}"><ul class="auto-lista" hidden></ul></div><small>Esta é exatamente a tela que o consultor enxerga: só o resultado individual dele.${(() => { const q = ler('inovacao_treinamento_quadro_v1', {}) || {}; const n = (q.itens || []).filter(c => c && c.nome && c.status !== 'Desligado' && !c.supForaQuadro).length; return n ? ` Lista do BD atual${q.arquivo ? ' (' + esc(q.arquivo) + (q.importadoEm ? ', importado em ' + dataBR(String(q.importadoEm).slice(0, 10)) : '') + ')' : ''}: ${n} consultores ativos.` : ''; })()}</small></div>`;
}
// mesma busca do "Buscar consultor": nome, matrícula, supervisor e situação de cada consultor do BD
function ligarSeletor() {
  const inp = document.getElementById('meuAlvo'); if (!inp) return;
  const ul = document.querySelector('#meuAuto ul'), q0 = ler('inovacao_treinamento_quadro_v1', {}) || {};
  // só quem está no BD atual (o mais recente importado) e ativo: sem desligados nem bases antigas
  const todos = (q0.itens || []).filter((c, i, a) => c && c.nome && c.status !== 'Desligado' && !c.supForaQuadro && a.findIndex(x => (x.mat || x.nome) === (c.mat || c.nome)) === i);
  let itens = [], ativo = -1;
  const escolher = c => { alvo = c.mat ? String(c.mat) : c.nome; ul.hidden = true; render(); };
  const marcar = () => ul.querySelectorAll('li[data-i]').forEach((li, i) => { li.classList.toggle('ativo', i === ativo); if (i === ativo) li.scrollIntoView({ block: 'nearest' }); });
  const abrir = () => { const q = norm(inp.value);
    itens = todos.filter(c => !q || norm([c.nome, c.mat, c.login, c.supervisor].join(' ')).includes(q)).sort((a, b) => (norm(a.nome).startsWith(q) ? 0 : 1) - (norm(b.nome).startsWith(q) ? 0 : 1) || String(a.nome).localeCompare(String(b.nome), 'pt-BR')).slice(0, 80);
    ul.innerHTML = itens.length ? itens.map((c, i) => `<li data-i="${i}"><span><b>${esc(String(c.nome).toUpperCase())}</b><br><small>${esc([c.mat && 'Mat. ' + c.mat, c.supervisor, c.status || 'Ativo'].filter(Boolean).join(' · '))}</small></span></li>`).join('') : '<li class="sem">Nenhum consultor encontrado</li>';
    ativo = itens.length && q ? 0 : -1; marcar(); ul.hidden = false; };
  inp.addEventListener('focus', abrir); inp.addEventListener('input', abrir);
  inp.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { e.preventDefault(); if (ul.hidden) abrir(); ativo = Math.min(ativo + 1, itens.length - 1); marcar(); } else if (e.key === 'ArrowUp') { e.preventDefault(); ativo = Math.max(ativo - 1, 0); marcar(); } else if (e.key === 'Enter') { e.preventDefault(); if (itens[ativo]) escolher(itens[ativo]); } else if (e.key === 'Escape') ul.hidden = true; });
  ul.addEventListener('mousedown', e => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); escolher(itens[+li.dataset.i]); } });
  inp.addEventListener('blur', () => setTimeout(() => { ul.hidden = true; }, 150));
}
/* ---------- 7 troféus: o consultor que é destaque (Q1, os 25% melhores da operação) acende o troféu ---------- */
const TROFEU_SVG = '<svg viewBox="0 0 64 64" aria-hidden="true"><path class="tf-copa" d="M18 8h28v10c0 9.5-5.6 17-14 18.6C23.6 35 18 27.5 18 18V8z"/><path class="tf-alca" d="M18 12H9c0 9 4 14 10.5 15M46 12h9c0 9-4 14-10.5 15" fill="none" stroke-width="3.2" stroke-linecap="round"/><path class="tf-pe" d="M28 36.4h8v7.6h-8zM21 44h22l2.5 7h-27z"/><rect class="tf-base" x="16" y="51" width="32" height="6" rx="2"/><path class="tf-brilho" d="M24 12c0 7 1.5 12 5 16" fill="none" stroke-width="2.6" stroke-linecap="round"/></svg>';
/* símbolo de cada troféu (SVG com partes animadas quando conquistado) */
const SIMB = {
  coroa: '<svg viewBox="0 0 64 64"><path class="sb-f" d="M10 46 7 20l14 11 11-17 11 17 14-11-3 26z"/><rect class="sb-f2" x="10" y="47" width="44" height="7" rx="2"/><circle class="sb-j j1" cx="7" cy="19" r="3.6"/><circle class="sb-j j2" cx="32" cy="13" r="4"/><circle class="sb-j j3" cx="57" cy="19" r="3.6"/></svg>',
  estrela: '<svg viewBox="0 0 64 64"><g class="sb-gira"><path class="sb-f" d="M32 6l7.6 16.2 17.6 2.1-13 12.1 3.4 17.4L32 45.1 16.4 53.8l3.4-17.4-13-12.1 17.6-2.1z"/></g><path class="sb-r" d="M32 1v4M60 30h-4M8 30H4M52 9l-3 3M12 9l3 3" fill="none" stroke-width="2.6" stroke-linecap="round"/></svg>',
  aceite: '<svg viewBox="0 0 64 64"><path class="sb-f" d="M32 5l6 5 8-1 3 7 7 4-1 8 5 6-5 6 1 8-7 4-3 7-8-1-6 5-6-5-8 1-3-7-7-4 1-8-5-6 5-6-1-8 7-4 3-7 8 1z"/><path class="sb-v" d="M21 33l8 8 15-17" fill="none" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  capelo: '<svg viewBox="0 0 64 64"><path class="sb-f" d="M32 12 3 25l29 13 29-13z"/><path class="sb-f2" d="M15 31v11c0 5 8 9 17 9s17-4 17-9V31l-17 8z"/><g class="sb-borla"><path class="sb-linha" d="M54 27v14" fill="none" stroke-width="2.4"/><path class="sb-j" d="M50.5 40h7l-1 9h-5z"/></g></svg>',
  relogio: '<svg viewBox="0 0 64 64"><rect class="sb-f2" x="27" y="3" width="10" height="6" rx="2"/><circle class="sb-f" cx="32" cy="36" r="23"/><circle class="sb-mostr" cx="32" cy="36" r="17"/><path class="sb-pont p1" d="M32 36V24" fill="none" stroke-width="3.4" stroke-linecap="round"/><path class="sb-pont p2" d="M32 36h9" fill="none" stroke-width="3.4" stroke-linecap="round"/><circle class="sb-j" cx="32" cy="36" r="2.6"/></svg>',
  alvo: '<svg viewBox="0 0 64 64"><circle class="sb-f" cx="30" cy="34" r="25"/><circle class="sb-mostr" cx="30" cy="34" r="17"/><circle class="sb-f" cx="30" cy="34" r="9.5"/><circle class="sb-mostr" cx="30" cy="34" r="3.5"/><g class="sb-flecha"><path class="sb-linha" d="M31 33 58 6" fill="none" stroke-width="3.2" stroke-linecap="round"/><path class="sb-j" d="M52 4h8v8l-4-1-3-3z"/></g></svg>',
  cem: '<svg viewBox="0 0 64 64"><path class="sb-f" d="M32 4 56 18v28L32 60 8 46V18z"/><text class="sb-txt" x="32" y="39" text-anchor="middle">100</text><path class="sb-brilho" d="M18 20l6-4" fill="none" stroke-width="3" stroke-linecap="round"/></svg>',
  escudo: '<svg viewBox="0 0 64 64"><path class="sb-f" d="M32 4 54 12v18c0 15-9 25-22 30C19 55 10 45 10 30V12z"/><path class="sb-v" d="M22 32l7 7 13-15" fill="none" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  foguete: '<svg viewBox="0 0 64 64"><g class="sb-sobe"><path class="sb-f" d="M32 4c10 8 13 20 10 33H22C19 24 22 12 32 4z"/><circle class="sb-mostr" cx="32" cy="22" r="5"/><path class="sb-f2" d="M22 30l-8 10 9 1zM42 30l8 10-9 1z"/><path class="sb-chama" d="M25 40h14l-7 17z"/></g></svg>',
  balao: '<svg viewBox="0 0 64 64"><path class="sb-f" d="M8 12h48v30H26l-12 11V42H8z"/><circle class="sb-d d1" cx="22" cy="27" r="3.6"/><circle class="sb-d d2" cx="32" cy="27" r="3.6"/><circle class="sb-d d3" cx="42" cy="27" r="3.6"/></svg>',
  ancora: '<svg viewBox="0 0 64 64"><g class="sb-balanco"><circle class="sb-mostr sb-anel" cx="32" cy="10" r="5" stroke-width="3.4"/><path class="sb-linha" d="M32 15v38M22 24h20" fill="none" stroke-width="4.4" stroke-linecap="round"/><path class="sb-linha" d="M10 36c2 11 11 17 22 17s20-6 22-17" fill="none" stroke-width="4.4" stroke-linecap="round"/><path class="sb-j" d="M5 38l5-6 5 6zM49 38l5-6 5 6z"/></g></svg>',
  taca: '<svg viewBox="0 0 64 64"><path class="sb-f" d="M18 8h28v10c0 9.5-5.6 17-14 18.6C23.6 35 18 27.5 18 18V8z"/><path class="sb-linha" d="M18 12H9c0 9 4 14 10.5 15M46 12h9c0 9-4 14-10.5 15" fill="none" stroke-width="3.2" stroke-linecap="round"/><path class="sb-f" d="M28 36.4h8v7.6h-8zM21 44h22l2.5 7h-27z"/><rect class="sb-f2" x="16" y="51" width="32" height="6" rx="2"/><path class="sb-brilho" d="M24 12c0 7 1.5 12 5 16" fill="none" stroke-width="2.6" stroke-linecap="round"/><path class="sb-gira sb-estrelinha" d="M32 14l2 4.5 5 .5-3.7 3.3 1 4.9L32 24.8l-4.3 2.4 1-4.9L25 19l5-.5z"/></svg>'
};
/* Conquistas por operação, com critérios rígidos (todas as condições precisam ser cumpridas no mês do relatório).
   Q1 = entre os 25% melhores da operação no indicador. */
function trofeus(atual, ant, monsMes, opPadrao) {
  const op = (atual && atual.op) || opPadrao || 'Admissão', serv = /servi|perman/i.test(op);
  const qDe = (x, re) => { if (!x) return null; const q = (x.quartis || []).find(y => re.test(norm(y.rot))); return q ? q.q : null; };
  const iDe = (x, re) => { if (!x) return null; const i = (x.ind || []).find(y => re.test(norm(y.rot))); return i && typeof i.v === 'number' ? i.v : null; };
  const mesT = atual ? mesTxt(atual.mes) : 'o mês';
  // cada conquista: lista de condições [texto, cumprida (true/false/null = sem dado)]
  const T = (nome, ic, conds) => { const ok = conds.length && conds.every(c => c[1] === true); const falta = conds.filter(c => c[1] !== true).map(c => c[0]); return { nome, ic, ativo: ok, crit: conds.map(c => c[0]).join(' + '), falta: falta.join(' + '), semDado: conds.some(c => c[1] === null) }; };
  const Q1 = (x, re) => { const q = qDe(x, re); return q === null ? null : q === 1; };
  // Top 3: Q1 e até a 3ª posição da operação no indicador (sem a posição, não acende)
  const pDe = (x, re) => { if (!x) return null; const q = (x.quartis || []).find(y => re.test(norm(y.rot))); return q ? q : null; };
  const posTxt = (x, re) => { const q = pDe(x, re); return q && q.pos ? ` (hoje: ${q.pos}º de ${q.tot})` : ''; };
  const Top3 = (x, re) => { const q = pDe(x, re); if (!q) return null; if (q.q !== 1) return false; return q.pos ? q.pos <= 3 : null; };
  const RE = { geral: /^geral$/, qual: /qualid/, aceite: /^aceite(?!.*calour)/, matr: /^matric(?!.*calour)/, ponto: /ponto|pontual/, ader: /ader/, ret: /retenc/, reing: /reingres/, cal: /calour/ };
  const notas = monsMes.map(m => m.nota).filter(v => v !== null && v !== undefined), notaM = media(notas);
  const grave = monsMes.some(m => m.falhas.some(f => /grave/i.test(f.pec)));
  const abs = iDe(atual, /^abs/);
  // cada conquista: Q1 e Top 5 da operação no próprio indicador (nada além disso)
  const so = (nome, ic, re, rot) => T(nome, ic, [[`Q1 e Top 3 da operação em ${rot} em ${mesT}${posTxt(atual, re)}`, Top3(atual, re)]]);
  const geral = so('Melhor no geral', 'coroa', RE.geral, 'Geral');
  const qq = pDe(atual, RE.qual);
  // sem quartil de qualidade no relatório: vale a nota das monitorias do mês
  const qualidade = qq ? so('Melhor em qualidade', 'estrela', RE.qual, 'Qualidade') : T('Melhor em qualidade', 'estrela', [['3 ou mais monitorias no mês', monsMes.length >= 3], ['nota média de 95% ou mais', notas.length ? notaM >= 95 : null], ['nenhuma monitoria abaixo de 85%', notas.length ? notas.every(v => v >= 85) : null], ['nenhuma Não Conformidade Grave', !grave]]);
  const pontual = so('Mais pontual', 'relogio', RE.ponto, 'Ponto');
  const lado = serv ? [geral, qualidade, so('Melhor em retenção', 'ancora', RE.ret, 'Retenção'), so('Melhor em reingresso', 'foguete', RE.reing, 'Reingresso'), so('Melhor em calouros', 'capelo', RE.cal, 'Calouros'), pontual]
    : [geral, qualidade, so('Melhor em aceite', 'aceite', RE.aceite, 'Aceite'), so('Melhor em matrícula', 'capelo', RE.matr, 'Matrícula'), pontual, so('Melhor aderência', 'alvo', RE.ader, 'Aderência')];
  const n = lado.filter(t => t.ativo).length;
  const centro = { ...T('Destaque do mês', 'taca', [[`Top 3 da operação no geral (Q1)${posTxt(atual, RE.geral)}`, Top3(atual, RE.geral)], ['5 ou mais das 6 conquistas do mês', n >= 5]]), centro: true };
  return { lado, centro, n, op: serv ? 'Serviços' : 'Admissão' };
}
/* troféus compactos no canto do topo: só as medalhas; o nome e o que falta aparecem ao passar o mouse (ou tocar) */
function htmlTrofeus(t, mesRot) {
  const ang = [-90, -30, 30, 90, 150, 210].map(a => a * Math.PI / 180);
  const pos = ang.map(a => ({ x: 50 + 29 * Math.cos(a), y: 50 + 29 * Math.sin(a) }));
  const hex = ang.map(a => `${50 + 47 * Math.cos(a)},${50 + 47 * Math.sin(a)}`).join(' ');
  const no = (tf, p, i) => `<button type="button" class="tf tf-${tf.ic || 'taca'}${tf.ativo ? ' on' : ''}${tf.centro ? ' centro' : ''}" style="left:${p.x}%;top:${p.y}%;--i:${i}" data-nome="${esc(tf.nome)}" data-sub="${tf.ativo ? 'Conquistado! (' + esc(tf.crit) + ')' : 'Para ganhar: ' + esc(tf.crit) + (tf.falta && tf.falta !== tf.crit ? ' · falta: ' + esc(tf.falta) : '')}" aria-label="${esc(tf.nome)}: ${tf.ativo ? 'conquistado' : 'para ganhar, ' + esc(tf.crit)}">
      <span class="tf-medalha">${tf.centro && tf.ativo ? '<i class="tf-raios"></i>' : ''}${(SIMB[tf.ic] || SIMB.taca).replace('<svg ', `<svg class="sb sb-${tf.ic || 'taca'}" aria-hidden="true" `)}${tf.ativo ? '<i class="tf-s s1">✦</i><i class="tf-s s2">✦</i>' : '<i class="tf-cad">?</i>'}</span></button>`;
  const total = t.n + (t.centro.ativo ? 1 : 0);
  return `<div class="tfm"><div class="tf-hex"><svg class="tf-fundo" viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="tfG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7fb3ff"/><stop offset=".5" stop-color="#c79bff"/><stop offset="1" stop-color="#f5c542"/></linearGradient></defs>
      <polygon class="tf-poli" points="${hex}"/>${pos.map(p => `<line class="tf-raio" x1="50" y1="50" x2="${p.x}" y2="${p.y}"/>`).join('')}</svg>
      ${t.lado.map((tf, i) => no(tf, pos[i], i + 1)).join('')}${no(t.centro, { x: 50, y: 50 }, 7)}</div>
    <div class="tfm-leg"><b>${total} de 7 conquistas</b><small class="tfm-op">${esc(t.op)}</small><small>${total === 7 ? 'Coleção completa!' : total ? 'Passe o mouse para ver como ganhar os outros' : 'Passe o mouse e descubra como ganhar'}</small>${mesRot ? `<small>${esc(mesRot)}</small>` : ''}</div></div>`;
}
/* conquistas de qualquer consultor (mesma regra da tela dele) — usado em Configuração */
function conquistasDe(p, monsTodas) {
  const des = window.DES_PESSOA ? DES_PESSOA(p) : { meses: [] }; const atual = des.meses[0] || null, ant = des.meses[1] || null;
  if (!atual) return null;
  const mons = (monsTodas || (window.MON_PESSOA ? MON_PESSOA(p) : [])).filter(m => String(m.data).startsWith(atual.mes));
  return { ...trofeus(atual, ant, mons, p.operacao || p.op), mes: atual.mes };
}
window.CONQUISTAS = { de: conquistasDe, simbolo: ic => SIMB[ic] || SIMB.taca, ver: id => { alvo = String(id || ''); if (A.abrirSecao) A.abrirSecao('consultor'); if (A.abrirAba) A.abrirAba('meu'); render(); } };
/* nome claro de um quartil: o grupo e, quando o grupo tem mais de um, a que o quartil se refere (ex.: Reingresso · aceite) */
// "Aceites reingresso - total" → "Aceites" (tira o nome do grupo e o "total")
const refLimpa = q => { const g = norm(q.rot).replace(/s$/, ''); let t = String(q.ref || '').replace(/\s*[-–·]\s*total\s*$/i, '').replace(/\btotal\b/i, '').trim();
  t = t.split(/\s+/).filter(w => { const n = norm(w).replace(/s$/, ''); return n && n !== g && !(g.startsWith(n) && n.length > 4); }).join(' ').trim();
  if (/retenc/i.test(q.rot)) return 'Taxa de retenção';
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : ''; };
const nomeQ = q => { if (q.rot === 'Geral') return 'Geral'; const r = refLimpa(q); return r && norm(r) !== norm(q.rot) ? `${q.rot} · ${r.charAt(0).toLowerCase() + r.slice(1)}` : q.rot; };
const mesmoQ = (a, b) => (a.chave && b.chave ? a.chave === b.chave : a.rot === b.rot && (a.ref || '') === (b.ref || ''));
function render() {
  const eu = quem();
  if (!eu.nome) { raiz.innerHTML = seletor() + (ehConsultor() ? '<div class="vazio"><b>Não encontrei o seu cadastro no BD da operação.</b><p>Fale com a sua supervisão para conferir o seu usuário.</p></div>' : `<div class="vazio"><b>${alvo ? 'Consultor não encontrado no BD.' : 'Escolha um consultor.'}</b><p>Digite o nome ou a matrícula acima para ver o resultado individual como ele vê.</p></div>`); ligarSeletor(); return; }
  const des0 = window.DES_PESSOA ? DES_PESSOA(eu) : { meses: [] }, mons0 = window.MON_PESSOA ? MON_PESSOA(eu) : [];
  // o consultor vê só o mês atual e o anterior
  const des = { ...des0, meses: (des0.meses || []).slice(0, 2) };
  const mesBase = des.meses[0] ? des.meses[0].mes : (mons0[0] ? String(mons0[0].data).slice(0, 7) : '');
  const mesAntB = mesBase ? (() => { const d = new Date(mesBase + '-15'); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); })() : '';
  const mons = mons0.filter(m => { const k = String(m.data).slice(0, 7); return k === mesBase || k === mesAntB; }).map(m => {
    // o mesmo feedback pode vir repetido (site + planilha): mostra uma vez só
    const vistos = new Set(); return { ...m, feedbacks: (m.feedbacks || []).filter(f => { const k = (f.data || '') + '|' + String(f.concorda || '').trim().toLowerCase(); if (vistos.has(k)) return false; vistos.add(k); return true; }) }; });
  const atual = des.meses[0] || null, ant = des.meses[1] || null;
  const hojeM = new Date().toISOString().slice(0, 7), andamento = atual && atual.mes >= hojeM;
  // qualidade: o mês do relatório; se ainda não tem monitoria nele, o último mês com monitoria
  const mesDes = atual ? atual.mes : '';
  const mesQ = mons.some(m => String(m.data).startsWith(mesDes)) ? mesDes : (mons[0] ? String(mons[0].data).slice(0, 7) : mesDes);
  const mesRef = mesDes || mesQ;
  const monsMes = mons.filter(m => String(m.data).startsWith(mesQ)), notaMes = media(monsMes.map(m => m.nota));
  const mesQAnt = mesQ ? (() => { const d = new Date(mesQ + '-15'); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); })() : '';
  const notaAnt = media(mons.filter(m => String(m.data).startsWith(mesQAnt)).map(m => m.nota));
  const qGeral = atual ? (atual.quartis.find(q => q.rot === 'Geral') || null) : null;
  const qGeralAnt = ant ? (ant.quartis.find(q => q.rot === 'Geral') || null) : null;
  const setaQ = (q, qa) => !qa ? '' : q < qa ? `<em class="meu-qd sobe">▲ melhorou (era Q${qa})</em>` : q > qa ? `<em class="meu-qd desce">▼ caiu (era Q${qa})</em>` : `<em class="meu-qd">= igual ao mês anterior</em>`;

  // indicadores: volume (soma/contagem) num mês em andamento não se compara com o mês fechado
  const ehVolume = i => i.tipo === 'somar' || i.tipo === 'contar';
  const ehTempoMedio = i => /^\d{1,3}:\d{2}:\d{2}$/.test(String(i.txt)) && !ehVolume(i);
  const semDado = i => ehTempoMedio(i) && !i.v;
  const tiles = atual ? atual.ind.map(i => {
    const a = ant ? ant.ind.find(x => x.rot === i.rot) : null; let dl = '', barra = '';
    const vazio = semDado(i);
    if (!vazio && a && !semDado(a) && typeof a.v === 'number' && typeof i.v === 'number') {
      const d = i.tipo === 'pct' ? (i.v - a.v) * 100 : a.v ? (i.v - a.v) / Math.abs(a.v) * 100 : null;
      if (andamento && ehVolume(i)) dl = '<span class="rx-d neutro">mês em andamento</span>';
      else if (d !== null && Math.abs(d) >= .05) { const neg = i.sentido === -1 || /abs|tma|pausa|cancel|pós|pos-/i.test(i.rot); const bom = neg ? d < 0 : d > 0; dl = `<span class="rx-d ${bom ? 'sobe' : 'desce'}">${d > 0 ? '▲' : '▼'} ${fmt(Math.abs(d), 1)}${i.tipo === 'pct' ? ' p.p.' : '%'}</span>`; }
      else dl = '<span class="rx-d neutro">= estável</span>';
      const mx = Math.max(Math.abs(i.v), Math.abs(a.v)) || 1;
      barra = `<div class="meu-cmp"><i style="width:${Math.abs(a.v) / mx * 100}%"></i><i class="at" style="width:${Math.abs(i.v) / mx * 100}%"></i></div>`;
    }
    return `<div class="rx2-tile meu-tile"><span title="${esc(i.rot)}">${esc(i.rot)}</span><b>${vazio ? '—' : esc(i.txt)}</b>${barra}<small>${a ? `${mesCurto(ant.mes)}: ${semDado(a) ? '—' : esc(a.txt)}` : ''}</small>${vazio ? '<small class="dica">sem dado no relatório</small>' : dl}${i.ating === null || i.ating === undefined ? '' : `<em class="rx-at" style="--c:${i.ating >= 1 ? '#1b8a5a' : i.ating >= .85 ? '#2a78d6' : '#c0362f'}">${fp(i.ating * 100, 0)} da meta</em>`}</div>`;
  }).join('') : '';

  const linkId = id => { const t = String(id || '').trim(); if (!t) return ''; return /^https?:\/\//i.test(t) ? `<a class="meu-link" href="${esc(t)}" target="_blank" rel="noopener noreferrer">${G.ic('send', '')}Abrir conversa</a>` : `<span class="meu-id">ID ${esc(t)}</span>`; };
  const textoLongo = (rot, t) => t ? (t.length > 220 ? `<details class="meu-txt"><summary><b>${rot}:</b> ${esc(t.slice(0, 200))}… <u>ver tudo</u></summary>${esc(t)}</details>` : `<p class="meu-txt"><b>${rot}:</b> ${esc(t)}</p>`) : '';
  const cartaoMon = m => `<article class="meu-mon" style="--c:${corNota(m.nota)}"><header><div><b>${dataBR(m.data)}</b><small>${esc(m.canal || 'Monitoria')}${m.tipo ? ' · avaliada por ' + esc(m.tipo.toLowerCase()) : ''}</small>${linkId(m.id)}</div><span class="meu-nota" style="--c:${corNota(m.nota)}">${fp(m.nota)}</span></header>
    ${m.falhas.length ? `<div class="meu-falhas"><small>Pontos sinalizados</small>${m.falhas.map(f => `<span title="${esc(f.pec)}"><i>${esc(f.pec)}</i>${esc(f.item)}</span>`).join('')}</div>` : '<p class="meu-ok">Nenhum ponto sinalizado nesta monitoria.</p>'}
    ${textoLongo('Pontos positivos', m.positivos)}${textoLongo('Pontos de melhoria', m.melhorias)}
    <footer>${m.feedbacks.length ? m.feedbacks.map(f => `<span class="tag bom">Feedback em ${dataBR(f.data)}${f.concorda ? ' · concordou: ' + esc(f.concorda) : ''}</span>`).join(' ') : '<span class="tag alerta">Feedback ainda não registrado</span>'}</footer></article>`;
  // pontos que mais se repetem nas monitorias (para o consultor saber onde focar)
  const rep = {}; mons.forEach(m => m.falhas.forEach(f => { const k = f.pec + '|' + f.item; (rep[k] = rep[k] || { ...f, n: 0 }).n++; }));
  const foco = Object.values(rep).sort((a, b) => b.n - a.n).slice(0, 5);

  // troféus do mês do relatório
  const tf = trofeus(atual, ant, mons.filter(m => String(m.data).startsWith(mesDes || mesQ)), eu.operacao);
  // pontos fortes: indicadores em Q1 e itens de monitoria sempre atendidos
  const fortesQ = atual ? atual.quartis.filter(q => q.q === 1 && q.rot !== 'Geral') : [];
  const atend = {}; mons.forEach(m => (m.atendidos || []).forEach(a => { const k = a.pec + '|' + a.item; (atend[k] = atend[k] || { ...a, n: 0 }).n++; }));
  const sinal = new Set(Object.keys(rep));
  const fortesI = Object.entries(atend).filter(([k, a]) => !sinal.has(k) && a.n >= 2).sort((a, b) => b[1].n - a[1].n).slice(0, 6).map(([, a]) => a);
  const melhorou = atual && ant ? atual.quartis.filter(q => { const a = ant.quartis.find(x => mesmoQ(x, q)); return a && q.q < a.q; }) : [];
  // evolução: até 6 meses
  const des6 = (des0.meses || []).slice(0, 6).reverse();
  const meses6 = [...new Set([...des6.map(x => x.mes), ...mons0.map(m => String(m.data).slice(0, 7))])].sort().slice(-6);
  const notaPorMes = meses6.map(k => media(mons0.filter(m => String(m.data).startsWith(k)).map(m => m.nota)));
  const qPorMes = meses6.map(k => { const x = des6.find(d => d.mes === k); const g = x && x.quartis.find(q => q.rot === 'Geral'); return g ? g.q : null; });
  const indEvo = (atual ? atual.ind : []).filter(i => typeof i.v === 'number' && !ehVolume(i) && !semDado(i)).slice(0, 6);
  const nq = notaPorMes.filter(v => v !== null), frase = nq.length >= 2 ? (nq[nq.length - 1] - nq[0] >= .5 ? `Sua nota de qualidade subiu ${fmt(nq[nq.length - 1] - nq[0], 1)} p.p. desde ${mesTxt(meses6[notaPorMes.findIndex(v => v !== null)])}. Continue assim!` : nq[nq.length - 1] - nq[0] <= -.5 ? `Sua nota de qualidade caiu ${fmt(nq[0] - nq[nq.length - 1], 1)} p.p. desde ${mesTxt(meses6[notaPorMes.findIndex(v => v !== null)])} — veja "Onde focar".` : 'Sua nota de qualidade está estável nos últimos meses.') : '';
  // treinamentos e convocações
  const cAt = ler('inovacao_treinamento_ativos_v1', []) || [], cAg = ler('inovacao_treinamento_agenda_v1', []) || [];
  const meuNome = norm(eu.nome), meuMat = String(eu.mat || '');
  const ehEu = r => (meuMat && String(r.matricula || r.mat || '') === meuMat) || norm(r.nome) === meuNome;
  const treinos = cAt.filter(ehEu).sort((a, b) => String(b.data).localeCompare(String(a.data))).slice(0, 12);
  const hojeD = new Date().toISOString().slice(0, 10);
  const agenda = cAg.filter(e => (e.dataFim || e.dataInicio || '') >= hojeD && e.status !== 'Cancelado' && (e.convocados || []).some(c => ehEu(typeof c === 'string' ? { nome: c } : c))).sort((a, b) => String(a.dataInicio).localeCompare(String(b.dataInicio))).slice(0, 6);
  // elogios dos avaliadores (6 meses)
  const vistosP = new Set(), elogios = mons0.filter(m => String(m.data).slice(0, 7) >= (meses6[0] || '')).map(m => ({ t: String(m.positivos || '').trim(), data: m.data, tipo: m.tipo })).filter(x => { const k = norm(x.t); if (x.t.length < 8 || /^(n[aã]o se aplica|na|n\/a|-)$/i.test(x.t) || vistosP.has(k)) return false; vistosP.add(k); return true; }).slice(0, 8);

  const primeiro = tit(eu.nome).split(' ')[0];
  const fbMes = monsMes.filter(m => m.feedbacks.length).length;
  raiz.innerHTML = seletor() + `
  <section class="rx2-hero meu-hero">
    <div class="rx2-hero-top"><div><small>Meu resultado</small><h1>Olá, ${esc(primeiro)}!</h1><p>${esc(tit(eu.nome))}${eu.operacao ? ' · ' + esc(eu.operacao) : ''}${eu.supervisor ? ' · supervisão ' + esc(tit(eu.supervisor.replace(/\s+-\s+.*$/, ''))) : ''}</p>
      <div class="meu-ref">${mesRef ? `Resultado de <b>${mesTxt(mesRef)}</b>${andamento ? ' · <span class="meu-and">mês em andamento</span>' : ''}` : 'Sem resultado importado ainda'}</div></div>
      ${atual || monsMes.length ? htmlTrofeus(tf, mesDes ? mesTxt(mesDes) : '') : ''}</div>
    <div class="rx2-hks meu-hks">
      <div class="rx2-hk"><span>Quartil geral</span><b>${qGeral ? 'Q' + qGeral.q : '—'}</b><small>${qGeral ? ['', 'entre os melhores', 'acima da média', 'abaixo da média', 'precisa de atenção'][qGeral.q] : 'sem quartil no mês'}</small>${qGeral ? setaQ(qGeral.q, qGeralAnt && qGeralAnt.q) : ''}</div>
      <div class="rx2-hk"><span>Nota de qualidade${mesQ && mesQ !== mesDes ? ' · ' + mesCurto(mesQ) : ''}</span><b>${fp(notaMes)}</b><small>${monsMes.length} monitoria(s)${mesQ && mesQ !== mesDes ? ` · ainda sem monitoria em ${mesCurto(mesDes)}` : ' no mês'}</small>${notaMes !== null && notaAnt !== null ? `<em class="meu-qd ${notaMes > notaAnt ? 'sobe' : notaMes < notaAnt ? 'desce' : ''}">${notaMes > notaAnt ? '▲' : notaMes < notaAnt ? '▼' : '='} ${fmt(Math.abs(notaMes - notaAnt), 1)} p.p. (${mesCurto(mesQAnt)}: ${fp(notaAnt)})</em>` : ''}</div>
      <div class="rx2-hk"><span>Feedbacks recebidos</span><b>${fbMes}<small style="font-size:15px;color:#a9bad0"> / ${monsMes.length}</small></b><small>das monitorias${mesQ ? ' de ' + mesCurto(mesQ) : ''}</small></div>
      <div class="rx2-hk"><span>Pontos sinalizados</span><b>${monsMes.reduce((a, m) => a + m.falhas.length, 0)}</b><small>nas monitorias${mesQ ? ' de ' + mesCurto(mesQ) : ''}</small></div>
    </div>
  </section>
  ${atual && atual.quartis.length > 1 ? `<section class="rx2-p rx2-full"><header><span class="icb">${G.ic('trophy')}</span><div><h2>Meus quartis</h2><p>Posição em cada indicador em ${mesTxt(atual.mes)} · você comparado com os consultores da sua operação (Q1 = 25% melhores, Q4 = precisa de atenção)${ant ? ' · seta: comparado com ' + mesTxt(ant.mes) : ''}</p></div></header><div class="meu-qs">${atual.quartis.map(q => { const qa = ant && ant.quartis.find(x => mesmoQ(x, q)); return `<div style="--c:${corQ(q.q)}" title="${esc(q.rot === 'Geral' ? 'Quartil geral: resume todos os indicadores' : 'Quartil de ' + nomeQ(q))}"><b>Q${q.q}</b><span>${esc(q.rot)}</span>${q.rot === 'Geral' || refLimpa(q) ? `<em class="meu-q-ref">${esc(q.rot === 'Geral' ? 'todos os indicadores' : refLimpa(q))}</em>` : ''}${q.pos ? `<em class="meu-q-pos">${q.pos}º de ${q.tot}</em>` : ''}${qa ? `<small class="${q.q < qa.q ? 'sobe' : q.q > qa.q ? 'desce' : ''}">${q.q < qa.q ? '▲' : q.q > qa.q ? '▼' : '='} era Q${qa.q}</small>` : ''}</div>`; }).join('')}</div></section>` : ''}
  <section class="rx2-p rx2-full"><header><span class="icb">${G.ic('chart')}</span><div><h2>Meus indicadores</h2><p>${atual ? `${mesTxt(atual.mes)}${ant ? ' × ' + mesTxt(ant.mes) : ''}${andamento ? ' · volumes do mês em andamento ainda vão crescer até o fechamento' : ''}` : 'Ainda não há relatório de desempenho com o seu nome'}</p></div>${ant ? `<span class="meu-leg"><i></i>${mesCurto(ant.mes)} <i class="at"></i>${mesCurto(atual.mes)}</span>` : ''}</header>${tiles ? `<div class="rx2-tiles meu-tiles">${tiles}</div>` : '<p class="rx-vazio">Sem indicadores no momento.</p>'}</section>
  ${meses6.length >= 2 ? `<section class="rx2-p rx2-full"><header><span class="icb">${G.ic('activity')}</span><div><h2>Minha evolução</h2><p>Últimos ${meses6.length} meses</p></div>${indEvo.length ? `<select id="meuEvoInd" class="meu-evo-sel" aria-label="Indicador"><option value="">Nota de qualidade</option>${indEvo.map((i, k) => `<option value="${k}">${esc(i.rot)}</option>`).join('')}</select>` : ''}</header>
    ${frase ? `<p class="meu-frase">${esc(frase)}</p>` : ''}
    <div class="meu-evo"><div id="meuEvoG" class="meu-evo-g"></div><div class="meu-evo-q"><small>Quartil geral</small>${meses6.map((k, i) => `<span><i style="--c:${qPorMes[i] ? corQ(qPorMes[i]) : '#c9d3df'}">${qPorMes[i] ? 'Q' + qPorMes[i] : '—'}</i><em>${mesCurto(k)}</em></span>`).join('')}</div></div></section>` : ''}
  ${fortesQ.length || fortesI.length || melhorou.length ? `<section class="rx2-p rx2-full"><header><span class="icb">${G.ic('star')}</span><div><h2>Meus pontos fortes</h2><p>O que você já faz muito bem — continue!</p></div></header><div class="meu-fortes">
    ${fortesQ.map(q => `<div class="mf q"><b>Q1</b><span><i>Indicador</i>${esc(nomeQ(q))}${q.pos ? ` <small>${q.pos}º de ${q.tot}</small>` : ''}</span></div>`).join('')}
    ${melhorou.filter(q => q.q !== 1).map(q => `<div class="mf up"><b>▲</b><span><i>Melhorou</i>${esc(nomeQ(q))} · agora Q${q.q}</span></div>`).join('')}
    ${fortesI.map(a => `<div class="mf ok"><b>✓</b><span><i>${esc(a.pec)}</i>${esc(a.item)} <small>atendido em ${a.n} monitoria(s)</small></span></div>`).join('')}</div></section>` : ''}
  ${foco.length ? `<section class="rx2-p rx2-full"><header><span class="icb">${G.ic('target')}</span><div><h2>Onde focar</h2><p>Pontos que mais apareceram nas suas monitorias de ${mesTxt(mesAntB)} e ${mesTxt(mesBase)}</p></div></header><div class="meu-foco">${foco.map(f => `<div><b>${f.n}×</b><span><i>${esc(f.pec)}</i>${esc(f.item)}</span></div>`).join('')}</div></section>` : ''}
  ${elogios.length ? `<section class="rx2-p rx2-full"><header><span class="icb">${G.ic('sparkles')}</span><div><h2>O que os avaliadores elogiam em você</h2><p>Pontos positivos das suas monitorias nos últimos meses</p></div></header><div class="meu-elogios">${elogios.map(e => `<blockquote><p>“${esc(e.t.length > 260 ? e.t.slice(0, 250) + '…' : e.t)}”</p><cite>${dataBR(e.data)}${e.tipo ? ' · ' + esc(e.tipo.toLowerCase()) : ''}</cite></blockquote>`).join('')}</div></section>` : ''}
  <section class="rx2-p rx2-full"><header><span class="icb">${G.ic('exam')}</span><div><h2>Meus treinamentos</h2><p>Reciclagens e treinamentos feitos e os próximos em que você foi convocado</p></div></header>
    ${agenda.length ? `<div class="meu-prox">${agenda.map(e => `<div><b>${dataBR(e.dataInicio)}${e.dataFim && e.dataFim !== e.dataInicio ? ' a ' + dataBR(e.dataFim) : ''}</b><span>${esc(e.titulo || e.tipo)}</span><small>${esc([e.tipo, e.modalidade, e.horario, e.local].filter(Boolean).join(' · '))}</small><em>próximo</em></div>`).join('')}</div>` : ''}
    ${treinos.length ? `<ul class="meu-trein">${treinos.map(r => `<li><b>${dataBR(r.data)}</b><span>${esc(r.tema || r.tipo || 'Treinamento')}<small>${esc([r.tipo, r.modalidade, r.carga ? r.carga + ' h' : '', r.instrutor ? 'com ' + tit(r.instrutor) : ''].filter(Boolean).join(' · '))}</small></span><i class="${/realiz|conclu/i.test(r.status || '') || /presente/i.test(r.presenca || '') ? 'ok' : ''}">${esc(r.status || r.presenca || 'registrado')}</i></li>`).join('')}</ul>` : agenda.length ? '' : '<p class="rx-vazio">Nenhum treinamento registrado ainda.</p>'}</section>
  <section class="rx2-p rx2-full"><header><span class="icb">${G.ic('headset')}</span><div><h2>Minhas monitorias</h2><p>${mons.length} em ${mesTxt(mesBase)}${mesAntB ? ' e ' + mesTxt(mesAntB) : ''} · as mais recentes primeiro</p></div></header>
    ${mons.length ? `<div class="meu-mons">${mons.slice(0, 30).map(cartaoMon).join('')}</div>` : '<p class="rx-vazio">Nenhuma monitoria registrada ainda.</p>'}</section>`;
  G.icones(raiz); ligarSeletor();
  // troféus: ao passar o mouse (ou tocar), a legenda conta o que é e como ganhar
  const tfm = raiz.querySelector('.tfm');
  if (tfm) { const leg = tfm.querySelector('.tfm-leg'), orig = leg.innerHTML;
    const mostra = b => { tfm.querySelectorAll('.tf').forEach(x => x.classList.toggle('sel', x === b)); leg.style.setProperty('--b', getComputedStyle(b).getPropertyValue('--b') || '#fff'); leg.innerHTML = `<span class="tfm-nome">${b.dataset.nome}</span><small class="${b.classList.contains('on') ? 'tfm-ok' : ''}">${b.dataset.sub}</small>`; };
    const volta = () => { tfm.querySelectorAll('.tf.sel').forEach(x => x.classList.remove('sel')); leg.innerHTML = orig; leg.style.removeProperty('--b'); };
    tfm.querySelectorAll('.tf').forEach(b => { b.addEventListener('mouseenter', () => mostra(b)); b.addEventListener('focus', () => mostra(b)); b.addEventListener('click', () => mostra(b)); b.addEventListener('mouseleave', volta); b.addEventListener('blur', volta); }); }
  // gráfico da evolução (nota de qualidade ou o indicador escolhido)
  const gEl = document.getElementById('meuEvoG');
  if (gEl && window.DB) {
    const piso = vs => { const v = vs.filter(x => x !== null && isFinite(x)); if (!v.length) return 0; const mn = Math.min(...v), mx = Math.max(...v), folga = Math.max((mx - mn) * .6, Math.abs(mx) * .08); return Math.max(0, mn - folga); };
    const desenhar = () => { const k = (document.getElementById('meuEvoInd') || {}).value;
      if (k === '' || k === undefined) { DB.linhasCat(gEl, meses6.map(mesCurto), [{ nome: 'Nota de qualidade', cor: 'var(--g-atual)', valores: notaPorMes }], { altura: 200, rotFora: true, min: piso(notaPorMes), fmt: v => fmt(v, 1) + '%', curto: v => fmt(v, 1) }); return; }
      const ind = indEvo[+k], pctI = ind.tipo === 'pct' || /%$/.test(String(ind.txt));
      const vals = meses6.map(m => { const x = des6.find(d => d.mes === m); const i = x && x.ind.find(y => y.rot === ind.rot); return i && typeof i.v === 'number' && !semDado(i) ? (pctI ? i.v * 100 : i.v) : null; });
      DB.linhasCat(gEl, meses6.map(mesCurto), [{ nome: ind.rot, cor: 'var(--g-atual)', valores: vals }], { altura: 200, rotFora: true, min: piso(vals), fmt: v => pctI ? fmt(v, 1) + '%' : fmt(v, 1), curto: v => pctI ? fmt(v, 1) : fmt(v, v >= 100 ? 0 : 1) }); };
    const sel = document.getElementById('meuEvoInd'); if (sel) sel.onchange = desenhar; desenhar();
  }
}

document.addEventListener('aba-aberta', e => { if (e.detail === 'meu') render(); });
window.addEventListener('dados-atualizados', () => { if (document.getElementById('aba-meu').classList.contains('ativo')) render(); });
if (document.getElementById('aba-meu').classList.contains('ativo')) render();
})();
