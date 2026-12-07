/* =========================================================
   Painel de Controle · Plano de ação (guia Gerente)
   O site sugere ações a partir dos números do mês (desempenho,
   qualidade, feedback, cobertura e auditoria da IA) e o gerente
   adota as que quiser, define responsável, prazo e acompanha o status.
   ========================================================= */
(function () {
'use strict';
const A = window.APP;
const { esc, uid, fmt, hoje, dataBR, ler, gravar, toast } = A;
const raiz = document.getElementById('planoRaiz');
if (!raiz) return;
const KEY = 'inovacao_treinamento_acoes_v1';
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mesTxt = m => m ? `${MESES[+m.slice(5, 7) - 1]}/${m.slice(0, 4)}` : '';
const fp = (v, d = 1) => v === null || v === undefined || !isFinite(v) ? '—' : fmt(v, d) + '%';
const tit = s => String(s || '').toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase()).replace(/\b(De|Da|Do|Dos|Das|E)\b/g, x => x.toLowerCase());
const STATUS = ['Não iniciada', 'Em andamento', 'Concluída', 'Cancelada'];
const est = { mes: '' };
let cache = {};
window.addEventListener('dados-atualizados', () => { cache = {}; });
const acoes = () => (ler(KEY, []) || []).filter(r => r && r.id && r.tipo !== 'coord'); // os planos da coordenação têm tela própria
const podeEditar = () => !window.NUVEM || !NUVEM.ativo || !NUVEM.ativo() || ['Gerência', 'Administrador'].includes((NUVEM.usuario() || {}).perfil);
const somaDias = (d, n) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };

