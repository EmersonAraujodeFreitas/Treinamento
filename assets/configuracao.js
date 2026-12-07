/* =========================================================
   Painel de Controle · Configuração
   Reúne importações, metas, backups e a administração do site.
   Cada botão só aparece se o perfil tiver a permissão (data-perm).
   ========================================================= */
(function () {
'use strict';
const A = window.APP;
const pag = document.getElementById('aba-config');
if (!A || !pag) return;
const arqIA = document.getElementById('cfgIAArq');
const acoes = {
  'des-importar': () => A.desConfig && A.desConfig.importar(),
  'des-metas': () => A.desConfig && A.desConfig.metas(),
  'mon-importar': () => A.monConfig && A.monConfig.importar(),
  'mon-ia': () => { arqIA.value = ''; arqIA.click(); },
  'mon-metas': () => A.monConfig && A.monConfig.metas()
};
pag.querySelectorAll('[data-cfg]').forEach(b => b.addEventListener('click', () => { const f = acoes[b.dataset.cfg]; if (f) f(); }));
arqIA.addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (f && A.monConfig) A.monConfig.importarIA(f); });
pag.querySelectorAll('[data-adm]').forEach(b => b.addEventListener('click', () => window.NUVEM && NUVEM.abrirAdmin(b.dataset.adm)));
// some com o cartão que não tem nenhum botão liberado para o perfil
const ehAdm = () => !window.NUVEM || !NUVEM.ativo || !NUVEM.ativo() || NUVEM.ehAdmin();
// quem importa alguma base vê o cadastro de pessoas e o histórico de importações
const importa = () => ehAdm() || (window.NUVEM && NUVEM.pode && ['importarBD', 'monitorar', 'importarDesempenho'].some(x => NUVEM.pode(x)));
function ajustar() {
  const admin = ehAdm();
  pag.querySelectorAll('.cfg-card').forEach(c => {
    c.hidden = c.classList.contains('cfg-admin') ? !admin : c.classList.contains('cfg-imp') ? !importa() : c.classList.contains('cfg-conq') ? !veConquistas() : ![...c.querySelectorAll('.btn')].some(b => getComputedStyle(b).display !== 'none');
  });
}
const $c = id => document.getElementById(id);
// conquistas de todos: quem recebe o desempenho de todas as equipes
const veConquistas = () => { if (ehAdm()) return true; const u = window.NUVEM && NUVEM.usuario ? NUVEM.usuario() : null; return !!u && ['Gerência', 'Coordenação'].includes(u.perfil); };
let opConq = '';
function renderConquistas() {
  const box = $c('cfgConquistas'); if (!box || !veConquistas() || !window.CONQUISTAS || !window.DES_CONSULTORES) return;
  const cons = DES_CONSULTORES(); if (!cons.length) { box.innerHTML = '<p class="dica">Ainda não há relatório de desempenho importado.</p>'; return; }
  // pré-filtro: só calcula tudo para quem tem algum Top 3 ou qualidade de destaque (rápido mesmo com muitos consultores)
  const nk = t => COMUM.norm(t), mons = A.monitorias ? A.monitorias() : [], notas = new Map();
  mons.forEach(m => { const k = (m.matricula ? 'm' + String(m.matricula).trim() : 'n' + nk(m.nome)) + '|' + String(m.data).slice(0, 7); (notas.get(k) || notas.set(k, []).get(k)).push(m.nota); });
  const lista = []; let comPos = 0, emQ1 = 0, emTop = 0;
  cons.forEach(c => {
    const d = DES_PESSOA(c), at = d.meses[0]; if (!at) return;
    if ((at.quartis || []).some(q => q.pos)) comPos++; if ((at.quartis || []).some(q => q.q === 1)) emQ1++; if ((at.quartis || []).some(q => q.q === 1 && q.pos && q.pos <= 3)) emTop++;
    const top = (at.quartis || []).some(q => q.q === 1 && q.pos && q.pos <= 3);
    const ns = (notas.get('m' + String(c.mat).trim() + '|' + at.mes) || notas.get('n' + nk(c.nome) + '|' + at.mes) || []).filter(v => v !== null && v !== undefined);
    const qual = ns.length >= 3 && ns.reduce((a, b) => a + b, 0) / ns.length >= 95;
    if (!top && !qual) return;
    const r = CONQUISTAS.de({ mat: c.mat, nome: c.nome, op: c.op }); if (!r) return;
    const ganhos = r.lado.filter(t => t.ativo).concat(r.centro.ativo ? [r.centro] : []);
    if (ganhos.length) lista.push({ c, r, ganhos });
  });
  const ops = [...new Set(lista.map(x => x.r.op))].sort();
  $c('cfgConqOp').innerHTML = ops.length > 1 ? ['', ...ops].map(o => `<button type="button" class="pj-pill${o === opConq ? ' sel' : ''}" data-op="${escH(o)}">${o || 'Todas'}</button>`).join('') : '';
  $c('cfgConqOp').querySelectorAll('[data-op]').forEach(b => b.onclick = () => { opConq = b.dataset.op; renderConquistas(); });
  const vis = lista.filter(x => !opConq || x.r.op === opConq).sort((a, b) => (b.r.centro.ativo - a.r.centro.ativo) || b.ganhos.length - a.ganhos.length || String(a.c.nome).localeCompare(String(b.c.nome), 'pt-BR'));
  // quantos têm cada troféu
  const porT = new Map(); vis.forEach(x => x.ganhos.forEach(t => { const k = t.nome; porT.set(k, { t, n: ((porT.get(k) || {}).n || 0) + 1 }); }));
  const med = t => `<span class="cq-med tf-${t.ic}" title="${escH(t.nome)}">${CONQUISTAS.simbolo(t.ic).replace('<svg ', '<svg class="sb" aria-hidden="true" ')}</span>`;
  const mesRef = [...new Set(lista.map(x => x.r.mes))].sort().map(m => COMUM.mes(m, 'curto')).join(', ');
  box.innerHTML = !vis.length ? `<p class="dica">Nenhum consultor acendeu troféus no relatório mais recente.</p><p class="dica">Conferência: ${cons.length} consultor(es) no relatório · ${comPos} com posição calculada · ${emQ1} em Q1 em algum indicador · ${emTop} em Q1 e Top 3.</p>` : `
    <div class="cq-resumo">${[...porT.values()].sort((a, b) => b.n - a.n).map(({ t, n }) => `<span>${med(t)}<b>${n}</b><small>${escH(t.nome)}</small></span>`).join('')}</div>
    <p class="dica">${vis.length} consultor(es) com troféu · ${escH(mesRef)}</p>
    <div class="tabela-wrap"><table class="tabela cq-tab"><thead><tr><th>Consultor</th><th>Operação</th><th>Supervisor</th><th>Troféus</th><th class="dir">Total</th><th></th></tr></thead><tbody>
    ${vis.map(x => `<tr class="${x.r.centro.ativo ? 'cq-dest' : ''}"><td><b>${escH(COMUM.tit(x.c.nome))}</b>${x.r.centro.ativo ? ' <span class="cq-selo">Destaque do mês</span>' : ''}</td><td>${escH(x.r.op)}</td><td>${escH(COMUM.tit(x.c.supervisor || ''))}</td><td><span class="cq-meds">${x.ganhos.map(med).join('')}</span></td><td class="dir"><b>${x.ganhos.length}</b>/7</td><td class="dir"><button type="button" class="btn btn-sec btn-mini" data-ver="${escH(x.c.mat || x.c.nome)}">Ver</button></td></tr>`).join('')}</tbody></table></div>`;
  box.querySelectorAll('[data-ver]').forEach(b => b.onclick = () => CONQUISTAS.ver(b.dataset.ver));
}
if ($c('cfgConqAtualizar')) $c('cfgConqAtualizar').onclick = renderConquistas;
const escH = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const quando = t => { if (!t) return '—'; const d = new Date(t); return isNaN(d) ? escH(t) : d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
const online = () => window.NUVEM && NUVEM.ativo && NUVEM.ativo() && NUVEM.api;

/* ---------------- cadastro de pessoas ---------------- */
function conferirPessoas() {
  const box = $c('cfgPessoas'); if (!box || !window.PESSOAS) return;
  const base = PESSOAS.base(), faltam = PESSOAS.conferir(), lig = Object.keys((PESSOAS.ligacoes().apelidos) || {}).length;
  box.innerHTML = `<div class="an-chips"><span><small>Pessoas no BD</small><b>${base.length.toLocaleString('pt-BR')}</b></span><span><small>Ligações feitas à mão</small><b>${lig}</b></span><span class="${faltam.length ? 'alerta' : ''}"><small>Não ligados ao BD</small><b>${faltam.length}</b></span></div>
    ${!base.length ? '<p class="aviso-fluxo">O BD ainda não foi importado: importe o BD da operação primeiro.</p>' : faltam.length ? `<p class="aviso-fluxo">Escolha a pessoa do BD de cada nome abaixo. A ligação vale para todas as bases e para as próximas importações.</p><div id="cfgPesRes"></div><div class="cfg-bts"><button type="button" class="btn btn-pri" id="cfgPesSalvar" disabled><i data-ic="check"></i>Salvar ligações</button><small class="msg" id="cfgPesMsg"></small></div>` : '<p class="msg ok">Tudo certo: todas as pessoas das bases estão ligadas ao BD.</p>'}`;
  G.icones(box);
  if (!faltam.length || !base.length) return;
  const ui = PESSOAS.resolverUI($c('cfgPesRes'), faltam, falta => { const b = $c('cfgPesSalvar'); if (b) b.disabled = falta === faltam.length; const m = $c('cfgPesMsg'); if (m) m.textContent = falta ? `${faltam.length - falta} de ${faltam.length} escolhido(s)` : 'Todos escolhidos'; });
  $c('cfgPesSalvar').onclick = () => { const r = ui.gravar(); A.toast(`${r.ligados} ligação(ões) salva(s)${r.ignorados ? ` · ${r.ignorados} ignorado(s)` : ''}`); if (window.NUVEM && NUVEM.publicarAgora) NUVEM.publicarAgora(); window.dispatchEvent(new CustomEvent('dados-atualizados')); conferirPessoas(); };
}
function listarLigacoes() {
  const box = $c('cfgPessoas'); if (!box || !window.PESSOAS) return;
  const p = PESSOAS.ligacoes(), ap = Object.entries(p.apelidos || {}), ig = p.ignorar || [];
  const nomeDe = m => { const c = PESSOAS.base().find(x => String(x.mat) === String(m)); return c ? A.nomeProprio ? A.nomeProprio(c.nome) : c.nome : '(não está mais no BD)'; };
  box.innerHTML = ap.length || ig.length ? `<div class="tabela-wrap"><table class="tabela"><thead><tr><th>Como aparece no relatório</th><th>Pessoa do BD</th><th></th></tr></thead><tbody>
    ${ap.map(([k, m]) => `<tr><td>${escH(k)}</td><td>${escH(nomeDe(m))} · ${escH(m)}</td><td class="dir"><button type="button" class="btn btn-sec btn-mini" data-rm="${escH(k)}">Desfazer</button></td></tr>`).join('')}
    ${ig.map(k => `<tr><td>${escH(k)}</td><td><i>ignorado (não é consultor)</i></td><td class="dir"><button type="button" class="btn btn-sec btn-mini" data-rm="${escH(k)}">Desfazer</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="dica">Nenhuma ligação feita à mão até agora.</p>';
  box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { PESSOAS.gravarLigacoes({}, [], [b.dataset.rm]); if (window.NUVEM && NUVEM.publicarAgora) NUVEM.publicarAgora(); listarLigacoes(); });
}
if ($c('cfgPesConferir')) { $c('cfgPesConferir').onclick = conferirPessoas; $c('cfgPesLig').onclick = listarLigacoes; }

