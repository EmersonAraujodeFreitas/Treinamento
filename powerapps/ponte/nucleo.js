/* Servidor do painel dentro do app do Power Apps: atende as mesmas rotas do Worker
   (/login, /estado, /sincronizar, /versao, /migracao/…) lendo e gravando nas tabelas do Dataverse
   casa_registro (listas), casa_valor (bases grandes, em partes) e casa_acesso (quem entra e com qual perfil).

   Não depende do Power Apps: recebe "db" com as quatro operações do SDK (criar, alterar, apagar, listar),
   o que permite testar com um banco em memória. As regras de perfil (o que cada perfil lê e grava)
   vêm do próprio Worker, para não existirem duas versões. */

export const COL = {
  reg: { id: 'casa_registroid', chave: 'casa_chave', ds: 'casa_conjunto', ident: 'casa_identificador', tipo: 'casa_tipo', dados: 'casa_dados', apagado: 'casa_apagado', em: 'casa_atualizadoem', por: 'casa_atualizadopor' },
  val: { id: 'casa_valorid', chave: 'casa_chave', nome: 'casa_nome', parte: 'casa_parte', total: 'casa_totaldepartes', dados: 'casa_dados', em: 'casa_atualizadoem', por: 'casa_atualizadopor' },
  ace: { id: 'casa_acessoid', email: 'casa_email', nome: 'casa_nome', perfil: 'casa_perfil', equipe: 'casa_equipe', ativo: 'casa_ativo' }
};
// opções da coluna Perfil, na ordem em que foram criadas (usadas se o rótulo não vier junto)
export const PERFIS_OPCAO = ['Administrador', 'Gerência', 'Coordenação', 'Supervisão', 'Qualidade', 'Treinamento', 'Planejamento', 'Consultor'];
// perfis liberados nesta etapa: a separação por equipe (Supervisão/Consultor) ainda é feita só no Worker
export const PERFIS_LIBERADOS = ['Administrador', 'Gerência', 'Coordenação', 'Qualidade', 'Treinamento', 'Consulta'];
const PEDACO = 1000000; // casa_dados aceita até 1.048.576 caracteres