/* ---------- sugestões a partir dos números do mês ---------- */
function sugestoes(mes) {
  if (cache[mes]) return cache[mes];
  const S = [], add = (chave, prio, tema, titulo, porque, acao, resp) => S.push({ chave: mes + '|' + chave, prio, tema, titulo, porque, acao, resp });
  const DSr = window.DES_SERIE ? DES_SERIE(mes) : null, MS = window.MON_SERIE ? MON_SERIE(mes) : null, MR = window.MON_RESUMO ? MON_RESUMO(mes) : null, k = MR && MR.kpi, IA = window.IA_RESUMO ? IA_RESUMO(mes) : null;
  const opNome = o => o === 'Admissão' ? 'Captação' : o === 'Serviços' ? 'Permanência' : o, iesNome = i => i === 'UJ' ? 'Unijorge' : i;
  // desempenho por operação × IES
  Object.entries((DSr && DSr.ops) || {}).forEach(([op, o]) => {
    Object.entries(o.segs || {}).forEach(([ies, sg]) => {
      const c = sg.cur, a = sg.ant, seg = `${opNome(op)} ${iesNome(ies)}`; if (!c) return;
      if (c.q4 !== null && c.q4 > .25) add(`q4|${op}|${ies}`, c.q4 > .35 ? 'alta' : 'media', 'Desempenho', `Reduzir a concentração em Q4 em ${seg}`, `${fp(c.q4 * 100, 0)} dos consultores estão no Q4${a && a.q4 !== null ? ` (mês anterior ${fp(a.q4 * 100, 0)})` : ''}.`, 'Reciclagem em grupo nos indicadores que mais levam ao Q4 e acompanhamento semanal individual dos consultores em Q4 pela supervisão.', 'Supervisão + Treinamento');
      if (c.abs !== null && c.abs > .08) add(`abs|${op}|${ies}`, c.abs > .12 ? 'alta' : 'media', 'Desempenho', `Baixar o absenteísmo em ${seg}`, `ABS de ${fp(c.abs * 100)}${a && a.abs !== null ? ` (mês anterior ${fp(a.abs * 100)})` : ''}.`, 'Conversa de alinhamento com quem tem faltas recorrentes, acompanhamento dos atestados e reconhecimento da presença.', 'Supervisão');
      if (c.csat !== null && a && a.csat !== null && (c.csat - a.csat) < -0.03) add(`csat|${op}|${ies}`, 'media', 'Desempenho', `Recuperar o C-SAT em ${seg}`, `C-SAT caiu de ${fp(a.csat * 100)} para ${fp(c.csat * 100)}.`, 'Escuta das ligações com nota baixa de C-SAT e feedback focado em cordialidade e resolução no primeiro contato.', 'Qualidade + Supervisão');
      if (op === 'Admissão' && c.cham && a && a.cham && c.matr !== null && a.matr !== null) { const cv = c.matr / c.cham, ca = a.matr / a.cham; if (ca && cv < ca * .9) add(`conv|${ies}`, 'alta', 'Oportunidade', `Recuperar a conversão em ${seg}`, `Matrículas ÷ chamadas caiu de ${fp(ca * 100)} para ${fp(cv * 100)}.`, 'Revisar a abordagem de oferta e o script de fechamento; monitorias focadas no PEC Negócio com os consultores de menor conversão.', 'Coordenação + Qualidade'); }
      if (op === 'Serviços' && c.rev !== null && c.canc !== null && a && a.rev !== null && a.canc !== null) { const tx = (c.rev + c.canc) ? c.rev / (c.rev + c.canc) : null, ta = (a.rev + a.canc) ? a.rev / (a.rev + a.canc) : null; if (tx !== null && ta !== null && tx < ta - .03) add(`rev|${ies}`, 'alta', 'Oportunidade', `Recuperar a taxa de reversão em ${seg}`, `Taxa de reversão caiu de ${fp(ta * 100)} para ${fp(tx * 100)}.`, 'Treinamento de argumentação de retenção e compartilhamento das melhores ligações revertidas.', 'Treinamento + Supervisão'); }
    });
  });
  // qualidade
  if (k) {
    if (k.nota !== null && k.nota < (k.metaNota || 85)) add('nota', k.nota < 75 ? 'alta' : 'media', 'Qualidade', 'Elevar a nota de qualidade', `Nota média ${fp(k.nota)} (meta ${fp(k.metaNota || 85, 0)}).`, `Calibração entre supervisores e monitores e feedback focado no PEC ${k.pecs[0] ? k.pecs[0].pec : 'mais sinalizado'}.`, 'Qualidade');
    if (k.pecs[0]) add('pec', 'media', 'Qualidade', `Atacar o maior ofensor: PEC ${k.pecs[0].pec}`, `${k.pecs[0].oc} ocorrência(s) em ${k.pecs[0].mons} monitoria(s) no mês.`, 'Pílula de treinamento sobre os itens do PEC e reforço nas monitorias da semana seguinte.', 'Treinamento + Qualidade');
    if (k.total && k.fb.com / k.total < .8) add('fb', 'media', 'Qualidade', 'Fechar as devolutivas de monitoria', `${fp(k.fb.com / k.total * 100, 0)} das monitorias com feedback; ${k.fb.pend} pendente(s).`, 'Agenda fixa de feedback na semana e cobrança das devolutivas pendentes por supervisor.', 'Supervisão');
    if (k.ativos && k.cobertos / k.ativos < .9) add('cob', 'media', 'Qualidade', 'Monitorar quem ficou sem monitoria', `${k.semMon} consultor(es) ativo(s) sem monitoria no mês.`, 'Distribuir os consultores sem monitoria entre monitores e supervisores com prazo na semana.', 'Qualidade');
    if (k.geral.meta && k.geral.feitas / k.geral.meta < .85) add('meta', 'alta', 'Qualidade', 'Bater a meta de monitorias', `${fmt(k.geral.feitas, 0)} de ${fmt(k.geral.meta, 0)} (${fp(k.geral.feitas / k.geral.meta * 100, 0)} da meta).`, 'Acompanhamento diário do ritmo de monitorias por avaliador.', 'Qualidade + Supervisão');
  }
  // auditoria da IA
  if (IA && IA.n) {
    if (IA.gap !== null && IA.gap < -10) add('ia-gap', 'media', 'Qualidade', 'Calibrar a avaliação humana com a IA', `A IA dá ${fmt(Math.abs(IA.gap), 1)} p.p. a menos que as monitorias humanas dos mesmos consultores.`, 'Sessão de calibração usando as ligações auditadas pela IA com maior diferença.', 'Qualidade');
    if (IA.itens[0] && IA.itens[0].ia > .3) add('ia-item', 'media', 'Qualidade', `Tratar o item mais apontado pela IA: ${IA.itens[0].item}`, `Apontado em ${fp(IA.itens[0].ia * 100, 0)} das ligações auditadas pela IA.`, 'Roteiro de boas práticas para o item e acompanhamento nas próximas auditorias.', 'Treinamento + Qualidade');
  }
  // equipe com pior resultado (desempenho + qualidade)
  const ps = ((DSr && DSr.porSup) || []).filter(x => x.n >= 3 && x.q4 !== null).sort((a, b) => b.q4 - a.q4);
  if (ps[0] && ps[0].q4 > .3) add('sup|' + ps[0].k, 'alta', 'Desempenho', `Acompanhamento da equipe de ${tit(ps[0].k)}`, `${fp(ps[0].q4 * 100, 0)} da equipe no Q4${ps[0].abs !== null ? ` · ABS ${fp(ps[0].abs * 100)}` : ''}.`, 'Plano individual com a supervisora: metas semanais por consultor e checkpoint com a coordenação.', 'Coordenação');
  const ordem = { alta: 0, media: 1, baixa: 2 };
  return (cache[mes] = S.sort((a, b) => ordem[a.prio] - ordem[b.prio]));
}

