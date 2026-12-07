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
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mesTxt = m => m ? `${MESES[+m.slice(5, 7) - 1]}/${m.slice(0, 4)}` : '';
const mesCurto = m => m ? `${MESES[+m.slice(5, 7) - 1].slice(0, 3)}/${m.slice(2, 4)}` : '';
const tit = s => String(s || '').toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase()).replace(/\b(De|Da|Do|Dos|Das|E)\b/g, x => x.toLowerCase());
const fp = (v, d = 1) => v === null || v === undefined || !isFinite(v) ? '—' : fmt(v, d) + '%';
const corNota = n => n === null || n === undefined ? '#8a96a8' : n >= 95 ? '#1b8a5a' : n >= 85 ? '#2a78d6' : n >= 70 ? '#b26b00' : '#c0362f';
const corQ = q => ['#8a96a8', '#0f9d58', '#7cb342', '#f2a900', '#d32f2f'][q] || '#8a96a8';
const media = xs => { const v = xs.filter(x => x !== null && x !== undefined && isFinite(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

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
  return `<div class="cartao meu-sel"><span class="meu-sel-t">Ver como o consultor</span><div class="auto meu-auto" id="meuAuto">${G.ic('search', '')}<input id="meuAlvo" placeholder="Digite o nome, matrícula ou login do consultor…" autocomplete="off" spellcheck="false" value="${esc(alvo)}"><ul class="auto-lista" hidden></ul></div><small>Esta é exatamente a tela que o consultor enxerga: só o resultado individual dele.</small></div>`;
}
// mesma busca do "Buscar consultor": nome, matrícula, supervisor e situação de cada consultor do BD
function ligarSeletor() {
  const inp = document.getElementById('meuAlvo'); if (!inp) return;
  const ul = document.querySelector('#meuAuto ul'), q0 = ler('inovacao_treinamento_quadro_v1', {}) || {};
  const todos = (q0.itens || []).concat(q0.saidas || []).filter((c, i, a) => c && c.nome && a.findIndex(x => (x.mat || x.nome) === (c.mat || c.nome)) === i);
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
  const mesRef = atual ? atual.mes : (mons[0] ? String(mons[0].data).slice(0, 7) : '');
  const monsMes = mons.filter(m => String(m.data).startsWith(mesRef)), notaMes = media(monsMes.map(m => m.nota));
  const qGeral = atual ? (atual.quartis.find(q => q.rot === 'Geral') || null) : null;

  const tiles = atual ? atual.ind.map(i => {
    const a = ant ? ant.ind.find(x => x.rot === i.rot) : null; let dl = '';
    if (a && typeof a.v === 'number' && typeof i.v === 'number') {
      const d = i.tipo === 'pct' ? (i.v - a.v) * 100 : a.v ? (i.v - a.v) / Math.abs(a.v) * 100 : null;
      if (d !== null && Math.abs(d) >= .05) { const neg = i.sentido === -1 || /abs|tma|pausa|cancel/i.test(i.rot); const bom = neg ? d < 0 : d > 0; dl = `<span class="rx-d ${bom ? 'sobe' : 'desce'}">${d > 0 ? '▲' : '▼'} ${fmt(Math.abs(d), 1)}${i.tipo === 'pct' ? ' p.p.' : '%'}</span>`; }
    }
    return `<div class="rx2-tile"><span>${esc(i.rot)}</span><b>${esc(i.txt)}</b><small>${a ? 'mês anterior ' + esc(a.txt) + ' ' : ''}${dl}</small>${i.ating === null || i.ating === undefined ? '' : `<em class="rx-at" style="--c:${i.ating >= 1 ? '#1b8a5a' : i.ating >= .85 ? '#2a78d6' : '#c0362f'}">${fp(i.ating * 100, 0)} da meta</em>`}</div>`;
  }).join('') : '';

  // evolução: os principais indicadores nos últimos meses
  const ult = des.meses.slice(0, 6).reverse();
  const rots = [...new Set(ult.flatMap(m => m.ind.map(i => i.rot)))].slice(0, 8);
  const evo = ult.length > 1 ? `<div class="tabela-wrap"><table class="tabela meu-evo"><thead><tr><th>Indicador</th>${ult.map(m => `<th class="dir">${mesCurto(m.mes)}</th>`).join('')}</tr></thead><tbody>
    <tr><td><b>Quartil geral</b></td>${ult.map(m => { const q = m.quartis.find(x => x.rot === 'Geral'); return `<td class="dir">${q ? `<span class="meu-q" style="--c:${corQ(q.q)}">Q${q.q}</span>` : '—'}</td>`; }).join('')}</tr>
    ${rots.map(r => `<tr><td>${esc(r)}</td>${ult.map(m => { const i = m.ind.find(x => x.rot === r); return `<td class="dir">${i ? esc(i.txt) : '—'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>` : '';

  const cartaoMon = m => `<article class="meu-mon"><header><div><b>${dataBR(m.data)}</b><small>${esc(m.canal || 'Monitoria')}${m.tipo ? ' · avaliada por ' + esc(m.tipo.toLowerCase()) : ''}${m.id ? ' · ID ' + esc(String(m.id)) : ''}</small></div><span class="meu-nota" style="--c:${corNota(m.nota)}">${fp(m.nota)}</span></header>
    ${m.falhas.length ? `<div class="meu-falhas"><small>Pontos sinalizados</small>${m.falhas.map(f => `<span title="${esc(f.pec)}"><i>${esc(f.pec)}</i>${esc(f.item)}</span>`).join('')}</div>` : '<p class="meu-ok">Nenhum ponto sinalizado nesta monitoria.</p>'}
    ${m.positivos ? `<p class="meu-txt"><b>Pontos positivos:</b> ${esc(m.positivos)}</p>` : ''}${m.melhorias ? `<p class="meu-txt"><b>Pontos de melhoria:</b> ${esc(m.melhorias)}</p>` : ''}
    <footer>${m.feedbacks.length ? m.feedbacks.map(f => `<span class="tag bom">Feedback em ${dataBR(f.data)}${f.concorda ? ' · concordou: ' + esc(f.concorda) : ''}</span>`).join(' ') : '<span class="tag alerta">Feedback ainda não registrado</span>'}</footer></article>`;

  const primeiro = tit(eu.nome).split(' ')[0];
  raiz.innerHTML = seletor() + `
  <section class="rx2-hero meu-hero">
    <div class="rx2-hero-top"><div><small>Meu resultado</small><h1>Olá, ${esc(primeiro)}!</h1><p>${esc(tit(eu.nome))}${eu.operacao ? ' · ' + esc(eu.operacao) : ''}${eu.supervisor ? ' · supervisão ' + esc(tit(eu.supervisor.replace(/\s+-\s+.*$/, ''))) : ''}</p></div>
      <div class="meu-ref">${mesRef ? `Resultado de <b>${mesTxt(mesRef)}</b>` : 'Sem resultado importado ainda'}</div></div>
    <div class="rx2-hks meu-hks">
      <div class="rx2-hk"><span>Quartil geral</span><b>${qGeral ? 'Q' + qGeral.q : '—'}</b><small>${qGeral ? ['', 'entre os melhores', 'acima da média', 'abaixo da média', 'precisa de atenção'][qGeral.q] : 'sem quartil no mês'}</small></div>
      <div class="rx2-hk"><span>Nota de qualidade</span><b>${fp(notaMes)}</b><small>${monsMes.length} monitoria(s) no mês</small></div>
      <div class="rx2-hk"><span>Feedbacks recebidos</span><b>${monsMes.filter(m => m.feedbacks.length).length}<small style="font-size:15px;color:#a9bad0"> / ${monsMes.length}</small></b><small>das monitorias do mês</small></div>
      <div class="rx2-hk"><span>Pontos sinalizados</span><b>${monsMes.reduce((a, m) => a + m.falhas.length, 0)}</b><small>nas monitorias do mês</small></div>
    </div>
  </section>
  ${atual && atual.quartis.length > 1 ? `<section class="rx2-p rx2-full"><header><span class="icb">${G.ic('trophy')}</span><div><h2>Meus quartis</h2><p>Posição em cada indicador (Q1 = melhores, Q4 = precisa de atenção)</p></div></header><div class="meu-qs">${atual.quartis.map(q => `<div style="--c:${corQ(q.q)}"><b>Q${q.q}</b><span>${esc(q.rot)}</span></div>`).join('')}</div></section>` : ''}
  <section class="rx2-p rx2-full"><header><span class="icb">${G.ic('chart')}</span><div><h2>Meus indicadores</h2><p>${atual ? `${mesTxt(atual.mes)} · comparação com o mês anterior` : 'Ainda não há relatório de desempenho com o seu nome'}</p></div></header>${tiles ? `<div class="rx2-tiles">${tiles}</div>` : '<p class="rx-vazio">Sem indicadores no momento.</p>'}</section>
  ${evo ? `<section class="rx2-p rx2-full"><header><span class="icb">${G.ic('activity')}</span><div><h2>Minha evolução</h2><p>Mês atual e anterior</p></div></header>${evo}</section>` : ''}
  <section class="rx2-p rx2-full"><header><span class="icb">${G.ic('headset')}</span><div><h2>Minhas monitorias</h2><p>${mons.length} em ${mesTxt(mesBase)}${mesAntB ? ' e ' + mesTxt(mesAntB) : ''} · as mais recentes primeiro</p></div></header>
    ${mons.length ? `<div class="meu-mons">${mons.slice(0, 30).map(cartaoMon).join('')}</div>` : '<p class="rx-vazio">Nenhuma monitoria registrada ainda.</p>'}</section>`;
  G.icones(raiz); ligarSeletor();
}

document.addEventListener('aba-aberta', e => { if (e.detail === 'meu') render(); });
window.addEventListener('dados-atualizados', () => { if (document.getElementById('aba-meu').classList.contains('ativo')) render(); });
if (document.getElementById('aba-meu').classList.contains('ativo')) render();
})();
