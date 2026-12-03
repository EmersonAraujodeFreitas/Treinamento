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
document.addEventListener('aba-aberta', e => { if (e.detail === 'config') ajustar(); });
if (pag.classList.contains('ativo')) ajustar();
})();
