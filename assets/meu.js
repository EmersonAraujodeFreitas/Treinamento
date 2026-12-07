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

  const primeiro = tit(eu.nome).split(' ')[0];
  const fbMes = monsMes.filter(m => m.feedbacks.length).length;
  raiz.innerHTML = seletor() + `
  <section class="rx2-hero meu-hero">
    <div class="rx2-hero-top"><div><small>Meu resultado</small><h1>Olá, ${esc(primeiro)}!</h1><p>${esc(tit(eu.nome))}${eu.operacao ? ' · ' + esc(eu.operacao) : ''}${eu.supervisor ? ' · supervisão ' + esc(tit(eu.supervisor.replace(/\s+-\s+.*$/, ''))) : ''}</p></div>
      <div class="meu-ref">${mesRef ? `Resultado de <b>${mesTxt(mesRef)}</b>${andamento ? ' · <span class="meu-and">mês em andamento</span>' : ''}` : 'Sem resultado importado ainda'}</div></div>
    <div class="rx2-hks meu-hks">
      <div class="rx2-hk"><span>Quartil geral</span><b>${qGeral ? 'Q' + qGeral.q : '—'}</b><small>${qGeral ? ['', 'entre os melhores', 'acima da média', 'abaixo da média', 'precisa de atenção'][qGeral.q] : 'sem quartil no mês'}</small>${qGeral ? setaQ(qGeral.q, qGeralAnt && qGeralAnt.q) : ''}</div>
      <div class="rx2-hk"><span>Nota de qualidade${mesQ && mesQ !== mesDes ? ' · ' + mesCurto(mesQ) : ''}</span><b>${fp(notaMes)}</b><small>${monsMes.length} monitoria(s)${mesQ && mesQ !== mesDes ? ` · ainda sem monitoria em ${mesCurto(mesDes)}` : ' no mês'}</small>${notaMes !== null && notaAnt !== null ? `<em class="meu-qd ${notaMes > notaAnt ? 'sobe' : notaMes < notaAnt ? 'desce' : ''}">${notaMes > notaAnt ? '▲' : notaMes < notaAnt ? '▼' : '='} ${fmt(Math.abs(notaMes - notaAnt), 1)} p.p. (${mesCurto(mesQAnt)}: ${fp(notaAnt)})</em>` : ''}</div>
      <div class="rx2-hk"><span>Feedbacks recebidos</span><b>${fbMes}<small style="font-size:15px;color:#a9bad0"> / ${monsMes.length}</small></b><small>das monitorias${mesQ ? ' de ' + mesCurto(mesQ) : ''}</small></div>
      <div class="rx2-hk"><span>Pontos sinalizados</span><b>${monsMes.reduce((a, m) => a + m.falhas.length, 0)}</b><small>nas monitorias${mesQ ? ' de ' + mesCurto(mesQ) : ''}</small></div>
    </div>
  </section>
  ${atual && atual.quartis.length > 1 ? `<section class="rx2-p rx2-full"><header><span class="icb">${G.ic('trophy')}</span><div><h2>Meus quartis</h2><p>Posição em cada indicador em ${mesTxt(atual.mes)} (Q1 = melhores, Q4 = precisa de atenção)${ant ? ' · comparado com ' + mesTxt(ant.mes) : ''}</p></div></header><div class="meu-qs">${atual.quartis.map(q => { const qa = ant && ant.quartis.find(x => x.rot === q.rot); return `<div style="--c:${corQ(q.q)}"><b>Q${q.q}</b><span>${esc(q.rot)}</span>${qa ? `<small class="${q.q < qa.q ? 'sobe' : q.q > qa.q ? 'desce' : ''}">${q.q < qa.q ? '▲' : q.q > qa.q ? '▼' : '='} era Q${qa.q}</small>` : ''}</div>`; }).join('')}</div></section>` : ''}
  <section class="rx2-p rx2-full"><header><span class="icb">${G.ic('chart')}</span><div><h2>Meus indicadores</h2><p>${atual ? `${mesTxt(atual.mes)}${ant ? ' × ' + mesTxt(ant.mes) : ''}${andamento ? ' · volumes do mês em andamento ainda vão crescer até o fechamento' : ''}` : 'Ainda não há relatório de desempenho com o seu nome'}</p></div>${ant ? `<span class="meu-leg"><i></i>${mesCurto(ant.mes)} <i class="at"></i>${mesCurto(atual.mes)}</span>` : ''}</header>${tiles ? `<div class="rx2-tiles meu-tiles">${tiles}</div>` : '<p class="rx-vazio">Sem indicadores no momento.</p>'}</section>
  ${foco.length ? `<section class="rx2-p rx2-full"><header><span class="icb">${G.ic('target')}</span><div><h2>Onde focar</h2><p>Pontos que mais apareceram nas suas monitorias de ${mesTxt(mesAntB)} e ${mesTxt(mesBase)}</p></div></header><div class="meu-foco">${foco.map(f => `<div><b>${f.n}×</b><span><i>${esc(f.pec)}</i>${esc(f.item)}</span></div>`).join('')}</div></section>` : ''}
  <section class="rx2-p rx2-full"><header><span class="icb">${G.ic('headset')}</span><div><h2>Minhas monitorias</h2><p>${mons.length} em ${mesTxt(mesBase)}${mesAntB ? ' e ' + mesTxt(mesAntB) : ''} · as mais recentes primeiro</p></div></header>
    ${mons.length ? `<div class="meu-mons">${mons.slice(0, 30).map(cartaoMon).join('')}</div>` : '<p class="rx-vazio">Nenhuma monitoria registrada ainda.</p>'}</section>`;
  G.icones(raiz); ligarSeletor();
}

document.addEventListener('aba-aberta', e => { if (e.detail === 'meu') render(); });
window.addEventListener('dados-atualizados', () => { if (document.getElementById('aba-meu').classList.contains('ativo')) render(); });
if (document.getElementById('aba-meu').classList.contains('ativo')) render();
})();