/* ---------------- importações: histórico e desfazer ---------------- */
const TIPO_IMP = { monitorias: 'Monitorias', feedbacks: 'Feedbacks', auditoria: 'Auditoria IA', desempenho: 'Desempenho', bd: 'BD da operação' };
async function listarImportacoes() {
  const box = $c('cfgImportacoes'); if (!box) return;
  if (!online()) { box.innerHTML = '<p class="dica">Disponível com o servidor ligado.</p>'; return; }
  box.innerHTML = '<p class="dica">Carregando…</p>';
  let r; try { r = await NUVEM.api('GET', '/importacoes'); } catch (e) { box.innerHTML = `<p class="msg erro">${escH(e.status === 404 ? 'Atualize o servidor (worker v20) para ver o histórico.' : e.message)}</p>`; return; }
  const l = r.importacoes || [];
  box.innerHTML = l.length ? `<div class="tabela-wrap"><table class="tabela"><thead><tr><th>Quando</th><th>Tipo</th><th>Arquivo</th><th>Meses</th><th class="dir">Linhas</th><th>Quem</th><th></th></tr></thead><tbody>
    ${l.map(x => `<tr class="${x.desfeitaEm ? 'cfg-desfeita' : ''}"><td>${quando(x.em)}</td><td>${escH(TIPO_IMP[x.tipo] || x.tipo)}</td><td title="${escH(x.resumo)}">${escH(x.arquivo)}</td><td>${escH((x.meses || []).map(m => COMUM.mes(m, 'curto')).join(', '))}</td><td class="dir">${x.linhas ? x.linhas.toLocaleString('pt-BR') : '—'}</td><td>${escH(x.nome || x.por)}</td>
      <td class="dir">${x.desfeitaEm ? `<small>desfeita em ${quando(x.desfeitaEm)}</small>` : x.podeDesfazer ? `<button type="button" class="btn btn-sec btn-mini" data-desf="${escH(x.id)}">Desfazer</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
    <p class="dica">Desfazer volta os dados ao que eram antes dessa importação (para todos). Só a mais recente de cada tipo pode ser desfeita.</p>` : '<p class="dica">Nenhuma importação registrada ainda.</p>';
  box.querySelectorAll('[data-desf]').forEach(b => b.onclick = async () => {
    const it = l.find(x => x.id === b.dataset.desf);
    if (!confirm(`Desfazer a importação de ${TIPO_IMP[it.tipo] || it.tipo} (${it.arquivo}) de ${quando(it.em)}?\n\nOs dados voltam a ser como eram antes dela, para todos.`)) return;
    b.disabled = true;
    try { const x = await NUVEM.api('POST', '/importacao/' + encodeURIComponent(it.id) + '/desfazer', {}); A.toast(`Importação desfeita (${x.alterados} item(ns) restaurado(s))`); if (NUVEM.sincronizarAgora) await NUVEM.sincronizarAgora(); } catch (e) { alert('Não foi possível desfazer: ' + e.message); }
    listarImportacoes();
  });
}
if ($c('cfgImpAtualizar')) $c('cfgImpAtualizar').onclick = listarImportacoes;

/* ---------------- saúde do sistema ---------------- */
async function renderSaude() {
  const box = $c('cfgSaude'); if (!box || !ehAdm()) return;
  if (!online()) { box.innerHTML = '<p class="dica">Disponível com o servidor ligado.</p>'; return; }
  let s; try { s = await NUVEM.api('GET', '/admin/saude'); } catch (e) { box.innerHTML = `<p class="msg erro">${escH(e.status === 404 ? 'Atualize o servidor (worker v20) para ver a saúde do sistema.' : e.message)}</p>`; return; }
  const b = s.ultimoBackup, idade = b ? (Date.now() - new Date(b.em)) / 864e5 : null;
  const k = (r, v, cls = '') => `<span class="${cls}"><small>${r}</small><b>${v}</b></span>`;
  box.innerHTML = `<div class="an-chips">${k('Acessos (24 h)', s.logins24h)}${k('Senhas erradas (24 h)', s.falhasLogin24h, s.falhasLogin24h > 20 ? 'alerta' : '')}${k('Erros nas telas (24 h)', s.errosTela24h, s.errosTela24h ? 'alerta' : '')}${k('Falhas de envio (24 h)', s.falhasSinc24h, s.falhasSinc24h ? 'alerta' : '')}${k('Última cópia de segurança', b ? quando(b.em) : 'nunca', idade === null || idade > 2 ? 'alerta' : '')}${k('Registros no banco', (s.contagem.registros || 0).toLocaleString('pt-BR'))}</div>
    ${b ? `<p class="dica">Cópia: ${escH(b.onde || '')}${b.arquivo ? ' · ' + escH(b.arquivo) : ''}</p>` : `<p class="aviso-fluxo">Nenhuma cópia de segurança registrada. ${s.interno ? 'O servidor interno faz uma por dia na pasta backups.' : s.r2 ? 'Use "Fazer cópia no R2 agora" ou aguarde a tarefa diária.' : 'Baixe uma cópia completa (cartão Cópia de segurança) ou ligue o R2 no Cloudflare para cópias diárias automáticas.'}</p>`}
    ${s.erros && s.erros.length ? `<details class="do-trein"><summary>Últimos erros (${s.erros.length})</summary><div class="tabela-wrap"><table class="tabela"><thead><tr><th>Quando</th><th>Quem</th><th>Tipo</th><th>Detalhe</th></tr></thead><tbody>${s.erros.map(e => `<tr><td>${quando(e.quando)}</td><td>${escH(e.usuario)}</td><td>${e.acao === 'falha-sinc' ? 'Envio' : 'Tela'}</td><td>${escH(e.detalhe)}</td></tr>`).join('')}</tbody></table></div></details>` : '<p class="msg ok">Nenhum erro registrado.</p>'}`;
  const r2 = $c('cfgBkpR2'); if (r2) r2.hidden = !s.r2;
  renderRetencao(s);
}
if ($c('cfgSaudeAtualizar')) $c('cfgSaudeAtualizar').onclick = renderSaude;

/* ---------------- retenção (LGPD) ---------------- */
function renderRetencao(s) {
  const box = $c('cfgRetencao'); if (!box || !s) return; const r = s.retencao || {}, u = s.retencaoUltima;
  const campo = (k, rot, un) => `<label class="campo"><span>${rot}</span><span class="cfg-ret-in"><input type="number" min="0" max="${k === 'logDias' ? 3650 : 240}" id="ret_${k}" value="${r[k] ?? ''}"> ${un}</span></label>`;
  box.innerHTML = `<div class="cfg-ret-g">${campo('monitoriasMeses', 'Monitorias e feedbacks', 'meses')}${campo('desempenhoMeses', 'Relatórios de desempenho', 'meses')}${campo('desligadosMeses', 'Desligados (BD e motivo)', 'meses após a saída')}${campo('formacaoContatoMeses', 'Contatos dos treinandos (e-mail, telefone, nascimento, endereço)', 'meses após a turma')}${campo('logDias', 'Registro de acessos', 'dias')}</div>
    <p class="${Object.values(r).some(v => +v > 0) ? 'aviso-fluxo' : 'msg ok'}">${Object.values(r).some(v => +v > 0) ? '<b>Atenção:</b> há prazo definido — o que passar dele é apagado todo dia.' : 'Nada é apagado: todos os prazos estão em 0 (guardar para sempre).'}</p>
    <p class="dica">0 = guardar para sempre. Só defina um prazo se quiser que os dados mais antigos sejam apagados.</p>
    <div class="cfg-bts"><button type="button" class="btn btn-pri" id="retSalvar"><i data-ic="check"></i>Salvar prazos</button><button type="button" class="btn btn-perigo" id="retAplicar">Aplicar agora</button></div>`;
  G.icones(box);
  const ler = () => Object.fromEntries(['monitoriasMeses', 'desempenhoMeses', 'desligadosMeses', 'formacaoContatoMeses', 'logDias'].map(k => [k, +$c('ret_' + k).value || 0]));
  $c('retSalvar').onclick = async () => { try { await NUVEM.api('PUT', '/admin/retencao', ler()); A.toast('Prazos de retenção salvos'); renderSaude(); } catch (e) { alert(e.message); } };
  $c('retAplicar').onclick = async () => { if (!confirm('Apagar agora tudo o que passou do prazo? Não tem volta.')) return; try { await NUVEM.api('PUT', '/admin/retencao', ler()); const x = await NUVEM.api('POST', '/admin/retencao/aplicar', {}); A.toast('Limpeza feita: ' + (Object.entries(x.res).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(', ') || 'nada a apagar')); if (NUVEM.sincronizarAgora) NUVEM.sincronizarAgora(); renderSaude(); } catch (e) { alert(e.message); } };
}

/* ---------------- cópia de segurança (arquivo cifrado com senha) ---------------- */
const TAB_BKP = ['usuarios', 'valores', 'registros', 'log'];
async function chaveDe(senha, sal) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: sal, iterations: 200000, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
const b64 = u8 => { let s2 = ''; for (let i = 0; i < u8.length; i += 32768) s2 += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(s2); };
const deb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
async function baixarCopia() {
  const log = $c('cfgBackup'); if (!online()) { alert('Disponível com o servidor ligado.'); return; }
  const senha = prompt('Crie uma senha para proteger o arquivo (mínimo 10 caracteres). Ela será pedida para restaurar — guarde-a em lugar seguro.');
  if (!senha) return; if (senha.length < 10) { alert('A senha precisa ter pelo menos 10 caracteres.'); return; }
  log.innerHTML = ''; const p = t => log.insertAdjacentHTML('beforeend', `<p>${t}</p>`);
  try {
    const dump = { servico: 'treinamento-inovacao-casa', em: new Date().toISOString(), origem: NUVEM.apiUrl(), tabelas: {} }, linhas = {};
    for (const t of TAB_BKP) { dump.tabelas[t] = []; let depois = 0; for (;;) { const r = await NUVEM.api('GET', `/migracao/exportar?tabela=${t}&depois=${depois}&limite=${t === 'registros' ? 80 : 300}`); r.linhas.forEach(l => { delete l._r; dump.tabelas[t].push(l); }); if (r.proximo === null || r.proximo === undefined) break; depois = r.proximo; } linhas[t] = dump.tabelas[t].length; p(`${t}: ${linhas[t].toLocaleString('pt-BR')}`); }
    p('Cifrando…');
    const sal = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), ch = await chaveDe(senha, sal);
    const bruto = new TextEncoder().encode(JSON.stringify(dump)), cz = await new Response(new Blob([bruto]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    const cif = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, ch, cz));
    const arq = JSON.stringify({ formato: 'painel-bkp-1', em: dump.em, sal: b64(sal), iv: b64(iv), dados: b64(cif) });
    A.baixar(`painel-controle-${dump.em.slice(0, 10)}.bkp`, arq, 'application/octet-stream');
    await NUVEM.api('POST', '/admin/backup/baixado', { linhas }).catch(() => {});
    p('<b class="ok">✔ Cópia baixada. Guarde o arquivo fora deste computador (pen drive, nuvem da empresa).</b>');
  } catch (e) { p(`<b class="erro">Erro: ${escH(e.message)}</b>`); }
}
async function restaurarCopia(file) {
  const log = $c('cfgBackup'); if (!file || !online()) return;
  const senha = prompt('Senha do arquivo de cópia:'); if (!senha) return;
  log.innerHTML = ''; const p = t => log.insertAdjacentHTML('beforeend', `<p>${t}</p>`);
  let dump;
  try { const j = JSON.parse(await file.text()); if (j.formato !== 'painel-bkp-1') throw new Error('Arquivo não é uma cópia do Painel de Controle.');
    const ch = await chaveDe(senha, deb64(j.sal)); let cz; try { cz = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deb64(j.iv) }, ch, deb64(j.dados)); } catch (e) { throw new Error('Senha incorreta.'); }
    dump = JSON.parse(await new Response(new Blob([cz]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
  } catch (e) { p(`<b class="erro">${escH(e.message)}</b>`); return; }
  const resumo = TAB_BKP.map(t => `${t}: ${(dump.tabelas[t] || []).length}`).join(' · ');
  const conf = prompt(`Cópia de ${quando(dump.em)} (${resumo}).\n\nRestaurar SUBSTITUI todos os dados atuais do servidor (o seu usuário é mantido). Para confirmar, digite: RESTAURAR`);
  if (conf !== 'RESTAURAR') { p('Restauração cancelada.'); return; }
  try {
    for (const t of TAB_BKP) { const ls = dump.tabelas[t] || []; let i = 0, prim = true; do { const pd = ls.slice(i, i + 200); await NUVEM.api('POST', '/migracao/importar', { tabela: t, linhas: pd, limpar: prim, restaurar: 'RESTAURAR' }); prim = false; i += 200; } while (i < ls.length); p(`${t}: ${ls.length.toLocaleString('pt-BR')} restaurado(s)`); }
    p('<b class="ok">✔ Restaurado. Atualizando a tela…</b>'); if (NUVEM.sincronizarAgora) await NUVEM.sincronizarAgora();
  } catch (e) { p(`<b class="erro">Erro: ${escH(e.message)}</b>`); }
}
if ($c('cfgBkpBaixar')) { $c('cfgBkpBaixar').onclick = baixarCopia; $c('cfgBkpArq').onchange = e => { const f = e.target.files[0]; e.target.value = ''; restaurarCopia(f); }; $c('cfgBkpR2').onclick = async () => { try { const r = await NUVEM.api('POST', '/admin/backup/r2', {}); A.toast('Cópia feita no R2: ' + r.info.arquivo); renderSaude(); } catch (e) { alert(e.message); } }; }
/* ---------------- servidor de dados: externo (Cloudflare) × interno (rede da empresa) ---------------- */
const EXTERNO_PADRAO = 'https://treinamento-inovacao-casa.emerson-freitas.workers.dev';
const TABELAS = [['usuarios', 'Usuários'], ['valores', 'Bases (BD, desempenho, metas…)'], ['registros', 'Registros (formação, monitorias, ocorrências…)'], ['log', 'Registro de acessos']];
const srvBox = document.getElementById('cfgServidor');
const esc2 = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let ext = { url: '', token: '' };
async function extApi(metodo, caminho, corpo) {
  const r = await fetch(ext.url + caminho, { method: metodo, headers: { 'Content-Type': 'application/json', 'X-Dispositivo': NUVEM.dispositivo(), ...(ext.token ? { Authorization: 'Bearer ' + ext.token } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.erro || 'Erro ' + r.status); return j;
}
async function renderServidor() {
  if (!srvBox || !window.NUVEM || !NUVEM.apiUrl) return;
  const api = NUVEM.apiUrl();
  if (!api) { srvBox.innerHTML = '<p class="dica">Site em modo local (sem servidor).</p>'; return; }
  let s = {}; try { s = await (await fetch(api + '/saude', { cache: 'no-store' })).json(); } catch (e) { s = {}; }
  const linha = (r, v) => `<div><small>${r}</small><b>${v}</b></div>`;
  const topo = `<div class="cfg-srv-st">${linha('Servidor em uso', s.interno ? 'Interno (rede da empresa)' : 'Externo (Cloudflare)')}${linha('Endereço', esc2(api))}${linha('Versão', esc2(s.versao_codigo || '—'))}${s.migrado_para ? linha('Site direcionado para', esc2(s.migrado_para)) : ''}</div>`;
  if (!s.interno) {
    srvBox.innerHTML = topo + `<p class="aviso-fluxo"><b>Troca futura.</b> O site continua no servidor externo (Cloudflare) até você fazer a migração abaixo. Quando quiser levar os dados para um computador da rede da empresa, siga estes passos:</p>
      <div class="cfg-srv-req"><b>O que é preciso</b><ul><li>Um computador sempre ligado na rede da empresa (Windows ou Linux), com 2 GB de memória livre e 5 GB de disco.</li><li>Node.js 22.13 ou mais novo instalado (nodejs.org, versão LTS).</li><li>Uma porta liberada no firewall (ex.: 8080) e o nome ou IP fixo desse computador.</li><li>O valor do segredo <b>PIMENTA</b> do Cloudflare (Workers → treinamento → Settings → Variables and Secrets). Se não tiver, as senhas precisam ser redefinidas depois.</li><li>Um lugar fora desse computador para as cópias diárias (pasta de rede ou nuvem da empresa).</li></ul>
      <button type="button" class="btn btn-sec" id="srvGerarCfg"><i data-ic="download"></i>Gerar config.json</button> <small class="dica">já com um segredo de sessão novo; falta colar a PIMENTA</small></div>
      <ol class="cfg-srv-passos">
      <li>No computador servidor da empresa, instale o <b>Node.js 22.13 ou mais novo</b> e copie a pasta do site (repositório Treinamento).</li>
      <li>Na pasta <code>servidor-interno</code>, copie <code>config.exemplo.json</code> para <code>config.json</code> e preencha (use o mesmo valor do segredo <b>PIMENTA</b> do Cloudflare para as senhas continuarem valendo).</li>
      <li>Rode <code>node servidor.mjs</code> e abra o endereço interno (ex.: <code>http://servidor:8080</code>). O site e os dados passam a ficar nesse computador.</li>
      <li>No Cloudflare, acrescente o endereço interno na variável <b>ORIGENS</b> do worker (separado por vírgula).</li>
      <li>Entre no site <b>pelo endereço interno</b>, vá em Configuração → Servidor de dados e siga a migração: copiar os dados, direcionar todos e, por último, apagar os dados do Cloudflare.</li></ol>
      <p class="dica">Enquanto a migração não for concluída, este servidor externo continua funcionando normalmente. O passo a passo completo está em <code>servidor-interno/LEIA-ME.md</code>.</p>`;
    G.icones(srvBox);
    document.getElementById('srvGerarCfg').onclick = () => {
      const porta = +(prompt('Porta do site no servidor interno:', '8080') || 8080) || 8080;
      const al = n => { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint8Array(n)); return [...r].map(x => c[x % c.length]).join(''); };
      const cfg = { porta, banco: 'dados.sqlite', segredoSessao: al(48), pimenta: 'COLE-AQUI-O-VALOR-DO-SEGREDO-PIMENTA-DO-CLOUDFLARE', adminSenhaInicial: 'Troque' + al(6) + '7', origensExtras: [], https: { cert: '', chave: '' }, pastaBackup: 'backups', backupsGuardados: 0 };
      A.baixar('config.json', JSON.stringify(cfg, null, 2) + '\n', 'application/json');
      alert(`config.json gerado. Coloque-o na pasta servidor-interno, cole a PIMENTA e anote a senha inicial do administrador: ${cfg.adminSenhaInicial}`);
    };
    return;
  }
  srvBox.innerHTML = topo + `<div class="cfg-srv-mig">
      <h4>Trazer os dados do servidor externo</h4>
      <div class="cfg-srv-g"><label>Endereço do externo<input id="srvExt" value="${esc2(ext.url || EXTERNO_PADRAO)}"></label><label>Usuário administrador do externo<input id="srvUs" autocomplete="off"></label><label>Senha<input id="srvSe" type="password" autocomplete="new-password"></label></div>
      <div class="cfg-bts">
        <button type="button" class="btn btn-pri" id="srvCopiar">1 · Copiar os dados para este servidor</button>
        <button type="button" class="btn btn-sec" id="srvConcluir" disabled>2 · Direcionar todos para este servidor</button>
        <button type="button" class="btn btn-perigo" id="srvLimpar" disabled>3 · Apagar os dados do servidor externo</button>
        <button type="button" class="btn btn-sec" id="srvReverter" disabled>Voltar a usar o externo</button></div>
      <div id="srvProg" class="cfg-srv-prog"></div></div>`;
  const $ = id => document.getElementById(id), prog = $('srvProg');
  const log = (t, cls = '') => { prog.insertAdjacentHTML('beforeend', `<p class="${cls}">${t}</p>`); prog.scrollTop = prog.scrollHeight; };
  const habilitar = on => ['srvConcluir', 'srvLimpar', 'srvReverter'].forEach(id => { $(id).disabled = !on; });
  if (ext.token) habilitar(true);
  const entrarExt = async () => {
    ext.url = $('srvExt').value.trim().replace(/\/+$/, '');
    if (!/^https:\/\//.test(ext.url) && !/^http:\/\/localhost(:\d+)?$/.test(ext.url)) throw new Error('O endereço do externo precisa começar com https://');
    if (ext.token) return;
    const j = await extApi('POST', '/login', { usuario: $('srvUs').value.trim(), senha: $('srvSe').value });
    if (!j.usuario || j.usuario.perfil !== 'Administrador') throw new Error('É preciso um usuário administrador do externo.');
    if (j.usuario.trocarSenha) throw new Error('Troque a senha desse usuário no externo antes de migrar.');
    ext.token = j.token;
  };
  $('srvCopiar').onclick = async () => {
    const bt = $('srvCopiar'); bt.disabled = true; prog.innerHTML = '';
    try {
      await entrarExt(); log('Conectado ao servidor externo.');
      const cE = (await extApi('GET', '/migracao/contagem')).contagem;
      for (const [t, nome] of TABELAS) {
        let depois = 0, total = 0, primeira = true;
        for (;;) {
          const pg = await extApi('GET', `/migracao/exportar?tabela=${t}&depois=${depois}&limite=${t === 'valores' ? 40 : 300}`);
          await NUVEM.api('POST', '/migracao/importar', { tabela: t, linhas: pg.linhas, limpar: primeira }); primeira = false;
          total += pg.linhas.length; prog.lastElementChild && prog.lastElementChild.dataset.t === t ? (prog.lastElementChild.textContent = `${nome}: ${total} de ${cE[t]}`) : prog.insertAdjacentHTML('beforeend', `<p data-t="${t}">${nome}: ${total} de ${cE[t]}</p>`);
          if (pg.proximo === null || pg.proximo === undefined) break; depois = pg.proximo;
        }
      }
      const cI = (await NUVEM.api('GET', '/migracao/contagem')).contagem;
      const ok = TABELAS.every(([t]) => t === 'usuarios' || t === 'log' || cI[t] >= cE[t]);
      log(ok ? '✔ Dados copiados. Confira os números acima e recarregue a página para ver tudo.' : '⚠ Algumas quantidades não bateram. Rode a cópia de novo antes de continuar.', ok ? 'ok' : 'ruim');
      habilitar(true);
      log('<button type="button" class="btn btn-sec btn-mini" onclick="location.reload()">Recarregar a página</button>');
    } catch (e) { log('Erro: ' + esc2(e.message), 'ruim'); } finally { bt.disabled = false; }
  };
  $('srvConcluir').onclick = async () => {
    if (!confirm(`Todos que abrirem o site antigo serão levados para ${location.origin}. Continuar?`)) return;
    try { await entrarExt(); await extApi('POST', '/migracao/concluir', { destino: location.origin + '/' }); log('✔ Site direcionado para este servidor. Quem abrir o endereço antigo vem para cá.', 'ok'); } catch (e) { log('Erro: ' + esc2(e.message), 'ruim'); }
  };
  $('srvReverter').onclick = async () => {
    try { await entrarExt(); await extApi('POST', '/migracao/reverter', {}); log('✔ O endereço antigo voltou a funcionar normalmente (sem redirecionar).', 'ok'); } catch (e) { log('Erro: ' + esc2(e.message), 'ruim'); }
  };
  $('srvLimpar').onclick = async () => {
    const t = prompt('Isso apaga TODOS os dados do servidor externo (Cloudflare). Fica só o seu usuário e o aviso de mudança. Para confirmar, digite: APAGAR TUDO');
    if (t !== 'APAGAR TUDO') { log('Limpeza cancelada.'); return; }
    try { await entrarExt(); const r = await extApi('POST', '/migracao/limpar', { confirmar: 'APAGAR TUDO' }); log(`✔ Servidor externo limpo: ${Object.entries(r.apagados || {}).map(([k, v]) => `${k} ${v}`).join(' · ')}.`, 'ok'); } catch (e) { log('Erro: ' + esc2(e.message), 'ruim'); }
  };
}
document.addEventListener('aba-aberta', e => { if (e.detail === 'config') { renderServidor(); if (ehAdm()) renderSaude(); if (importa()) listarImportacoes(); setTimeout(renderConquistas, 50); } });
document.addEventListener('aba-aberta', e => { if (e.detail === 'config') ajustar(); });
if (pag.classList.contains('ativo')) ajustar();
})();
