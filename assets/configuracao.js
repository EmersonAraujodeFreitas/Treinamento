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
function ajustar() {
  const admin = !window.NUVEM || !NUVEM.ativo || !NUVEM.ativo() || NUVEM.ehAdmin();
  pag.querySelectorAll('.cfg-card').forEach(c => {
    c.hidden = c.classList.contains('cfg-admin') ? !admin : ![...c.querySelectorAll('.btn')].some(b => getComputedStyle(b).display !== 'none');
  });
}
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
    srvBox.innerHTML = topo + `<ol class="cfg-srv-passos">
      <li>No computador servidor da empresa, instale o <b>Node.js 22.13 ou mais novo</b> e copie a pasta do site (repositório Treinamento).</li>
      <li>Na pasta <code>servidor-interno</code>, copie <code>config.exemplo.json</code> para <code>config.json</code> e preencha (use o mesmo valor do segredo <b>PIMENTA</b> do Cloudflare para as senhas continuarem valendo).</li>
      <li>Rode <code>node servidor.mjs</code> e abra o endereço interno (ex.: <code>http://servidor:8080</code>). O site e os dados passam a ficar nesse computador.</li>
      <li>No Cloudflare, acrescente o endereço interno na variável <b>ORIGENS</b> do worker (separado por vírgula).</li>
      <li>Entre no site <b>pelo endereço interno</b>, vá em Configuração → Servidor de dados e siga a migração: copiar os dados, direcionar todos e, por último, apagar os dados do Cloudflare.</li></ol>
      <p class="dica">Enquanto a migração não for concluída, este servidor externo continua funcionando normalmente. O passo a passo completo está em <code>servidor-interno/LEIA-ME.md</code>.</p>`;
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
document.addEventListener('aba-aberta', e => { if (e.detail === 'config') renderServidor(); });
document.addEventListener('aba-aberta', e => { if (e.detail === 'config') ajustar(); });
if (pag.classList.contains('ativo')) ajustar();
})();