function render() {
  const meses = [...new Set([...(window.MON_MESES ? MON_MESES() : []), ...(window.DES_MESES ? DES_MESES() : [])])].filter(m => /^\d{4}-\d{2}$/.test(m)).sort().reverse();
  if (!meses.length) meses.push(hoje().slice(0, 7));
  if (!est.mes || !meses.includes(est.mes)) est.mes = meses[0];
  const ed = podeEditar(), sug = sugestoes(est.mes), lista = acoes(), adotadas = new Set(lista.map(r => r.chave).filter(Boolean));
  const h = hoje(), atrasada = r => r.prazo && r.prazo < h && !['Concluída', 'Cancelada'].includes(r.status);
  const ativas = lista.filter(r => r.status !== 'Cancelada');
  const kp = [['Ações no plano', ativas.length, 'var(--marca-escura)'], ['Em andamento', ativas.filter(r => r.status === 'Em andamento').length, '#2a78d6'], ['Atrasadas', ativas.filter(atrasada).length, '#c0362f'], ['Concluídas', ativas.filter(r => r.status === 'Concluída').length, '#1b8a5a']];
  const ord = (a, b) => (atrasada(b) - atrasada(a)) || STATUS.indexOf(a.status) - STATUS.indexOf(b.status) || String(a.prazo || '9').localeCompare(String(b.prazo || '9'));
  raiz.innerHTML = `
  <div class="cab-pagina"><div><h1>Plano de ação</h1><p class="sub">Sugestões a partir dos números do mês e o acompanhamento das ações adotadas</p></div>
    <div class="cab-acoes"><label class="mini">Mês das sugestões <select id="plMes">${meses.map(m => `<option value="${m}"${m === est.mes ? ' selected' : ''}>${mesTxt(m)}</option>`).join('')}</select></label>${ed ? `<button type="button" class="btn btn-sec" id="plNova">${G.ic('plus')}Nova ação</button>` : ''}</div></div>
  <div class="pl-ks">${kp.map(([r, v, c]) => `<div style="--c:${c}"><b>${v}</b><span>${r}</span></div>`).join('')}</div>
  <article class="cartao"><header class="cab-card"><span class="icb">${G.ic('sparkles')}</span><div><h2>Sugestões para ${mesTxt(est.mes)} (${sug.length})</h2><p>Geradas pelos resultados de desempenho, qualidade, feedback, cobertura e auditoria da IA · ${ed ? 'adote as que fizerem sentido' : 'somente consulta'}</p></div></header>
    ${sug.length ? `<div class="pl-sug">${sug.map(x => `<div class="pl-s ${x.prio}"><div class="pl-s-cab"><span class="pl-prio">${x.prio === 'alta' ? 'Prioridade alta' : 'Prioridade média'}</span><span class="pl-tema">${esc(x.tema)}</span></div><b>${esc(x.titulo)}</b><p class="pl-porque">${esc(x.porque)}</p><p class="pl-acao"><span>Ação sugerida:</span> ${esc(x.acao)}</p><div class="pl-s-pe"><small>Responsável sugerido: ${esc(x.resp)}</small>${adotadas.has(x.chave) ? '<span class="tag bom">No plano</span>' : ed ? `<button type="button" class="btn btn-pri btn-mini" data-adotar="${esc(x.chave)}">${G.ic('plus')}Adotar</button>` : ''}</div></div>`).join('')}</div>` : '<p class="rx-vazio">Nenhum resultado fora do esperado neste mês. Bom sinal!</p>'}
  </article>
  <article class="cartao"><header class="cab-card"><span class="icb">${G.ic('target')}</span><div><h2>Ações do plano</h2><p>${ed ? 'Defina responsável, prazo e status; as alterações salvam sozinhas' : 'Acompanhamento das ações'}</p></div></header>
    ${lista.length ? `<div class="tabela-wrap"><table class="tabela pl-tab"><thead><tr><th>Ação</th><th>Responsável</th><th>Prazo</th><th>Status</th><th>Observação</th>${ed ? '<th></th>' : ''}</tr></thead><tbody>
      ${lista.slice().sort(ord).map(r => `<tr class="${atrasada(r) ? 'pl-atr' : ''}${r.status === 'Concluída' ? ' pl-ok' : ''}" data-id="${r.id}"><td><b>${esc(r.titulo)}</b><small>${esc(r.acao || '')}</small><small class="pl-orig">${esc(r.tema || 'Manual')}${r.mes ? ' · ' + mesTxt(r.mes) : ''}${r.porque ? ' · ' + esc(r.porque) : ''}</small></td>
        <td>${ed ? `<input data-c="resp" value="${esc(r.resp || '')}" maxlength="80">` : esc(r.resp || '—')}</td>
        <td>${ed ? `<input type="date" data-c="prazo" value="${esc(r.prazo || '')}">` : (r.prazo ? dataBR(r.prazo) : '—')}${atrasada(r) ? '<small class="ruim">atrasada</small>' : ''}</td>
        <td>${ed ? `<select data-c="status">${STATUS.map(x => `<option${x === r.status ? ' selected' : ''}>${x}</option>`).join('')}</select>` : esc(r.status)}</td>
        <td>${ed ? `<input data-c="obs" value="${esc(r.obs || '')}" maxlength="200" placeholder="Andamento, resultado…">` : esc(r.obs || '—')}</td>
        ${ed ? `<td><button type="button" class="btn-icone" data-tira="${r.id}" title="Cancelar ação">${G.ic('trash')}</button></td>` : ''}</tr>`).join('')}</tbody></table></div>` : '<p class="rx-vazio">Nenhuma ação no plano ainda. Adote uma sugestão ou crie uma nova ação.</p>'}
  </article>`;
  G.icones(raiz);
  const salvar = (l, msg) => { gravar(KEY, l); if (msg) toast(msg); };
  document.getElementById('plMes').onchange = e => { est.mes = e.target.value; render(); };
  raiz.querySelectorAll('[data-adotar]').forEach(b => b.onclick = () => {
    const x = sug.find(s => s.chave === b.dataset.adotar); if (!x) return;
    const agora = new Date().toISOString(), l = acoes();
    l.push({ id: uid(), chave: x.chave, mes: est.mes, tema: x.tema, titulo: x.titulo, porque: x.porque, acao: x.acao, resp: x.resp, prazo: somaDias(hoje(), 30), status: 'Não iniciada', obs: '', criadoEm: agora, atualizadoEm: agora });
    salvar(l, 'Ação adotada no plano.'); render();
  });
  const nova = document.getElementById('plNova');
  if (nova) nova.onclick = () => { const t = prompt('Qual é a ação?'); if (!t || !t.trim()) return; const agora = new Date().toISOString(), l = acoes(); l.push({ id: uid(), chave: '', mes: est.mes, tema: 'Manual', titulo: t.trim().slice(0, 160), acao: '', resp: '', prazo: somaDias(hoje(), 30), status: 'Não iniciada', obs: '', criadoEm: agora, atualizadoEm: agora }); salvar(l, 'Ação criada.'); render(); };
  raiz.querySelectorAll('tr[data-id] [data-c]').forEach(inp => inp.onchange = () => {
    const id = inp.closest('tr').dataset.id, l = acoes(), r = l.find(x => x.id === id); if (!r) return;
    r[inp.dataset.c] = inp.value; r.atualizadoEm = new Date().toISOString(); salvar(l); if (inp.dataset.c !== 'obs' && inp.dataset.c !== 'resp') render();
  });
  raiz.querySelectorAll('[data-tira]').forEach(b => b.onclick = () => { const l = acoes(), r = l.find(x => x.id === b.dataset.tira); if (!r) return; r.status = 'Cancelada'; r.atualizadoEm = new Date().toISOString(); salvar(l, 'Ação cancelada.'); render(); });
}

// o plano aparece no fim do Resultado gerencial, só na seção Gerente
const noGerente = () => document.body.dataset.secao === 'gerente' && document.getElementById('aba-resumo').classList.contains('ativo') && (!window.NUVEM || !NUVEM.ativo || !NUVEM.ativo() || NUVEM.pode('plano'));
const talvez = () => { const ok = noGerente(); document.getElementById('planoBloco').hidden = !ok; if (ok) render(); };
document.addEventListener('aba-aberta', e => { if (e.detail === 'resumo' || e.detail === 'plano') talvez(); });
window.addEventListener('dados-atualizados', () => { if (noGerente()) render(); });
talvez();
})();