class Erro extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const q = s => String(s).replace(/'/g, "''");
const agora = () => new Date().toISOString();

export function criarServidor({ db, tabelas, usuarioAtual, regras }) {
  const { reg: R, val: V, ace: AC } = COL;
  const T = tabelas; // { registro, valor, acesso }: nomes das fontes de dados no app

  async function ok(p, oque) { const r = await p; if (!r || r.success === false) { const e = r && r.error; throw new Erro(502, `Dataverse (${oque}): ${(e && (e.message || e.statusText)) || 'falhou'}`); } return r.data; }
  async function listar(tabela, opcoes) {
    const out = []; let skipToken;
    for (let i = 0; i < 2000; i++) {
      const r = await db.retrieveMultipleRecordsAsync(tabela, { maxPageSize: tabela === T.valor ? 20 : 500, ...opcoes, ...(skipToken ? { skipToken } : {}) });
      if (!r || r.success === false) { const e = r && r.error; throw new Erro(502, `Dataverse (ler ${tabela}): ${(e && e.message) || 'falhou'}`); }
      out.push(...(r.data || []));
      if (!r.skipToken) break; skipToken = r.skipToken;
    }
    return out;
  }
  const criar = (t, rec) => ok(db.createRecordAsync(t, rec), 'criar');
  const alterar = (t, id, rec) => ok(db.updateRecordAsync(t, id, rec), 'gravar');
  const apagar = (t, id) => ok(db.deleteRecordAsync(t, id), 'apagar');
  async function emParalelo(itens, fn, n = 6) { let i = 0; const run = async () => { while (i < itens.length) { const k = i++; await fn(itens[k], k); } }; await Promise.all(Array.from({ length: Math.min(n, itens.length) }, run)); }

  /* ---------- valores (bases grandes, em partes de até 1 MB) ---------- */
  async function partesDe(nome) { return listar(T.valor, { select: [V.id, V.chave, V.parte, V.total], filter: `${V.nome} eq '${q(nome)}'` }); }
  async function lerValores(nomes) {
    const linhas = await listar(T.valor, { select: [V.nome, V.parte, V.total, V.dados], ...(nomes ? { filter: nomes.map(n => `${V.nome} eq '${q(n)}'`).join(' or ') } : {}) });
    const por = new Map();
    linhas.forEach(l => { const n = l[V.nome]; if (!por.has(n)) por.set(n, []); por.get(n).push(l); });
    const out = {};
    for (const [n, ps] of por) {
      const total = Math.max(...ps.map(p => +p[V.total] || 1)); ps.sort((a, b) => (+a[V.parte] || 0) - (+b[V.parte] || 0));
      if (ps.length < total) { out[n] = undefined; continue; } // gravação pela metade: ignora
      try { out[n] = JSON.parse(ps.slice(0, total).map(p => p[V.dados] || '').join('')); } catch (e) { out[n] = undefined; }
    }
    return out;
  }
  async function gravarValor(nome, valor, por) {
    const txt = JSON.stringify(valor), n = Math.max(1, Math.ceil(txt.length / PEDACO));
    const existentes = new Map((await partesDe(nome)).map(p => [+p[V.parte] || 0, p]));
    const partes = Array.from({ length: n }, (_, i) => i);
    await emParalelo(partes, async i => {
      const rec = { [V.chave]: `${nome}#${i}`, [V.nome]: nome, [V.parte]: i, [V.total]: n, [V.dados]: txt.slice(i * PEDACO, (i + 1) * PEDACO), [V.em]: agora(), [V.por]: por || '' };
      const ex = existentes.get(i);
      if (ex) await alterar(T.valor, ex[V.id], rec); else await criar(T.valor, rec);
    }, 4);
    const sobras = [...existentes.entries()].filter(([i]) => i >= n).map(([, p]) => p[V.id]);
    await emParalelo(sobras, id => apagar(T.valor, id));
  }
  async function versao() { const v = (await lerValores(['versao'])).versao; return typeof v === 'number' ? v : 0; }
  async function subirVersao(por) { const v = (await versao()) + 1; await gravarValor('versao', v, por); return v; }

  /* ---------- quem está usando ---------- */
  let eu = null;
  async function login() {
    const ctx = await usuarioAtual();
    const email = String((ctx && (ctx.userPrincipalName || ctx.email)) || '').trim();
    if (!email) throw new Erro(401, 'Não foi possível identificar o seu usuário Microsoft. Feche e abra o app de novo.');
    const ls = await listar(T.acesso, { select: [AC.id, AC.email, AC.nome, AC.perfil, AC.equipe, AC.ativo], filter: `${AC.email} eq '${q(email)}'` });
    const a = ls[0];
    if (!a) throw new Erro(403, `O e-mail ${email} ainda não tem acesso ao painel. Peça ao administrador para incluí-lo na tabela Acesso.`);
    if (a[AC.ativo] === false) throw new Erro(403, 'Seu acesso ao painel está desativado. Fale com o administrador.');
    let perfil = a[AC.perfil + '@OData.Community.Display.V1.FormattedValue'] || (typeof a[AC.perfil] === 'number' ? PERFIS_OPCAO[a[AC.perfil] - 911000000] : '');
    if (perfil === 'Planejamento') perfil = 'Consulta';
    if (!PERFIS_LIBERADOS.includes(perfil)) throw new Erro(403, perfil ? `O perfil ${perfil} ainda não foi liberado no app do Power Apps (etapa inicial: gestão).` : 'Seu acesso está sem perfil. Peça ao administrador para escolher o perfil na tabela Acesso.');
    eu = { usuario: email.toLowerCase(), nome: a[AC.nome] || (ctx && ctx.fullName) || email, perfil, equipe: a[AC.equipe] || '' };
    return { token: 'power-apps', usuario: { usuario: eu.usuario, nome: eu.nome, perfil: eu.perfil, trocarSenha: false }, permissoes: regras.permissoes(perfil) };
  }
  const precisaEu = async () => { if (!eu) await login(); return eu; };

  /* ---------- estado completo (o que o perfil pode ler) ---------- */
  async function estado() {
    const u = await precisaEu(), perm = regras.permissoes(u.perfil), ac = regras.acessoDe(u.perfil, perm);
    const regs = await listar(T.registro, { select: [R.ds, R.tipo, R.dados], filter: `${R.apagado} ne true` });
    const datasets = {};
    regras.DATASETS_LISTA.forEach(ds => { datasets[ds] = (ds === 'analises' ? ac.ler.analises.length : ac.ler[ds]) ? [] : null; });
    regs.forEach(r => {
      const ds = r[R.ds]; if (!datasets[ds]) return;
      if (ds === 'analises' && !ac.ler.analises.includes(r[R.tipo] || 'treinamento')) return;
      try { datasets[ds].push(JSON.parse(r[R.dados])); } catch (e) { /* registro corrompido: ignora */ }
    });
    const vals = await lerValores(regras.VALORES.filter(v => ac.ler[v]).concat('versao'));
    regras.VALORES.forEach(v => {
      let x = ac.ler[v] ? (vals[v] === undefined ? null : vals[v]) : null;
      // qualidade e consulta veem o BD sem dados pessoais
      if (v === 'quadro' && x && (u.perfil === 'Qualidade' || u.perfil === 'Consulta')) x = { ...x, itens: (x.itens || []).map(regras.semPessoais), saidas: (x.saidas || []).map(regras.semPessoais), bds: {} };
      datasets[v] = x;
    });
    return { versao: typeof vals.versao === 'number' ? vals.versao : 0, usuario: { usuario: u.usuario, nome: u.nome, perfil: u.perfil, trocarSenha: false }, permissoes: perm, acesso: ac, equipe: null, datasets };
  }

  /* ---------- gravar o que mudou ---------- */
  async function sincronizar(corpo) {
    const u = await precisaEu(), perm = regras.permissoes(u.perfil), ac = regras.acessoDe(u.perfil, perm);
    const recusados = []; let mudou = false;
    const listas = (corpo && corpo.listas) || {};
    for (const ds of regras.DATASETS_LISTA) {
      const l = listas[ds]; if (!l || (!(l.salvar || []).length && !(l.apagar || []).length)) continue;
      const ids = [...(l.salvar || []).map(r => r && r.id), ...(l.apagar || [])].filter(x => typeof x === 'string' && x.length <= 80);
      const existentes = new Map();
      for (let i = 0; i < ids.length; i += 25) {
        const fat = ids.slice(i, i + 25);
        (await listar(T.registro, { select: [R.id, R.ident, R.em, R.apagado, R.tipo, R.dados], filter: `${R.ds} eq '${q(ds)}' and (${fat.map(x => `${R.ident} eq '${q(x)}'`).join(' or ')})` })).forEach(r => existentes.set(r[R.ident], r));
      }
      for (const rec of (l.salvar || [])) {
        if (!rec || typeof rec.id !== 'string' || rec.id.length > 80) continue;
        const tipo = ds === 'analises' ? (rec.tipo === 'supervisao' ? 'supervisao' : 'treinamento') : null;
        const podeEsc = ds === 'analises' ? ac.escrever.analises.includes(tipo) : ac.escrever[ds];
        if (!podeEsc) { recusados.push({ ds, id: rec.id, motivo: 'sem permissão' }); continue; }
        const atual = existentes.get(rec.id), vivo = atual && !atual[R.apagado];
        let ant = null; if (vivo) { try { ant = JSON.parse(atual[R.dados]); } catch (e) { ant = null; } }
        // plano de ação da coordenação: a coordenação só cria/altera o próprio plano; a decisão é da gerência
        if (ds === 'acoes' && (u.perfil === 'Coordenação' || rec.tipo === 'coord')) {
          if (u.perfil === 'Coordenação') {
            if (rec.tipo !== 'coord') { recusados.push({ ds, id: rec.id, motivo: 'a coordenação só grava o próprio plano' }); continue; }
            if (ant && ant.autor && ant.autor !== u.usuario) { recusados.push({ ds, id: rec.id, motivo: 'plano de outra pessoa' }); continue; }
            rec.autor = u.usuario; ['decisao', 'decididoPor', 'decididoEm', 'obsGerencia'].forEach(k => { rec[k] = ant ? ant[k] || '' : ''; });
          } else if (ant) { rec.autor = ant.autor; if ((rec.decisao || '') !== (ant.decisao || '')) { rec.decididoPor = u.usuario; rec.decididoEm = agora(); } }
        }
        if (vivo && !ac.editar && !(ds === 'acoes' && ac.escrever.acoes)) { recusados.push({ ds, id: rec.id, motivo: 'sem permissão para editar' }); continue; }
        if (atual && ds === 'analises' && atual[R.tipo] && atual[R.tipo] !== tipo) { recusados.push({ ds, id: rec.id, motivo: 'tipo diferente' }); continue; }
        const quando = String(rec.atualizadoEm || rec.criadoEm || agora());
        if (atual && String(atual[R.em] || '') > quando) continue; // o banco já tem versão mais nova
        const txt = JSON.stringify(rec);
        if (txt.length > 200000) { recusados.push({ ds, id: rec.id, motivo: 'registro grande demais' }); continue; }
        const linha = { [R.chave]: `${ds}|${rec.id}`, [R.ds]: ds, [R.ident]: rec.id, [R.tipo]: tipo || '', [R.dados]: txt, [R.apagado]: false, [R.em]: quando, [R.por]: u.usuario };
        if (atual) await alterar(T.registro, atual[R.id], linha); else await criar(T.registro, linha);
        mudou = true;
      }
      for (const id of (l.apagar || [])) {
        const atual = existentes.get(String(id)); if (!atual || atual[R.apagado]) continue;
        let reg = null; try { reg = JSON.parse(atual[R.dados]); } catch (e) { reg = null; }
        if (ds === 'acoes' && reg && reg.tipo === 'coord') {
          if (!['Gerência', 'Administrador'].includes(u.perfil)) { recusados.push({ ds, id, motivo: 'só a gerência exclui plano de ação' }); continue; }
        } else {
          const podeEsc = ds === 'analises' ? ac.escrever.analises.includes(atual[R.tipo]) : ac.escrever[ds];
          if (!podeEsc || !ac.excluir) { recusados.push({ ds, id, motivo: 'sem permissão para excluir' }); continue; }
        }
        // nada é apagado de verdade: fica marcado como apagado (igual ao Worker)
        await alterar(T.registro, atual[R.id], { [R.apagado]: true, [R.dados]: '{}', [R.em]: agora(), [R.por]: u.usuario });
        mudou = true;
      }
    }
    const valores = (corpo && corpo.valores) || {};
    for (const v of regras.VALORES) {
      if (!Object.prototype.hasOwnProperty.call(valores, v)) continue;
      if (!ac.escrever[v]) { recusados.push({ ds: v, motivo: 'sem permissão' }); continue; }
      let dados = valores[v];
      if (v === 'desempenho') { const atual = (await lerValores(['desempenho'])).desempenho; if (atual) dados = regras.mesclarDes(dados, atual); }
      if (v === 'pessoas') {
        const atual = (await lerValores(['pessoas'])).pessoas || {}; const ap = { ...(atual.apelidos || {}) }; const ig = new Set(atual.ignorar || []);
        Object.entries((dados && dados.apelidos) || {}).forEach(([k, m]) => { if (typeof k === 'string' && k.length <= 120 && /^[\w.-]{1,30}$/.test(String(m))) ap[k] = String(m); });
        ((dados && dados.remover) || []).forEach(k => { delete ap[k]; ig.delete(k); }); ((dados && dados.ignorar) || []).forEach(k => { if (typeof k === 'string' && k.length <= 120) ig.add(k); });
        dados = { apelidos: ap, ignorar: [...ig].slice(0, 5000), atualizadoEm: agora() };
      }
      if (v === 'bairros') { const atual = (await lerValores(['bairros'])).bairros || {}; for (const [c, bs] of Object.entries(dados || {})) atual[c] = [...new Set([...(atual[c] || []), ...(Array.isArray(bs) ? bs : [])])].slice(0, 2000); dados = atual; }
      const tam = JSON.stringify(dados).length;
      if (tam > (v === 'desempenho' ? 40e6 : 5e6)) { recusados.push({ ds: v, motivo: 'grande demais' }); continue; }
      await gravarValor(v, dados, u.usuario); mudou = true;
    }
    const ver = mudou ? await subirVersao(u.usuario) : await versao();
    return { versao: ver, recusados };
  }

  /* ---------- cópia de segurança: exportar / importar no formato do Worker ---------- */
  const somenteAdmin = async () => { const u = await precisaEu(); if (u.perfil !== 'Administrador') throw new Erro(403, 'Somente o administrador.'); return u; };
  let cacheExp = null;
  async function exportar(tabela, depois, limite) {
    await somenteAdmin();
    if (!cacheExp || depois === 0) {
      if (tabela === 'registros') cacheExp = { t: tabela, linhas: (await listar(T.registro, { select: [R.ds, R.ident, R.tipo, R.dados, R.em, R.apagado, R.por] })).map(r => ({ dataset: r[R.ds], id: r[R.ident], tipo: r[R.tipo] || null, dados: r[R.dados] || '{}', atualizado_em: r[R.em] || '', apagado: r[R.apagado] ? 1 : 0, por: r[R.por] || '' })) };
      else if (tabela === 'valores') { const vs = await lerValores(null); cacheExp = { t: tabela, linhas: Object.entries(vs).filter(([, x]) => x !== undefined).map(([chave, x]) => ({ chave, dados: JSON.stringify(x), atualizado_em: agora(), por: '' })) }; }
      else cacheExp = { t: tabela, linhas: [] };
    }
    const fatia = cacheExp.linhas.slice(depois, depois + limite), prox = depois + fatia.length;
    return { linhas: fatia, proximo: prox < cacheExp.linhas.length ? prox : null };
  }
  const bufValores = new Map(); // partes "chave::n" de uma base grande chegam em páginas diferentes
  async function importar(c) {
    const u = await somenteAdmin();
    const t = c.tabela, linhas = Array.isArray(c.linhas) ? c.linhas : [];
    if (t === 'registros') {
      if (c.limpar) await emParalelo((await listar(T.registro, { select: [R.id] })).map(r => r[R.id]), id => apagar(T.registro, id));
      const exist = c.limpar ? new Map() : new Map((await listar(T.registro, { select: [R.id, R.chave] })).map(r => [r[R.chave], r[R.id]]));
      await emParalelo(linhas.filter(l => l && l.dataset && l.id), async l => {
        const chave = `${l.dataset}|${l.id}`;
        const linha = { [R.chave]: chave, [R.ds]: l.dataset, [R.ident]: String(l.id), [R.tipo]: l.tipo || '', [R.dados]: String(l.dados || '{}'), [R.apagado]: !!+l.apagado, [R.em]: String(l.atualizado_em || agora()), [R.por]: String(l.por || '') };
        if (exist.has(chave)) await alterar(T.registro, exist.get(chave), linha); else await criar(T.registro, linha);
      });
    } else if (t === 'valores') {
      if (c.limpar) { bufValores.clear(); await emParalelo((await listar(T.valor, { select: [V.id] })).map(r => r[V.id]), id => apagar(T.valor, id)); }
      linhas.forEach(l => { if (l && l.chave && l.chave !== 'migrado_para' && l.chave !== 'perfis') bufValores.set(l.chave, l.dados); });
      // grava cada base assim que todas as partes chegaram
      for (const [chave, dados] of [...bufValores]) {
        if (chave.includes('::')) continue;
        let txt = dados;
        if (typeof dados === 'string' && dados.slice(0, 12) === '{"__partes":') {
          const n = JSON.parse(dados).__partes; const ps = [];
          for (let i = 1; i <= n; i++) { const x = bufValores.get(`${chave}::${i}`); if (x === undefined) { txt = null; break; } ps.push(x); }
          if (txt === null) continue; txt = ps.join('');
          for (let i = 1; i <= n; i++) bufValores.delete(`${chave}::${i}`);
        }
        bufValores.delete(chave);
        let val; try { val = JSON.parse(txt); } catch (e) { continue; }
        await gravarValor(chave, val, u.usuario);
      }
    }
    // usuarios e log não vêm para cá: quem entra fica na tabela Acesso
    if (t === 'registros' || t === 'valores') await subirVersao(u.usuario);
    return { ok: true, linhas: linhas.length };
  }
  async function contagem() {
    await somenteAdmin();
    const regs = await listar(T.registro, { select: [R.id] }), vals = await lerValores(null);
    return { contagem: { registros: regs.length, valores: Object.values(vals).filter(x => x !== undefined).length, usuarios: (await listar(T.acesso, { select: [AC.id] })).length, log: 0 } };
  }
  async function usuarios() {
    await somenteAdmin();
    const ls = await listar(T.acesso, { select: [AC.email, AC.nome, AC.perfil, AC.equipe, AC.ativo] });
    return { usuarios: ls.map(a => ({ usuario: a[AC.email], nome: a[AC.nome] || '', perfil: a[AC.perfil + '@OData.Community.Display.V1.FormattedValue'] || PERFIS_OPCAO[(a[AC.perfil] || 0) - 911000000] || '', ativo: a[AC.ativo] !== false, trocarSenha: false })), supervisoresBD: [] };
  }

  /* ---------- rotas ---------- */
  const SO_NO_WORKER = 'Ainda não disponível no app do Power Apps. No app, os acessos ficam na tabela Acesso do Dataverse (make.powerapps.com › Soluções › Painel CASA).';
  async function chamar(metodo, caminho, corpo) {
    const [rota, qs] = String(caminho).split('?'); const p = new URLSearchParams(qs || '');
    const m = String(metodo || 'GET').toUpperCase();
    if (rota === '/login' && m === 'POST') return login();
    if (rota === '/renovar') return { token: 'power-apps' };
    if (rota === '/versao') return { versao: await versao() };
    if (rota === '/estado') return estado();
    if (rota === '/sincronizar' && m === 'POST') return sincronizar(corpo);
    if (rota === '/erro' || rota === '/acesso-ficha') return { ok: true };
    if (rota === '/importacao/iniciar') return { id: null };
    if (rota === '/migracao/exportar') return exportar(p.get('tabela'), +p.get('depois') || 0, Math.min(500, +p.get('limite') || 100));
    if (rota === '/migracao/importar' && m === 'POST') return importar(corpo || {});
    if (rota === '/migracao/contagem') return contagem();
    if (rota === '/admin/usuarios' && m === 'GET') return usuarios();
    if (rota === '/admin/backup/baixado') return { ok: true };
    if (rota === '/senha') throw new Erro(400, 'No app do Power Apps não há senha: a entrada é pela sua conta Microsoft.');
    throw new Erro(501, SO_NO_WORKER);
  }
  return { chamar, login, estado, sincronizar, versao, gravarValor, lerValores };
}
