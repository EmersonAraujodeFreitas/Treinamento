/* =========================================================
   Painel de Controle · Plano de ação da coordenação
   A coordenação escreve o plano (indicador, meta, causa, ações,
   responsável, prazo e acompanhamento). A IA estima a taxa de
   sucesso; sem IA no servidor, vale a avaliação por regras.
   A gerência vê todos os planos e decide (aprovar / ajustar).
   ========================================================= */
(function () {
'use strict';
const A = window.APP;
const { esc, uid, fmt, hoje, dataBR, ler, gravar, toast } = A;
const box = document.getElementById('planoCoord');
if (!box) return;
const KEY = 'inovacao_treinamento_acoes_v1';
const STATUS = ['Em análise', 'Em andamento', 'Concluído', 'Cancelado'];
const DECISOES = [['', 'Aguardando gerência'], ['Aprovado', 'Aprovado'], ['Ajustar', 'Ajustar'], ['Reprovado', 'Reprovado']];
const perfil = () => { const u = window.NUVEM && NUVEM.ativo && NUVEM.ativo() && NUVEM.usuario ? NUVEM.usuario() : null; return u ? u.perfil : 'Administrador'; };
const usuario = () => { const u = window.NUVEM && NUVEM.usuario ? NUVEM.usuario() : null; return u || { usuario: 'local', nome: 'Você' }; };
const tit = COMUM.tit;
const planos = () => (ler(KEY, []) || []).filter(r => r && r.id && r.tipo === 'coord');
const salvarPlano = rec => { const l = (ler(KEY, []) || []).filter(r => r.id !== rec.id); l.push(rec); gravar(KEY, l); };
const corTaxa = t => t === null || t === undefined ? '#8a96a8' : t >= 70 ? '#12a150' : t >= 50 ? '#2a78d6' : t >= 35 ? '#c98700' : '#d03b3b';
const num = t => { const m = String(t ?? '').replace(/\./g, '').replace(',', '.').match(/-?\d+(\.\d+)?/); return m ? +m[0] : null; };
const dias = d => d ? Math.round((new Date(d + 'T12:00') - new Date(hoje() + 'T12:00')) / 864e5) : null;
let est = { aberto: '', ind: '' };

/* ---------- avaliação por regras (rigorosa; sempre calculada e serve de teto para a IA) ----------
   O que mais pesa é o conteúdo: causa raiz com dados, ações concretas (o quê, quem, quando, quanto)
   e acompanhamento com frequência. Plano sem conteúdo fica em até 15%, meta no sentido errado em até 8%,
   prazo vencido em até 30%, menos de 3 ações em até 45% e nenhum plano passa de 90%. */
const semAcento = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// texto sem conteúdo: curto, letras repetidas, teclado ("asdf"), palavras de enchimento
function vazio(t, min = 12) {
  const x = semAcento(t).replace(/\s+/g, ' ').trim();
  if (x.length < min) return true;
  const letras = x.replace(/[^a-z]/g, '');
  if (letras.length < min * 0.6) return true;
  if (new Set(letras).size < 6) return true;
  if (/(.)\1{3,}/.test(letras) || /asd|qwe|sdf|jkl|xxx|zzz|kkk|lorem|bla ?bla/.test(x) || /\b(teste|nada|n\/a|sei la|qualquer coisa|melhorar|ok)\b/.test(x) && x.length < 40) return true;
  const pal = x.split(' ').filter(w => w.length > 2);
  return pal.length < 3 || new Set(pal).size / pal.length < 0.5;
}
const temNumero = t => /\d/.test(String(t || ''));
const temQuando = t => /\b(ate|dia|diari|semana|seman|quinzen|mensal|segunda|terca|quarta|quinta|sexta|sabado|todo|toda|cada|\d{1,2}\/\d{1,2}|prazo|hoje|amanha)/.test(semAcento(t));
const temQuem = t => /\b(supervis|coordena|consultor|equipe|qualidade|treinamento|planejamento|eu |gestor|analista|monitor)/.test(semAcento(t));
function avaliarRegras(p) {
  let pts = 0, teto = 90; const fortes = [], riscos = [], sug = [];
  const meta = num(p.meta), atual = p.ctx ? p.ctx.v : null, ant = p.ctx ? p.ctx.a : null, pct = p.ctx && p.ctx.tipo === 'pct', sent = p.ctx ? p.ctx.sentido : 1;
  // meta (até 15)
  if (p.indicador && meta !== null) pts += 5; else { riscos.push('Meta sem número claro.'); sug.push('Defina a meta em número (ex.: ABS 8% ou 300 matrículas).'); teto = Math.min(teto, 20); }
  if (meta !== null && atual !== null && isFinite(atual)) {
    const m = pct && meta > 1.5 ? meta / 100 : meta, gap = pct ? Math.abs(m - atual) * 100 : Math.abs(m - atual) / (Math.abs(atual) || 1) * 100;
    const certo = sent < 0 ? m <= atual : m >= atual;
    if (!certo || m === atual) { riscos.push(m === atual ? 'A meta é igual ao resultado atual: não há melhora.' : 'A meta piora o indicador em vez de melhorar.'); sug.push(`Revise a meta: para ${p.indicador} melhorar, ela precisa ser ${sent < 0 ? 'menor' : 'maior'} que o atual (${p.ctx.txt}).`); teto = Math.min(teto, 8); }
    else if (gap <= (pct ? 3 : 10)) { pts += 10; fortes.push('Meta realista em relação ao resultado atual.'); }
    else if (gap <= (pct ? 6 : 25)) pts += 6;
    else if (gap <= (pct ? 10 : 40)) { pts += 2; riscos.push('Meta ousada para o prazo.'); }
    else { riscos.push('Meta muito distante do resultado atual.'); sug.push('Divida a meta em etapas mensais.'); teto = Math.min(teto, 35); }
  }
  // causa raiz (até 25): precisa explicar, e com dados vale mais
  const causa = String(p.causa || '').trim();
  if (vazio(causa, 25)) { riscos.push('Causa raiz não explicada.'); sug.push('Explique o que está causando o resultado, com números do painel (quem, quanto, desde quando).'); teto = Math.min(teto, 15); }
  else { pts += causa.length >= 140 ? 17 : causa.length >= 70 ? 11 : 5; if (temNumero(causa)) { pts += 8; fortes.push('Causa raiz apoiada em dados.'); } else { teto = Math.min(teto, 60); } if (!temNumero(causa)) sug.push('Coloque números na causa raiz (ex.: 12 consultores em Q4, ABS de 11%).'); }
  // ações (até 30): cada ação concreta conta; o quê + quando/quanto + quem
  const acoes = String(p.acoes || '').split(/\n|;|•/).map(x => x.trim()).filter(x => !vazio(x, 20));
  if (!acoes.length) { riscos.push('Sem ações concretas.'); sug.push('Liste as ações, uma por linha: o que será feito, por quem e até quando.'); teto = Math.min(teto, 15); }
  else {
    pts += acoes.length >= 3 ? 16 : acoes.length === 2 ? 10 : 4;
    const espec = acoes.filter(a => temQuando(a) || temNumero(a)).length / acoes.length, dono = acoes.filter(temQuem).length / acoes.length;
    pts += Math.round(espec * 9 + dono * 5);
    if (acoes.length >= 3 && espec >= 0.6) fortes.push(`${acoes.length} ações concretas, com prazo ou quantidade.`);
    if (acoes.length < 3) { sug.push('Inclua pelo menos 3 ações, cada uma em uma linha.'); teto = Math.min(teto, 45); }
    if (espec < 0.6) { riscos.push('Ações sem prazo nem quantidade.'); sug.push('Diga quando e quanto em cada ação (ex.: "até 15/12", "10 consultores").'); teto = Math.min(teto, 50); }
    if (acoes.length === 1) teto = Math.min(teto, 40);
  }
  if (vazio(causa, 25) && !acoes.length) teto = Math.min(teto, 5); // sem causa e sem ações: não há plano
  // responsável (até 5)
  const rsp = semAcento(p.resp).trim();
  if (rsp.length >= 3 && new Set(rsp.replace(/[^a-z]/g, '')).size >= 3 && !/teste|nada|xxx|asd|qwe/.test(rsp)) pts += 5;
  else { riscos.push('Sem responsável.'); sug.push('Defina quem responde pelo plano.'); teto = Math.min(teto, 40); }
  // prazo (até 10)
  const d = dias(p.prazo);
  if (d === null) { riscos.push('Sem prazo.'); sug.push('Defina o prazo.'); teto = Math.min(teto, 30); }
  else if (d < 0) { riscos.push('Prazo já vencido.'); teto = Math.min(teto, 30); }
  else if (d < 7) { pts += 3; riscos.push('Prazo curto demais para ver efeito.'); }
  else if (d <= 60) { pts += 10; fortes.push('Prazo adequado.'); } else pts += 5;
  // acompanhamento (até 15)
  const ac = String(p.acomp || '').trim();
  if (vazio(ac, 15)) { riscos.push('Sem forma de acompanhamento.'); sug.push('Diga como e com que frequência o resultado será acompanhado (ex.: checkpoint semanal com o painel).'); teto = Math.min(teto, 45); }
  else { pts += 7; if (temQuando(ac)) { pts += 5; fortes.push('Acompanhamento com frequência definida.'); } else { sug.push('Defina a frequência do acompanhamento.'); teto = Math.min(teto, 60); } if (temNumero(ac) || /indicador|painel|relatorio|quartil|resultado/.test(semAcento(ac))) pts += 3; }
  // tendência (até 5)
  if (atual !== null && ant !== null && isFinite(ant) && atual !== ant) { if ((atual - ant) * sent > 0) { pts += 5; fortes.push('O indicador já vem melhorando.'); } else riscos.push('O indicador vem piorando no último mês.'); }
  const taxa = Math.max(3, Math.min(teto, Math.round(pts * 0.95)));
  return { taxa, teto, fortes: fortes.slice(0, 3), riscos: riscos.slice(0, 3), sugestoes: sug.slice(0, 3) };
}
async function avaliar(p) {
  const regras = avaliarRegras(p);
  try {
    const r = await NUVEM.avaliarPlano({ plano: { indicador: p.indicador, op: p.op, meta: p.meta, causa: p.causa, acoes: p.acoes, resp: p.resp, prazo: p.prazo, acomp: p.acomp }, contexto: { atual: p.ctx ? p.ctx.txt : '', anterior: p.ctx ? p.ctx.txtA : '' } });
    // a IA não passa do teto das regras: plano sem conteúdo não ganha nota alta por otimismo do modelo
    const taxa = Math.min(+r.taxa || 0, regras.teto, regras.taxa + 20);
    return { ...r, taxa, riscos: [...new Set([...(regras.taxa < 30 ? regras.riscos : []), ...(r.riscos || [])])].slice(0, 3), fonte: 'ia', regras: regras.taxa, em: new Date().toISOString() };
  } catch (e) { return { ...regras, fonte: 'regras', aviso: e.status === 501 ? 'IA não ligada no servidor: avaliação por regras.' : 'IA indisponível agora: avaliação por regras.', em: new Date().toISOString() }; }
}

/* ---------- telas ---------- */
const anel = t => `<div class="pc-taxa" style="--c:${corTaxa(t)}">${DB.anel({ pct: (t || 0) / 100, titulo: 'Sucesso', centro: t === null || t === undefined ? '—' : t + '%', cor: corTaxa(t) })}</div>`;
const avalHtml = a => !a ? '<p class="dica">Ainda não avaliado.</p>' : `<div class="pc-aval">${anel(a.taxa)}<div>
  <small class="pc-fonte">${a.fonte === 'ia' ? `${G.ic('sparkles', '')} Avaliado pela IA${a.regras !== undefined ? ` · regras: ${a.regras}%` : ''}` : `${G.ic('check', '')} Avaliação por regras${a.aviso ? ' · ' + esc(a.aviso) : ''}`} · ${new Date(a.em).toLocaleDateString('pt-BR')}</small>
  ${a.fortes && a.fortes.length ? `<p><b>Pontos fortes:</b> ${a.fortes.map(esc).join(' · ')}</p>` : ''}${a.riscos && a.riscos.length ? `<p class="pc-r"><b>Riscos:</b> ${a.riscos.map(esc).join(' · ')}</p>` : ''}${a.sugestoes && a.sugestoes.length ? `<p class="pc-s"><b>Sugestões:</b> ${a.sugestoes.map(esc).join(' · ')}</p>` : ''}</div></div>`;
const cartao = (p, ger) => `<article class="pc-card" data-id="${p.id}">
  <header><div><small>${esc(p.op)} · ${esc(p.indicador)}${p.ctx ? ` · atual ${esc(p.ctx.txt)}` : ''}</small><h4>Meta: ${esc(p.meta || '—')}</h4><span>${esc(tit(p.autorNome || p.autor || ''))} · prazo ${p.prazo ? dataBR(p.prazo) : '—'} · resp. ${esc(p.resp || '—')}</span></div>
    <div class="pc-tags"><span class="pc-st">${esc(p.status || 'Em análise')}</span><span class="pc-dec ${p.decisao ? 'd-' + p.decisao.toLowerCase() : ''}">${esc((DECISOES.find(d => d[0] === (p.decisao || '')) || [])[1] || '')}</span></div></header>
  ${avalHtml(p.aval && p.aval.fonte !== 'ia' ? { ...p.aval, ...avaliarRegras(p) } : p.aval && p.aval.fonte === 'ia' ? { ...p.aval, taxa: Math.min(p.aval.taxa, avaliarRegras(p).teto) } : p.aval)}
  <details><summary>Ver o plano</summary><dl><dt>Causa raiz</dt><dd>${esc(p.causa || '—')}</dd><dt>Ações</dt><dd>${esc(p.acoes || '—').replace(/\n/g, '<br>')}</dd><dt>Acompanhamento</dt><dd>${esc(p.acomp || '—')}</dd></dl></details>
  ${p.obsGerencia ? `<p class="pc-obs"><b>Gerência:</b> ${esc(p.obsGerencia)}</p>` : ''}
  <footer>${ger ? `<label>Decisão <select data-dec>${DECISOES.map(([v, t]) => `<option value="${v}"${(p.decisao || '') === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label><input data-obs placeholder="Comentário para a coordenação" value="${esc(p.obsGerencia || '')}"><button type="button" class="btn btn-pri btn-mini" data-salvar-dec>Salvar decisão</button><button type="button" class="btn btn-perigo btn-mini" data-excluir title="Só a gerência pode excluir">${G.ic('trash', '')} Excluir</button>`
    : `<label>Status <select data-st>${STATUS.map(s => `<option${(p.status || 'Em análise') === s ? ' selected' : ''}>${s}</option>`).join('')}</select></label><button type="button" class="btn btn-sec btn-mini" data-reav>${G.ic('sparkles', '')} Avaliar de novo</button>`}</footer></article>`;

function render() {
  const sec = document.body.dataset.secao, pf = perfil();
  const ehCoord = sec === 'coordenador' && ['Coordenação', 'Administrador'].includes(pf);
  const ehGer = sec === 'gerente' && ['Gerência', 'Administrador'].includes(pf);
  const vis = (ehCoord || ehGer) && document.getElementById('aba-resumo').classList.contains('ativo');
  box.hidden = !vis; if (!vis) return;
  const eu = usuario(), todos = planos().sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
  if (ehGer) {
    const pend = todos.filter(p => !p.decisao).length;
    box.innerHTML = `<div class="pl-cab"><div><h2>Planos de ação da coordenação</h2><p>${todos.length} plano(s) · ${pend} aguardando a sua decisão · taxa de sucesso estimada pela IA</p></div></div>
      ${todos.length ? `<div class="pc-lista">${todos.map(p => cartao(p, true)).join('')}</div>` : '<div class="vazio"><b>Nenhum plano enviado pela coordenação ainda.</b></div>'}`;
  } else {
    const inds = A.indicadoresPlano ? A.indicadoresPlano() : [];
    const opcoes = inds.flatMap(o => o.ind.map(i => ({ k: o.op + '|' + i.rot, op: o.op, ...i })));
    const meus = todos.filter(p => pf === 'Administrador' || p.autor === eu.usuario);
    box.innerHTML = `<div class="pl-cab"><div><h2>Plano de ação da coordenação</h2><p>Escreva o plano: ele vai para a gerência e a IA estima a taxa de sucesso</p></div></div>
      <form class="pj-c pc-form" id="pcForm" autocomplete="off">
        <div class="pc-g">
          <label class="pc-c2">Indicador que quer melhorar <select id="pcInd" required><option value="">Escolha…</option>${['Admissão', 'Serviços'].map(op => { const xs = opcoes.filter(o => o.op === op); return xs.length ? `<optgroup label="${op}">${xs.map(o => `<option value="${esc(o.k)}"${est.ind === o.k ? ' selected' : ''}>${esc(o.rot)} · atual ${esc(o.txt)}</option>`).join('')}</optgroup>` : ''; }).join('')}<option value="outro|Outro">Outro indicador</option></select></label>
          <label>Meta <input id="pcMeta" required placeholder="ex.: 8% ou 300"></label>
          <label>Prazo <input type="date" id="pcPrazo" required min="${hoje()}"></label>
          <label class="pc-c2">Causa raiz <textarea id="pcCausa" rows="3" required placeholder="O que está levando a esse resultado? Use os números do painel."></textarea></label>
          <label class="pc-c2">Ações (uma por linha) <textarea id="pcAcoes" rows="4" required placeholder="Ex.: Feedback individual com os 10 consultores em Q4 de ABS até sexta"></textarea></label>
          <label>Responsável <input id="pcResp" required placeholder="Quem responde pelo plano"></label>
          <label class="pc-c3">Como vai acompanhar <input id="pcAcomp" required placeholder="Ex.: checkpoint semanal com a supervisão às segundas"></label>
        </div>
        <div class="pc-rod"><small id="pcMsg"></small><button type="submit" class="btn btn-pri">${G.ic('sparkles', '')} Enviar para a gerência e avaliar</button></div>
      </form>
      <h3 class="pc-h">Meus planos (${meus.length})</h3>
      ${meus.length ? `<div class="pc-lista">${meus.map(p => cartao(p, false)).join('')}</div>` : '<p class="dica">Nenhum plano enviado ainda.</p>'}`;
    const f = document.getElementById('pcForm');
    f.querySelector('#pcInd').onchange = e => { est.ind = e.target.value; };
    f.onsubmit = async ev => {
      ev.preventDefault();
      const k = f.querySelector('#pcInd').value, o = opcoes.find(x => x.k === k), msg = f.querySelector('#pcMsg');
      const rec = { id: uid(), tipo: 'coord', mes: (inds[0] && inds[0].mes) || hoje().slice(0, 7), op: o ? o.op : '', indicador: o ? o.rot : 'Outro',
        ctx: o ? { v: o.v, a: o.a, tipo: o.tipo, sentido: o.sentido, txt: o.txt, txtA: o.txtA } : null,
        meta: f.querySelector('#pcMeta').value.trim(), prazo: f.querySelector('#pcPrazo').value, causa: f.querySelector('#pcCausa').value.trim(), acoes: f.querySelector('#pcAcoes').value.trim(),
        resp: f.querySelector('#pcResp').value.trim(), acomp: f.querySelector('#pcAcomp').value.trim(), status: 'Em análise', decisao: '', autor: eu.usuario, autorNome: eu.nome, criadoEm: new Date().toISOString() };
      const falta = [vazio(rec.causa, 25) && 'a causa raiz', !String(rec.acoes).split(/\n|;/).some(x => !vazio(x, 20)) && 'pelo menos uma ação concreta', vazio(rec.acomp, 15) && 'o acompanhamento'].filter(Boolean);
      if (falta.length) { msg.textContent = `Escreva ${falta.join(', ')} antes de enviar: o plano precisa explicar o porquê, o que será feito e como será acompanhado.`; msg.classList.add('erro'); return; }
      msg.classList.remove('erro');
      msg.textContent = 'Avaliando o plano…'; f.querySelector('button[type=submit]').disabled = true;
      rec.aval = await avaliar(rec); rec.atualizadoEm = new Date().toISOString();
      salvarPlano(rec); est.ind = ''; toast(`Plano enviado · taxa de sucesso estimada ${rec.aval.taxa}%`); render();
    };
  }
  G.icones(box);
  box.querySelectorAll('.pc-card').forEach(c => {
    const p = planos().find(x => x.id === c.dataset.id); if (!p) return;
    const st = c.querySelector('[data-st]'); if (st) st.onchange = () => { salvarPlano({ ...p, status: st.value, atualizadoEm: new Date().toISOString() }); toast('Status atualizado.'); render(); };
    const rv = c.querySelector('[data-reav]'); if (rv) rv.onclick = async () => { rv.disabled = true; const aval = await avaliar(p); salvarPlano({ ...p, aval, atualizadoEm: new Date().toISOString() }); toast(`Nova estimativa: ${aval.taxa}%`); render(); };
    // excluir: só a gerência (o servidor também recusa para os outros perfis)
    const ex = c.querySelector('[data-excluir]'); if (ex) ex.onclick = () => {
      if (!['Gerência', 'Administrador'].includes(perfil())) return;
      if (!confirm(`Excluir o plano de ${tit(p.autorNome || p.autor || 'coordenação')} (${p.indicador} · meta ${p.meta || '—'})? Não dá para desfazer.`)) return;
      gravar(KEY, (ler(KEY, []) || []).filter(r => r.id !== p.id)); toast('Plano excluído.'); render();
    };
    const sd = c.querySelector('[data-salvar-dec]'); if (sd) sd.onclick = () => { salvarPlano({ ...p, decisao: c.querySelector('[data-dec]').value, obsGerencia: c.querySelector('[data-obs]').value.trim(), decididoEm: new Date().toISOString(), atualizadoEm: new Date().toISOString() }); toast('Decisão salva.'); render(); };
  });
}
document.addEventListener('aba-aberta', e => { if (e.detail === 'resumo') setTimeout(render, 60); });
window.addEventListener('dados-atualizados', () => { if (!box.hidden) render(); });
setTimeout(render, 60);
})();
