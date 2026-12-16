/* Regras de perfil vindas do Worker (worker/src/index.js), para o app do Power Apps
   seguir exatamente o que o servidor atual segue. W = módulo gerado pelo montar.mjs. */
export function regrasDe(W) {
  const permissoes = perfil => {
    if (perfil === 'Administrador') return { abas: W.TODAS_ABAS.filter(a => a !== 'meu' && a !== 'meusdados'), botoes: W.TODOS_BOTOES };
    if (perfil === 'Consultor') return { abas: ['meu', 'meusdados'], botoes: [] };
    const p = W.PERM_PADRAO[perfil] || { abas: [], botoes: [] };
    return { abas: p.abas.filter(a => W.TODAS_ABAS.includes(a)), botoes: p.botoes.filter(b => W.TODOS_BOTOES.includes(b)) };
  };
  return { permissoes, acessoDe: W.acessoDe, semPessoais: W.semPessoais, mesclarDes: W.mesclarDes, DATASETS_LISTA: W.DATASETS_LISTA, VALORES: W.VALORES };
}
