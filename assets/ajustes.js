/* =========================================================
   Painel de Controle · Ajuste cadastral
   - Consultor (Meus dados): vê o próprio cadastro e pede ajuste
   - Supervisão (Pedidos de ajuste): aprova ou recusa os pedidos da equipe
   - O dado aprovado vale no site até o próximo BD importado
   O servidor só entrega os pedidos da pessoa / da equipe e só deixa
   o consultor criar pedido pendente; quem decide é a supervisão.
   ========================================================= */
(function () {
'use strict';
const A = window.APP;
const { norm, esc, uid, dataBR, ler, gravar, toast } = A;
const KEY_AJ = 'inovacao_treinamento_ajustes_v1', KEY_QUADRO = 'inovacao_treinamento_quadro_v1';
const CAMPOS = [['nome', 'Nome completo'], ['nascimento', 'Data de nascimento', 'date'], ['bairro', 'Bairro'], ['cidade', 'Cidade'], ['turno', 'Turno'], ['escala', 'Escala'], ['login', 'Login'], ['idOlos', 'ID Olos'], ['outro', 'Outro dado (descreva)']];
const SO_LEITURA = [['mat', 'Matrícula'], ['supervisor', 'Supervisor'], ['gerente', 'Gerente'], ['operacao', 'Operação'], ['ies', 'Instituição'], ['admissao', 'Admissão', 'date'], ['status', 'Situação']];
const rotCampo = k => (CAMPOS.find(c => c[0] === k) || [k, k])[1];
const tit = COMUM.tit;
const val = (k, v) => v ? (/^\d{4}-\d{2}-\d{2}/.test(String(v)) ? dataBR(String(v).slice(0, 10)) : String(v)) : '—';
const perfil = () => (window.NUVEM && NUVEM.usuario && NUVEM.usuario() || {}).perfil || 'Administrador';
const usuario = () => window.NUVEM && NUVEM.usuario ? NUVEM.usuario() : null;
// o BD tem vários MB: a data do último BD e os pedidos ficam guardados por 2 s (A.ajustado é chamado para cada pessoa da lista)
let cacheAj = { em: 0, corte: null, ped: null };
const fresco = () => { const ag = Date.now(); if (ag - cacheAj.em > 2000) cacheAj = { em: ag, corte: null, ped: null }; return cacheAj; };
const pedidos = () => { const c = fresco(); if (!c.ped) c.ped = (ler(KEY_AJ, []) || []).filter(r => r && r.id); return c.ped; };
const salvarPedidos = l => { gravar(KEY_AJ, l); cacheAj.em = 0; };
const dataBD = () => { const c = fresco(); if (c.corte !== null) return c.corte; return (c.corte = dataBDcalc()); };
const dataBDcalc = () => { const q = ler(KEY_QUADRO, {}) || {}; const ems = Object.values(q.bds || {}).map(b => b && b.em).concat(q.importadoEm || '').filter(Boolean).sort(); return ems.pop() || ''; };
const mesma = (r, p) => (p.mat && r.mat && String(r.mat) === String(p.mat)) || norm(r.nome) === norm(p.nome);

// dado aprovado depois do último BD importado vale no site (o BD novo volta a mandar)
A.ajustado = p => {
  if (!p) return p;
  const corte = dataBD(), aprov = pedidos().filter(r => r.status === 'aprovado' && r.campo !== 'outro' && mesma(r, p) && String(r.decididoEm || '') > corte).sort((a, b) => String(a.decididoEm).localeCompare(String(b.decididoEm)));
  if (!aprov.length) return p;
  const o = { ...p, _ajustados: [] }; aprov.forEach(r => { o[r.campo] = r.novo; o._ajustados.push(r.campo); });
  return o;
};

/* ---------------- consultor: Meus dados ---------------- */
function eu() {
  const q = ler(KEY_QUADRO, {}) || {}, eq = window.NUVEM && NUVEM.equipe ? NUVEM.equipe() : null, u = usuario();
  const nome = (eq && eq.consultor) || (u && u.nome) || '';
  return (q.itens || []).find(c => norm(c.nome) === norm(nome)) || (q.itens || [])[0] || null;
}
const situacao = r => r.status === 'aprovado' ? '<span class="tag bom">Aprovado</span>' : r.status === 'recusado' ? '<span class="tag ruim">Recusado</span>' : '<span class="tag alerta">Aguardando a supervisão</span>';
function renderMeusDados() {
  const raiz = document.getElementById('meusDadosRaiz'); if (!raiz) return;
  const p0 = eu();
  if (!p0) { raiz.innerHTML = '<div class="vazio"><b>Não encontrei o seu cadastro no BD da operação.</b><p>Fale com a sua supervisão para conferir o seu usuário.</p></div>'; return; }
  const p = A.ajustado(p0), meus = pedidos().filter(r => mesma(r, p0)).sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
  const pend = meus.filter(r => r.status === 'pendente');
  raiz.innerHTML = `
  <div class="cab-pagina"><div><h1>Meus dados</h1><p class="sub">O seu cadastro na operação. Se algo estiver errado, peça o ajuste: a sua supervisão aprova.</p></div></div>
  <div class="aj-g">
    <article class="cartao"><header class="cab-card"><span class="icb">${G.ic('user')}</span><div><h2>${esc(tit(p.nome))}</h2><p>Dados do BD da operação${(p._ajustados || []).length ? ' · com ajuste aprovado' : ''}</p></div></header>
      <dl class="aj-dl">${CAMPOS.filter(c => c[0] !== 'outro').concat(SO_LEITURA).map(([k, r]) => `<div${(p._ajustados || []).includes(k) ? ' class="aj-ok"' : ''}><dt>${r}</dt><dd>${esc(k === 'supervisor' || k === 'gerente' ? tit(String(p[k] || '').replace(/\s+-\s+.*$/, '')) || '—' : val(k, p[k]))}${(p._ajustados || []).includes(k) ? ' <small>ajustado</small>' : ''}</dd></div>`).join('')}</dl>
    </article>
    <article class="cartao"><header class="cab-card"><span class="icb">${G.ic('edit')}</span><div><h2>Pedir ajuste</h2><p>O pedido vai para ${esc(tit(String(p.supervisor || 'a sua supervisão').replace(/\s+-\s+.*$/, '')))}</p></div></header>
      <form id="ajForm" class="aj-form" autocomplete="off">
        <label>Dado <select id="ajCampo" required>${CAMPOS.map(([k, r]) => `<option value="${k}">${r}</option>`).join('')}</select></label>
        <label>Valor atual <input id="ajAtual" readonly></label>
        <label>Valor correto <input id="ajNovo" required maxlength="120"></label>
        <label class="larga">Motivo / observação <textarea id="ajMotivo" rows="3" maxlength="400" placeholder="Ex.: meu nome está sem o segundo sobrenome"></textarea></label>
        <div class="aj-acoes"><button type="submit" class="btn btn-pri">${G.ic('send')}Enviar pedido</button><span class="msg" id="ajMsg">${pend.length ? `${pend.length} pedido(s) aguardando a supervisão` : ''}</span></div>
      </form>
    </article>
  </div>
  <article class="cartao"><header class="cab-card"><span class="icb">${G.ic('clock')}</span><div><h2>Meus pedidos</h2><p>Histórico dos pedidos de ajuste</p></div></header>
    ${meus.length ? `<div class="tabela-wrap"><table class="tabela"><thead><tr><th>Pedido em</th><th>Dado</th><th>De</th><th>Para</th><th>Situação</th><th>Resposta</th></tr></thead><tbody>${meus.map(r => `<tr><td>${dataBR(String(r.criadoEm).slice(0, 10))}</td><td>${esc(rotCampo(r.campo))}</td><td>${esc(val(r.campo, r.atual))}</td><td><b>${esc(val(r.campo, r.novo))}</b></td><td>${situacao(r)}</td><td>${r.decididoEm ? `${dataBR(String(r.decididoEm).slice(0, 10))}${r.obsDecisao ? ' · ' + esc(r.obsDecisao) : ''}` : '—'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="rx-vazio">Você ainda não pediu nenhum ajuste.</p>'}
  </article>`;
  G.icones(raiz);
  const campo = document.getElementById('ajCampo'), atual = document.getElementById('ajAtual'), novo = document.getElementById('ajNovo');
  const troca = () => { const k = campo.value, tipo = (CAMPOS.find(c => c[0] === k) || [])[2]; atual.value = k === 'outro' ? '' : val(k, p[k]); novo.type = tipo === 'date' ? 'date' : 'text'; novo.value = ''; novo.placeholder = k === 'outro' ? 'Qual dado e o valor correto' : ''; };
  campo.onchange = troca; troca();
  document.getElementById('ajForm').onsubmit = e => {
    e.preventDefault();
    const k = campo.value, nv = novo.value.trim(), m = document.getElementById('ajMsg');
    if (!nv) return;
    if (k !== 'outro' && String(nv) === String(p[k] || '')) { m.textContent = 'O valor correto é igual ao atual.'; m.className = 'msg erro'; return; }
    if (pedidos().some(r => mesma(r, p0) && r.status === 'pendente' && r.campo === k && k !== 'outro')) { m.textContent = 'Já existe um pedido pendente para este dado.'; m.className = 'msg erro'; return; }
    const agora = new Date().toISOString();
    const l = pedidos(); l.push({ id: uid(), nome: p0.nome, mat: p0.mat || '', supervisor: p0.supervisor || '', campo: k, atual: k === 'outro' ? '' : (p[k] || ''), novo: nv, motivo: document.getElementById('ajMotivo').value.trim(), status: 'pendente', criadoEm: agora, atualizadoEm: agora });
    salvarPedidos(l); toast('Pedido enviado para a supervisão.'); renderMeusDados();
  };
}

/* ---------------- supervisão: pedidos de ajuste da equipe ---------------- */
function renderAjustes() {
  const raiz = document.getElementById('ajustesRaiz'); if (!raiz) return;
  const decide = ['Supervisão', 'Administrador'].includes(perfil());
  const l = pedidos().sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
  const pend = l.filter(r => r.status === 'pendente'), feitos = l.filter(r => r.status !== 'pendente');
  const linha = r => `<tr><td><b>${esc(tit(r.nome))}</b><small>${esc(r.mat || '')}${r.supervisor ? ' · ' + esc(tit(String(r.supervisor).replace(/\s+-\s+.*$/, ''))) : ''}</small></td><td>${dataBR(String(r.criadoEm).slice(0, 10))}</td><td>${esc(rotCampo(r.campo))}</td><td>${esc(val(r.campo, r.atual))}</td><td><b>${esc(val(r.campo, r.novo))}</b>${r.motivo ? `<small>${esc(r.motivo)}</small>` : ''}</td>`;
  raiz.innerHTML = `
  <div class="cab-pagina"><div><h1>Pedidos de ajuste cadastral</h1><p class="sub">${decide ? 'Pedidos dos consultores da sua equipe. O dado aprovado passa a valer no site até o próximo BD importado.' : 'Pedidos dos consultores e a decisão da supervisão (somente consulta).'}</p></div></div>
  <article class="cartao"><header class="cab-card"><span class="icb">${G.ic('flag')}</span><div><h2>Aguardando decisão (${pend.length})</h2><p>${decide ? 'Confira e aprove ou recuse' : 'Pedidos ainda sem decisão'}</p></div></header>
    ${pend.length ? `<div class="tabela-wrap"><table class="tabela aj-tab"><thead><tr><th>Consultor</th><th>Pedido em</th><th>Dado</th><th>Atual</th><th>Correto</th>${decide ? '<th class="dir">Decisão</th>' : ''}</tr></thead><tbody>${pend.map(r => linha(r) + (decide ? `<td class="dir"><div class="aj-dec"><input placeholder="Observação (opcional)" data-obs="${r.id}" maxlength="200"><button type="button" class="btn btn-pri btn-mini" data-ok="${r.id}">Aprovar</button><button type="button" class="btn btn-sec btn-mini" data-nao="${r.id}">Recusar</button></div></td>` : '') + '</tr>').join('')}</tbody></table></div>` : '<p class="rx-vazio">Nenhum pedido aguardando.</p>'}
  </article>
  <article class="cartao"><header class="cab-card"><span class="icb">${G.ic('clock')}</span><div><h2>Decididos</h2><p>Histórico com quem decidiu</p></div></header>
    ${feitos.length ? `<div class="tabela-wrap"><table class="tabela aj-tab"><thead><tr><th>Consultor</th><th>Pedido em</th><th>Dado</th><th>Atual</th><th>Correto</th><th>Decisão</th></tr></thead><tbody>${feitos.map(r => linha(r) + `<td>${situacao(r)}<small>${r.decididoEm ? dataBR(String(r.decididoEm).slice(0, 10)) : ''}${r.decididoNome ? ' · ' + esc(r.decididoNome) : ''}${r.obsDecisao ? ' · ' + esc(r.obsDecisao) : ''}</small></td></tr>`).join('')}</tbody></table></div>` : '<p class="rx-vazio">Nenhum pedido decidido ainda.</p>'}
  </article>`;
  G.icones(raiz);
  const decidir = (id, st) => {
    const lista = pedidos(), r = lista.find(x => x.id === id); if (!r) return;
    const obs = (raiz.querySelector(`[data-obs="${id}"]`) || {}).value || '', agora = new Date().toISOString(), u = usuario();
    Object.assign(r, { status: st, obsDecisao: obs.trim(), decididoEm: agora, decididoNome: u ? u.nome : '', atualizadoEm: agora });
    salvarPedidos(lista); toast(st === 'aprovado' ? 'Ajuste aprovado: o dado já vale no site.' : 'Pedido recusado.'); renderAjustes();
  };
  raiz.querySelectorAll('[data-ok]').forEach(b => b.onclick = () => decidir(b.dataset.ok, 'aprovado'));
  raiz.querySelectorAll('[data-nao]').forEach(b => b.onclick = () => decidir(b.dataset.nao, 'recusado'));
}

// pendentes no contador da guia (supervisão)
function contar() { const n = pedidos().filter(r => r.status === 'pendente').length; document.querySelectorAll('.ta[data-aba="ajustes"]').forEach(b => { let c = b.querySelector('.contador'); if (!c) { c = document.createElement('span'); c.className = 'contador contador-alerta'; b.appendChild(c); } c.textContent = n; c.hidden = !n; }); }
document.addEventListener('aba-aberta', e => { if (e.detail === 'meusdados') renderMeusDados(); if (e.detail === 'ajustes') renderAjustes(); setTimeout(contar, 0); });
window.addEventListener('dados-atualizados', () => { const a = (document.querySelector('.painel.ativo') || {}).id; if (a === 'aba-meusdados') renderMeusDados(); if (a === 'aba-ajustes') renderAjustes(); contar(); });
const a0 = (document.querySelector('.painel.ativo') || {}).id; if (a0 === 'aba-meusdados') renderMeusDados(); if (a0 === 'aba-ajustes') renderAjustes();
})();
