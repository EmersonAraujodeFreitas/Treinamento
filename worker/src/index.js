/* =========================================================
   Inovação Casa · Treinamento — servidor (Cloudflare Worker + D1)
   - Senhas conferidas aqui (PBKDF2 + segredo do servidor); nunca saem do servidor
   - Sessão assinada (HMAC) e conferida no banco a cada pedido
   - Cada perfil recebe SÓ os dados que pode ver; escrita validada por permissão
   - Bloqueio após 5 senhas erradas (15 min) e registro de acessos
   Variáveis (Settings → Variables and Secrets):
     SEGREDO_SESSAO  (secret) texto longo aleatório para assinar sessões
     PIMENTA         (secret) texto longo aleatório misturado às senhas
     ORIGENS         (text)   endereços que podem usar a API, separados por vírgula (aceita https://*.dominio)
   Banco D1 ligado com o nome DB
   ========================================================= */

const DATASETS_LISTA = ['formacao', 'ativos', 'analises', 'ocorrencias', 'monitorias', 'agenda', 'admissao', 'acoes', 'ajustes'];
/* Desempenho: junta duas cópias sem perder relatórios. Cada grupo (relatório · mês · operação) fica
   com a cópia importada por último (D.grupos guarda a hora de cada um; grupo sem linhas = apagado de propósito).
   "a" ganha nos empates e nos outros campos (metas etc.). */
function mesclarDes(a, b) {
  if (!b || !Array.isArray(b.dados)) return a; if (!a || !Array.isArray(a.dados)) return b;
  const kOf = d => d.fonte + '|' + d.mes + '|' + (d.op || '');
  const ga = a.grupos || {}, gb = b.grupos || {};
  const temA = new Set(a.dados.map(kOf)), temB = new Set(b.dados.map(kOf));
  const keys = new Set([...Object.keys(ga), ...Object.keys(gb), ...temA, ...temB]);
  const lado = {}, grupos = {};
  keys.forEach(k => { const ta = ga[k] || (temA.has(k) ? '0' : ''), tb = gb[k] || (temB.has(k) ? '0' : ''); lado[k] = tb > ta ? 'b' : 'a'; const t = tb > ta ? tb : ta; if (t && t !== '0') grupos[k] = t; });
  // modelo de cada relatório: o de "a" mais os indicadores que só "b" tem
  const fontes = new Set([...Object.keys(a.modelos || {}), ...Object.keys(b.modelos || {})]), modelos = {};
  fontes.forEach(f => { const ma = (a.modelos || {})[f], mb = (b.modelos || {})[f]; if (!ma || !mb || !ma.consolidado || !mb.consolidado) { modelos[f] = ma || mb; return; } const ms = ma.metricas.map(m => ({ ...m })); mb.metricas.forEach(m => { if (!ms.some(x => x.rotulo === m.rotulo)) ms.push({ ...m }); }); modelos[f] = { ...ma, metricas: ms }; });
  const objDe = (d, mods) => { const md = mods[d.fonte]; if (!md || !md.consolidado || !Array.isArray(d.v)) return null; const o = {}; md.metricas.forEach((m, i) => { const v = d.v[i]; if (v !== null && v !== undefined) o[m.rotulo] = v; }); return o; };
  const cod = (o, f) => { const v = modelos[f].metricas.map(m => o[m.rotulo] ?? null); while (v.length && v[v.length - 1] === null) v.pop(); return v; };
  const pega = (src, mods, quem) => src.dados.filter(d => lado[kOf(d)] === quem).map(d => { const o = objDe(d, mods); return o ? { ...d, v: cod(o, d.fonte) } : d; });
  const dados = pega(a, a.modelos || {}, 'a').concat(pega(b, b.modelos || {}, 'b'));
  const imps = [...(a.importacoes || []), ...(b.importacoes || [])], vistos = new Set();
  const importacoes = imps.filter(i => { const k = (i.em || '') + '|' + (i.arquivo || ''); if (vistos.has(k)) return false; vistos.add(k); return true; }).sort((x, y) => String(y.em || '').localeCompare(String(x.em || ''))).slice(0, 80);
  return { ...b, ...a, modelos, dados, grupos, importacoes };
}
const VALORES = ['quadro', 'gestao', 'supervisores', 'bairros', 'meta', 'desempenho', 'motivos', 'pessoas'];
const PERFIS = ['Treinamento', 'Supervisão', 'Qualidade', 'Coordenação', 'Gerência', 'Consulta', 'Consultor', 'Administrador'];
const TODAS_ABAS = ['cadastro', 'analise-trein', 'analise-sup', 'dashboard', 'base', 'at-cadastro', 'at-registros', 'at-dashboard', 'at-base', 'buscar', 'painel', 'at-gestao', 'desempenho', 'monitorias', 'agenda', 'admissao', 'resumo', 'meu', 'plano', 'meusdados', 'ajustes'];
const TODOS_BOTOES = ['editar', 'excluir', 'exportar', 'imprimir', 'backup', 'importarBD', 'supervisores', 'exemplo', 'apagar', 'ocorrencias', 'monitorar', 'importarDesempenho'];
const ITENS_NOVOS = ['buscar', 'ocorrencias', 'painel', 'at-gestao', 'desempenho', 'monitorias', 'agenda', 'admissao', 'monitorar', 'importarDesempenho', 'resumo']; // perfis salvos antes destes itens recebem o padrão
// perfis prontos: o administrador só escolhe o perfil ao criar o usuário
const PERFIS_VERSAO = 3; // perfis salvos em versão anterior voltam para este padrão
const PERM_PADRAO = {
  // treinamento: formação inicial, reciclagens dos ativos e as duas análises (sem ver as avaliações da supervisão)
  'Treinamento': { abas: ['buscar', 'agenda', 'cadastro', 'analise-trein', 'analise-sup', 'dashboard', 'base', 'admissao', 'at-cadastro', 'at-registros', 'at-dashboard', 'at-base', 'at-gestao'], botoes: ['editar', 'excluir', 'exportar', 'imprimir', 'supervisores', 'ocorrencias', 'importarBD'] },
  // supervisão: só a própria equipe; vê a análise do treinamento sem as avaliações do treinamento; aprova os ajustes cadastrais
  'Supervisão': { abas: ['buscar', 'painel', 'analise-sup', 'analise-trein', 'at-cadastro', 'at-registros', 'monitorias', 'desempenho', 'ajustes'], botoes: ['editar', 'exportar', 'imprimir', 'ocorrencias', 'monitorar'] },
  // qualidade (monitores): lança monitorias, feedbacks e auditoria da IA de todas as equipes
  'Qualidade': { abas: ['buscar', 'monitorias', 'desempenho'], botoes: ['exportar', 'imprimir', 'monitorar'] },
  // coordenação: visão consolidada (qualidade, oportunidade e desempenho) e as guias das áreas abaixo, sem alterar
  'Coordenação': { abas: ['buscar', 'resumo', 'painel', 'desempenho', 'monitorias', 'agenda', 'cadastro', 'analise-trein', 'analise-sup', 'dashboard', 'base', 'admissao', 'at-registros', 'at-dashboard', 'at-base', 'at-gestao', 'ajustes'], botoes: ['exportar', 'imprimir'] },
  // gerência: tudo da coordenação + plano de ação
  'Gerência': { abas: ['buscar', 'resumo', 'plano', 'painel', 'desempenho', 'monitorias', 'agenda', 'cadastro', 'analise-trein', 'analise-sup', 'dashboard', 'base', 'admissao', 'at-registros', 'at-dashboard', 'at-base', 'at-gestao', 'ajustes'], botoes: ['exportar', 'imprimir'] },
  // consulta: só indicadores consolidados
  'Consulta': { abas: ['buscar', 'resumo', 'painel', 'desempenho'], botoes: ['imprimir'] },
  // consultor: só o próprio resultado e o próprio cadastro (pede ajuste; a supervisão aprova)
  'Consultor': { abas: ['meu', 'meusdados'], botoes: [] }
};
const ADMIN_INICIAL = { usuario: 'EMERSON', nome: 'Emerson', senha: '12345678' };
const ITERACOES = 10000; // a PIMENTA (segredo do servidor) protege as senhas mesmo se o banco vazar
const MAX_LOTE = 30; // registros por envio (limite de consultas do plano gratuito)
const SESSAO_HORAS = 3; // o site renova a sessão enquanto há uso e desconecta após 2 horas sem uso

/* ---------------- utilidades ---------------- */
const agora = () => new Date().toISOString();
const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const normU = u => String(u || '').trim().toUpperCase();
function igualSeguro(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

async function hashSenha(env, senha, salHex) {
  const chave = await crypto.subtle.importKey('raw', enc.encode(String(senha)), 'PBKDF2', false, ['deriveBits']);
  const sal = enc.encode(salHex + '|' + (env.PIMENTA || ''));
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: ITERACOES }, chave, 256));
}
async function hmac(env, texto) {
  if (!env.SEGREDO_SESSAO || env.SEGREDO_SESSAO.length < 20) throw new Erro(500, 'Servidor sem SEGREDO_SESSAO configurado.');
  const k = await crypto.subtle.importKey('raw', enc.encode(env.SEGREDO_SESSAO), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(texto)));
}
// senha forte: 8+ caracteres, com letra e número, diferente do usuário
function senhaValida(senha, usuario) {
  const t = String(senha || '');
  if (t.length < 8 || t.length > 128) throw new Erro(400, 'A senha precisa ter de 8 a 128 caracteres.');
  if (!/[A-Za-z]/.test(t) || !/\d/.test(t)) throw new Erro(400, 'Use letras e números na senha.');
  if (usuario && normU(t) === normU(usuario)) throw new Erro(400, 'A senha não pode ser igual ao usuário.');
  if (/^(12345678|123456789|87654321|senha123|password1|abc12345)$/i.test(t)) throw new Erro(400, 'Senha fácil demais. Escolha outra.');
}
const ipDe = req => String(req.headers.get('CF-Connecting-IP') || '').slice(0, 64);
class Erro extends Error { constructor(status, msg) { super(msg); this.status = status; } }

/* ---------------- banco ---------------- */
const um = (env, sql, ...p) => env.DB.prepare(sql).bind(...p).first();
const todos = async (env, sql, ...p) => (await env.DB.prepare(sql).bind(...p).all()).results || [];
const exec = (env, sql, ...p) => env.DB.prepare(sql).bind(...p).run();
async function registrar(env, usuario, acao, detalhe) { try { await exec(env, 'INSERT INTO log (quando, usuario, acao, detalhe) VALUES (?,?,?,?)', agora(), usuario || '', acao, String(detalhe || '').slice(0, 300)); } catch (e) { /* log é opcional */ } }
/* valores grandes (histórico do desempenho) passam do limite de uma linha do D1 (~2 MB):
   ficam em pedaços "chave::1", "chave::2"… e a linha principal guarda {"__partes": n} */
const PEDACO = 900000;
function escritasValor(env, chave, txt, por) {
  const sql = 'INSERT INTO valores (chave, dados, atualizado_em, por) VALUES (?,?,?,?) ON CONFLICT(chave) DO UPDATE SET dados = excluded.dados, atualizado_em = excluded.atualizado_em, por = excluded.por';
  const out = [];
  if (txt.length <= PEDACO) { out.push(env.DB.prepare(sql).bind(chave, txt, agora(), por || '')); out.push(env.DB.prepare("DELETE FROM valores WHERE chave LIKE ?").bind(chave + '::%')); return out; }
  const n = Math.ceil(txt.length / PEDACO);
  for (let i = 0; i < n; i++) out.push(env.DB.prepare(sql).bind(chave + '::' + (i + 1), txt.slice(i * PEDACO, (i + 1) * PEDACO), agora(), por || ''));
  out.push(env.DB.prepare("DELETE FROM valores WHERE chave LIKE ? AND CAST(substr(chave, ?) AS INTEGER) > ?").bind(chave + '::%', chave.length + 3, n));
  out.push(env.DB.prepare(sql).bind(chave, JSON.stringify({ __partes: n }), agora(), por || ''));
  return out;
}
async function montarValorTxt(env, chave, txt) {
  if (!txt || txt.slice(0, 12) !== '{"__partes":') return txt;
  const n = JSON.parse(txt).__partes, ps = await todos(env, 'SELECT chave, dados FROM valores WHERE chave LIKE ?', chave + '::%');
  const mapa = new Map(ps.map(p => [p.chave, p.dados])); let t = '';
  for (let i = 1; i <= n; i++) { const x = mapa.get(chave + '::' + i); if (x === undefined) return 'null'; t += x; }
  return t;
}
async function lerValor(env, chave, padrao) { const r = await um(env, 'SELECT dados FROM valores WHERE chave = ?', chave); if (!r) return padrao; const t = await montarValorTxt(env, chave, r.dados); return t && t !== 'null' ? JSON.parse(t) : padrao; }
async function gravarValor(env, chave, dados, por) { await exec(env, 'INSERT INTO valores (chave, dados, atualizado_em, por) VALUES (?,?,?,?) ON CONFLICT(chave) DO UPDATE SET dados = excluded.dados, atualizado_em = excluded.atualizado_em, por = excluded.por', chave, JSON.stringify(dados), agora(), por || ''); }
async function versao(env) { return (await lerValor(env, 'versao', 0)) || 0; }
async function subirVersao(env) { const v = (await versao(env)) + 1; await gravarValor(env, 'versao', v, ''); return v; }

const ESQUEMA = [
  'CREATE TABLE IF NOT EXISTS usuarios (usuario TEXT PRIMARY KEY, nome TEXT NOT NULL, perfil TEXT NOT NULL, ativo INTEGER NOT NULL DEFAULT 1, sal TEXT NOT NULL, hash TEXT NOT NULL, trocar_senha INTEGER NOT NULL DEFAULT 0, sessao INTEGER NOT NULL DEFAULT 0, criado_em TEXT, atualizado_em TEXT)',
  'CREATE TABLE IF NOT EXISTS registros (dataset TEXT NOT NULL, id TEXT NOT NULL, tipo TEXT, dados TEXT NOT NULL, atualizado_em TEXT NOT NULL, apagado INTEGER NOT NULL DEFAULT 0, por TEXT, PRIMARY KEY (dataset, id))',
  'CREATE TABLE IF NOT EXISTS valores (chave TEXT PRIMARY KEY, dados TEXT NOT NULL, atualizado_em TEXT NOT NULL, por TEXT)',
  'CREATE TABLE IF NOT EXISTS tentativas (usuario TEXT PRIMARY KEY, falhas INTEGER NOT NULL DEFAULT 0, bloqueado_ate TEXT)',
  'CREATE TABLE IF NOT EXISTS log (quando TEXT NOT NULL, usuario TEXT, acao TEXT, detalhe TEXT)',
  'CREATE INDEX IF NOT EXISTS idx_log_quando ON log (quando)'
];
let tabelasProntas = false;
async function garantirTabelas(env) {
  if (tabelasProntas || !env.DB) return;
  await env.DB.batch(ESQUEMA.map(sql => env.DB.prepare(sql)));
  tabelasProntas = true;
}
async function garantirAdmin(env) {
  await garantirTabelas(env);
  // servidor interno: "resetarAdmin" no config.json redefine a senha do administrador inicial (uma vez por início)
  if (env.INTERNO && env.RESETAR_ADMIN && !globalThis.__adminResetado) {
    globalThis.__adminResetado = true;
    const sal = hex(crypto.getRandomValues(new Uint8Array(16)));
    const h = await hashSenha(env, env.RESETAR_ADMIN, sal);
    const ja = await um(env, 'SELECT usuario FROM usuarios WHERE usuario = ?', ADMIN_INICIAL.usuario);
    if (ja) await exec(env, "UPDATE usuarios SET sal = ?, hash = ?, trocar_senha = 1, ativo = 1, perfil = 'Administrador', sessao = sessao + 1, atualizado_em = ? WHERE usuario = ?", sal, h, agora(), ADMIN_INICIAL.usuario);
  }
  const n = await um(env, 'SELECT COUNT(*) AS n FROM usuarios');
  if (n && n.n > 0) return;
  const sal = hex(crypto.getRandomValues(new Uint8Array(16)));
  await exec(env, 'INSERT INTO usuarios (usuario, nome, perfil, ativo, sal, hash, trocar_senha, sessao, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?)',
    ADMIN_INICIAL.usuario, ADMIN_INICIAL.nome, 'Administrador', 1, sal, await hashSenha(env, env.ADMIN_SENHA_INICIAL || ADMIN_INICIAL.senha, sal), 1, 0, agora(), agora());
}

/* ---------------- permissões ---------------- */
async function permissoesDe(env, perfil) {
  if (perfil === 'Administrador') return { abas: TODAS_ABAS.filter(a => a !== 'meu' && a !== 'meusdados'), botoes: TODOS_BOTOES };
  if (perfil === 'Consultor') return { abas: ['meu', 'meusdados'], botoes: [] }; // fixo: não pode ganhar outras guias
  let perfis = await lerValor(env, 'perfis', {});
  if ((perfis._versao || 0) < PERFIS_VERSAO) perfis = {};
  let p = perfis[perfil] || PERM_PADRAO[perfil] || { abas: [], botoes: [] };
  if (perfis[perfil]) {
    // itens criados depois que o perfil foi salvo recebem o padrão do perfil
    const conhecidos = p.itens || [], novos = ITENS_NOVOS.filter(x => !conhecidos.includes(x));
    if (novos.length) { const d = PERM_PADRAO[perfil] || { abas: [], botoes: [] }; p = { abas: [...new Set([...p.abas, ...d.abas.filter(a => novos.includes(a))])], botoes: [...new Set([...p.botoes, ...d.botoes.filter(b => novos.includes(b))])] }; }
  }
  return { abas: p.abas.filter(a => TODAS_ABAS.includes(a)), botoes: p.botoes.filter(b => TODOS_BOTOES.includes(b)) };
}
function acessoDe(perfil, perm) {
  const tem = a => perm.abas.includes(a), bt = b => perm.botoes.includes(b);
  if (perfil === 'Administrador') {
    return { ler: { formacao: true, ativos: true, quadro: true, gestao: true, supervisores: true, bairros: true, meta: true, analises: ['treinamento', 'supervisao'], ocorrencias: true, monitorias: true, agenda: true, admissao: true, desempenho: true, motivos: true, acoes: true, ajustes: true, pessoas: true },
      escrever: { formacao: true, ativos: true, quadro: true, gestao: true, supervisores: true, bairros: true, meta: true, analises: ['treinamento', 'supervisao'], ocorrencias: true, monitorias: true, agenda: true, admissao: true, desempenho: true, motivos: true, acoes: true, ajustes: true, pessoas: true }, editar: true, excluir: true };
  }
  if (perfil === 'Consultor') {
    const nada = { formacao: false, ativos: false, quadro: false, gestao: false, supervisores: false, bairros: false, meta: false, analises: [], ocorrencias: false, monitorias: false, agenda: false, admissao: false, desempenho: false, motivos: false, acoes: false, ajustes: false, pessoas: false };
    // consultor só cria o próprio pedido de ajuste (conferido em rotaSincronizar)
    return { ler: { ...nada, quadro: true, monitorias: true, desempenho: true, ajustes: true, ativos: true, agenda: true }, escrever: { ...nada, ajustes: true }, editar: true, excluir: false };
  }
  const anLer = [], anEsc = [];
  if (tem('dashboard')) anLer.push('treinamento', 'supervisao');
  if (tem('analise-trein')) { anLer.push('treinamento'); anEsc.push('treinamento'); }
  if (tem('analise-sup')) { anLer.push('supervisao'); anEsc.push('supervisao'); }
  // cada área não vê nem grava a avaliação da outra: treinamento sem as da supervisão, supervisão sem as do treinamento
  const tira = (arr, t) => { for (let i = arr.length - 1; i >= 0; i--) if (arr[i] === t) arr.splice(i, 1); };
  if (perfil === 'Treinamento') { tira(anLer, 'supervisao'); tira(anEsc, 'supervisao'); }
  if (perfil === 'Supervisão') { tira(anLer, 'treinamento'); tira(anEsc, 'treinamento'); }
  const ativos = ['at-cadastro', 'at-registros', 'at-dashboard', 'at-base'].some(tem);
  const r = {
    ler: {
      formacao: ['cadastro', 'dashboard', 'base', 'analise-trein', 'analise-sup'].some(tem),
      ativos, quadro: tem('at-cadastro') || tem('at-base') || tem('buscar') || tem('resumo'), gestao: tem('at-gestao'), supervisores: ativos, bairros: true, meta: true, analises: [...new Set(anLer)],
      ocorrencias: tem('buscar') || tem('resumo'),
      monitorias: tem('monitorias') || tem('buscar') || tem('resumo'), agenda: tem('agenda') || tem('cadastro') || tem('at-cadastro'), admissao: tem('admissao') || tem('painel'),
      desempenho: tem('desempenho') || tem('buscar') || tem('resumo') || tem('plano'), motivos: tem('at-base') || tem('painel') || tem('buscar'),
      acoes: tem('plano') || perfil === 'Coordenação', ajustes: tem('ajustes') || tem('buscar'),
      pessoas: tem('at-cadastro') || tem('at-base') || tem('buscar') || tem('resumo') || tem('monitorias') || tem('desempenho')
    },
    escrever: {
      formacao: tem('cadastro') || (tem('base') && (bt('editar') || bt('excluir') || bt('apagar') || bt('exemplo') || bt('backup'))),
      ativos: tem('at-cadastro') || (tem('at-registros') && (bt('editar') || bt('excluir') || bt('apagar') || bt('exemplo') || bt('backup'))),
      quadro: bt('importarBD'), gestao: bt('importarBD'), supervisores: bt('supervisores') || tem('at-cadastro'), bairros: tem('cadastro') || tem('at-cadastro'), meta: tem('dashboard'),
      analises: [...new Set(anEsc)],
      ocorrencias: tem('buscar') && bt('ocorrencias'),
      monitorias: tem('monitorias') && bt('monitorar'), agenda: tem('agenda'), admissao: tem('admissao'),
      desempenho: tem('desempenho') && bt('importarDesempenho'), motivos: tem('at-base'),
      acoes: tem('plano') || perfil === 'Coordenação', ajustes: tem('ajustes') && perfil === 'Supervisão',
      // cadastro único: quem importa bases pode ligar um nome do relatório a uma pessoa do BD
      pessoas: bt('importarBD') || (tem('desempenho') && bt('importarDesempenho')) || (tem('monitorias') && bt('monitorar') && perfil === 'Qualidade')
    },
    editar: bt('editar'), excluir: bt('excluir') || bt('apagar')
  };
  // gerência, coordenação e consulta só olham (a gerência mantém o próprio plano de ação)
  if (['Gerência', 'Coordenação', 'Consulta'].includes(perfil)) { Object.keys(r.escrever).forEach(k => { r.escrever[k] = k === 'analises' ? [] : k === 'acoes' ? r.escrever.acoes : false; }); r.editar = false; r.excluir = false; }
  return r;
}

/* ---------------- equipe do supervisor (vínculo automático pelo nome) ---------------- */
const normN = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
function acharSupervisor(nome, candidatos) {
  const n = normN(nome); if (!n) return null;
  const c = [...new Set(candidatos.filter(Boolean))];
  const exato = c.find(x => normN(x) === n); if (exato) return exato;
  const tk = n.split(' ').filter(t => t.length > 2);
  if (tk.length >= 2) { const todos = c.filter(x => { const t = normN(x).split(' '); return tk.every(k => t.includes(k)); }); if (todos.length === 1) return todos[0]; }
  const p = n.split(' '); if (p.length >= 2) { const pu = c.filter(x => { const t = normN(x).split(' '); return t[0] === p[0] && t[t.length - 1] === p[p.length - 1]; }); if (pu.length === 1) return pu[0]; }
  return null;
}
function candidatosSup(q) {
  const of = ((q && q.gestao) || []).filter(g => /SUPERVIS/i.test(g.cargo || '')).map(g => g.nome);
  return of.length ? of : [...new Set(((q && q.itens) || []).map(c => c.supervisor))];
}
// devolve null para quem vê tudo; para Supervisão, a equipe (pode vir vazia se o nome não for encontrado)
async function escopoDe(env, u, quadro) {
  if (u.perfil !== 'Supervisão' && u.perfil !== 'Consultor') return null;
  const q = quadro !== undefined ? quadro : await lerValor(env, 'quadro', null);
  if (u.perfil === 'Consultor') {
    // a pessoa do BD é achada pelo usuário (matrícula ou login) e, na falta, pelo nome completo
    const id = normU(u.usuario), pessoas = ((q && q.itens) || []).concat((q && q.saidas) || []);
    const p = pessoas.find(c => (c.mat && normU(c.mat) === id) || (c.login && normU(c.login) === id)) || pessoas.find(c => normN(c.nome) === normN(u.nome)) || null;
    const mats = new Set(), nomes = new Set();
    if (p) { if (p.mat) mats.add(String(p.mat)); nomes.add(normN(p.nome)); }
    return { consultor: true, pessoa: p, supervisor: '', mats, nomes, daEquipe: r => !!p && ((r.matricula && mats.has(String(r.matricula))) || (r.mat && mats.has(String(r.mat))) || nomes.has(normN(r.nome))) };
  }
  const sup = acharSupervisor(u.nome, candidatosSup(q));
  const mats = new Set(), nomes = new Set();
  if (sup) ((q && q.itens) || []).concat((q && q.saidas) || []).forEach(c => { if (normN(c.supervisor) === normN(sup)) { if (c.mat) mats.add(String(c.mat)); nomes.add(normN(c.nome)); } });
  return { supervisor: sup, mats, nomes, daEquipe: r => !!sup && ((r.matricula && mats.has(String(r.matricula))) || (r.mat && mats.has(String(r.mat))) || nomes.has(normN(r.nome)) || normN(r.supervisor) === normN(sup)) };
}
/* ranking de um grupo (mesmo relatório, mês e operação), calculado UMA vez para todas as linhas:
   valores ordenados + busca binária (rápido mesmo com milhares de consultores). Empate divide a posição. */
function rankear(mets, linhas, V) {
  const num = v => { if (typeof v === 'number') return isFinite(v) ? v : null; const t = String(v ?? '').trim().replace('%', ''); const h = t.match(/^(\d+):(\d{2}):(\d{2})$/); if (h) return +h[1] * 3600 + +h[2] * 60 + +h[3]; const n = Number(t.replace(/\./g, '').replace(',', '.')); return t && isFinite(n) ? n : null; };
  const quartis = mets.filter(m => m.tipo === 'quartil');
  const refDe = qm => mets.find(m => m.tipo !== 'quartil' && m.grupo === qm.grupo && m.sub === qm.ref) || (qm.grupo === 'Geral' ? null : mets.find(m => m.tipo !== 'quartil' && m.tipo !== 'texto' && m.grupo === qm.grupo && linhas.some(x => num(V(x, m)) !== null))) || null;
  const refs = new Map(quartis.map(qm => [qm, refDe(qm)]));
  // quantos valores em "vs" (ordenado crescente) são menores que v / maiores que v
  const menores = (vs, v) => { let lo = 0, hi = vs.length; while (lo < hi) { const m = (lo + hi) >> 1; if (vs[m] < v) lo = m + 1; else hi = m; } return lo; };
  const maiores = (vs, v) => { let lo = 0, hi = vs.length; while (lo < hi) { const m = (lo + hi) >> 1; if (vs[m] <= v) lo = m + 1; else hi = m; } return vs.length - lo; };
  const colunas = [...new Set([...refs.entries()].filter(([qm, r]) => r && qm.grupo !== 'Geral').map(([, r]) => r))].map(r => ({ r, vs: linhas.map(x => num(V(x, r))).filter(v => v !== null).sort((a, b) => a - b) }));
  // geral sem coluna de pontuação: média do percentil em cada indicador com quartil
  const comp = new Map(linhas.map(x => { const ps = colunas.map(({ r, vs }) => { const v = num(V(x, r)); if (v === null || !vs.length) return null; return (r.sentido === -1 ? maiores(vs, v) : menores(vs, v)) / vs.length; }).filter(p => p !== null); return [x, ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : null]; }));
  const out = new Map(linhas.map(x => [x, {}]));
  quartis.forEach(qm => {
    const ref = refs.get(qm), sentido = ref && ref.sentido === -1 ? -1 : 1;
    const valor = ref ? (x => num(V(x, ref))) : (x => comp.get(x));
    const vals = linhas.map(valor), vs = vals.filter(v => v !== null).sort((a, b) => a - b);
    linhas.forEach((x, i) => { const v = vals[i]; if (v === null || v === undefined) return; out.get(x)[qm.rotulo] = [1 + (sentido === 1 ? maiores(vs, v) : menores(vs, v)), vs.length]; });
  });
  return out;
}
// para quem só recebe a própria linha/equipe: posição na operação inteira (um cálculo por grupo, reaproveitado)
function posicoesServidor(des, d, memo) {
  const md = (des.modelos || {})[d.fonte]; if (!md || !Array.isArray(md.metricas)) return null;
  const op = x => x.op || 'Admissão', k = d.fonte + '|' + d.mes + '|' + op(d);
  if (!memo.has(k)) { const mets = md.metricas.map((m, i) => ({ ...m, i })); const V = (x, m) => !x.v ? (x.m ? x.m[m.rotulo] ?? null : null) : Array.isArray(x.v) ? x.v[m.i] ?? null : x.v[m.rotulo] ?? null; memo.set(k, rankear(mets, (des.dados || []).filter(x => x.fonte === d.fonte && x.mes === d.mes && op(x) === op(d)), V)); }
  return memo.get(k).get(d) || {};
}
/* dados pessoais que só o Treinamento, a Gestão e o Administrador precisam ver */
// origens permitidas: lista separada por vírgula; aceita curinga só no começo do domínio
// (ex.: https://*.powerplatformusercontent.com para o site publicado como app do Power Apps)
function origemPermitida(env, origem) {
  const lista = String(env.ORIGENS || 'https://emersonaraujodefreitas.github.io').split(',').map(s => s.trim()).filter(Boolean);
  return lista.some(p => {
    if (p === origem) return true;
    const m = /^(https:\/\/)\*\.([a-z0-9.-]+)$/i.exec(p);
    return !!(m && origem.startsWith(m[1]) && origem.toLowerCase().endsWith('.' + m[2].toLowerCase()) && /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*$/i.test(origem));
  });
}
const CAMPOS_PESSOAIS = ['email', 'telefone', 'nascimento', 'signo', 'signoManual', 'signoBD', 'cidade', 'bairro', 'endereco', 'cep', 'cpf', 'rg', 'deslocamento', 'transporte', 'escolaridade', 'experiencia', 'expVendas', 'origemVaga', 'equipamento', 'estadoCivil', 'filhos', 'pcd', 'contatoEmergencia'];
const semPessoais = o => { if (!o || typeof o !== 'object') return o; const c = { ...o }; CAMPOS_PESSOAIS.forEach(k => { delete c[k]; }); return c; };
// quem está no BD em outra equipe (para a supervisão não receber treinandos de outro supervisor)
function equipeDoNome(q) { const m = new Map(); ((q && q.itens) || []).concat((q && q.saidas) || []).forEach(c => { if (c.nome) m.set(normN(c.nome), normN(c.supervisor)); }); return m; }
function quadroDaEquipe(q, esc) {
  if (!q) return q;
  if (esc.consultor) { const p = esc.pessoa; const so = p ? [{ mat: p.mat || '', nome: p.nome, supervisor: p.supervisor || '', gerente: p.gerente || '', operacao: p.operacao || '', grupo: p.grupo || '', ies: p.ies || '', turno: p.turno || '', escala: p.escala || '', admissao: p.admissao || '', status: p.status || '', login: p.login || '', idOlos: p.idOlos || '', nascimento: p.nascimento || '', bairro: p.bairro || '', cidade: p.cidade || '' }] : []; return { itens: so, saidas: [], gestao: [], bds: {}, periodo: q.periodo || '', importadoEm: q.importadoEm || '', equipeDe: '' }; }
  const daSup = c => esc.supervisor && normN(c.supervisor) === normN(esc.supervisor);
  return { ...q, itens: (q.itens || []).filter(daSup), saidas: (q.saidas || []).filter(daSup), gestao: (q.gestao || []).map(g => ({ nome: g.nome, cargo: g.cargo, status: g.status })), bds: {}, comparacao: null, importacoes: [], equipeDe: esc.supervisor || '' };
}

/* ---------------- sessão ---------------- */
// a sessão fica presa ao aparelho: o navegador manda um identificador próprio (X-Dispositivo) e o token só vale com ele.
// Em outro computador, notebook ou celular é preciso entrar com usuário e senha de novo (copiar o token não adianta).
const dispositivoDe = req => { const d = String(req.headers.get('X-Dispositivo') || ''); return /^[a-f0-9]{32,64}$/.test(d) ? d : ''; };
async function criarSessao(env, u, manter, req) {
  const exp = Date.now() + SESSAO_HORAS * 36e5, disp = req ? dispositivoDe(req) : '';
  if (!disp) throw new Erro(400, 'Atualize a página (Ctrl+F5) e entre de novo.');
  const corpo = b64u(enc.encode(JSON.stringify({ u: u.usuario, s: u.sessao, exp, d: (await hmac(env, 'disp:' + disp)).slice(0, 32) })));
  return corpo + '.' + await hmac(env, corpo);
}
async function autenticar(env, req) {
  const h = req.headers.get('Authorization') || '';
  const tok = h.startsWith('Bearer ') ? h.slice(7) : '';
  const [corpo, sig] = tok.split('.');
  if (!corpo || !sig || !igualSeguro(sig, await hmac(env, corpo))) throw new Erro(401, 'Sessão inválida. Entre novamente.');
  let d; try { d = JSON.parse(new TextDecoder().decode(deb64u(corpo))); } catch (e) { throw new Erro(401, 'Sessão inválida.'); }
  if (!d.exp || d.exp < Date.now()) throw new Erro(401, 'Sessão expirada. Entre novamente.');
  const disp = dispositivoDe(req);
  if (!d.d || !disp || !igualSeguro(d.d, (await hmac(env, 'disp:' + disp)).slice(0, 32))) throw new Erro(401, 'Este aparelho precisa entrar com usuário e senha.');
  const u = await um(env, 'SELECT usuario, nome, perfil, ativo, sessao, trocar_senha FROM usuarios WHERE usuario = ?', d.u);
  if (!u || !u.ativo || u.sessao !== d.s) throw new Erro(401, 'Acesso encerrado. Entre novamente.');
  return u;
}

/* ---------------- rotas ---------------- */
async function rotaLogin(env, req) {
  const { usuario, senha, manter } = await req.json();
  const id = normU(usuario).slice(0, 60);
  if (!id || !senha || String(senha).length > 128) throw new Erro(400, 'Informe usuário e senha.');
  // trava por usuário (5 erros = 15 min) e por endereço de rede (20 erros = 30 min, contra quem testa muitos usuários)
  const ip = ipDe(req), chIp = ip ? 'IP:' + ip : '';
  const t = await um(env, 'SELECT falhas, bloqueado_ate FROM tentativas WHERE usuario = ?', id);
  const ti = chIp ? await um(env, 'SELECT falhas, bloqueado_ate FROM tentativas WHERE usuario = ?', chIp) : null;
  if ((t && t.bloqueado_ate && t.bloqueado_ate > agora()) || (ti && ti.bloqueado_ate && ti.bloqueado_ate > agora())) throw new Erro(429, 'Muitas tentativas. Tente de novo em alguns minutos.');
  const u = await um(env, 'SELECT * FROM usuarios WHERE usuario = ?', id);
  // mesmo tempo de resposta exista ou não o usuário (não revela quem existe)
  const hash = await hashSenha(env, senha, u ? u.sal : '0'.repeat(32));
  const senhaOk = !!u && igualSeguro(hash, u.hash), ok = senhaOk && !!u.ativo;
  const falhou = async (k, reg, lim, min) => { const f = (reg ? reg.falhas : 0) + 1; await exec(env, 'INSERT INTO tentativas (usuario, falhas, bloqueado_ate) VALUES (?,?,?) ON CONFLICT(usuario) DO UPDATE SET falhas = excluded.falhas, bloqueado_ate = excluded.bloqueado_ate', k, f >= lim ? 0 : f, f >= lim ? new Date(Date.now() + min * 6e4).toISOString() : null); };
  if (!ok) {
    await falhou(id, t, 5, 15); if (chIp) await falhou(chIp, ti, 20, 30);
    await registrar(env, id, 'login-falhou', ip);
    throw new Erro(401, senhaOk && !u.ativo ? 'Este usuário está desativado.' : 'Usuário ou senha incorretos.');
  }
  await exec(env, 'DELETE FROM tentativas WHERE usuario = ?', id);
  await registrar(env, id, 'login', ip);
  const perm = await permissoesDe(env, u.perfil);
  return { token: await criarSessao(env, u, !!manter, req), usuario: { usuario: u.usuario, nome: u.nome, perfil: u.perfil, trocarSenha: !!u.trocar_senha }, permissoes: perm };
}
async function rotaTrocarSenha(env, u, req) {
  const { atual, nova } = await req.json();
  senhaValida(nova, u.usuario);
  const r = await um(env, 'SELECT sal, hash FROM usuarios WHERE usuario = ?', u.usuario);
  if (!igualSeguro(await hashSenha(env, atual, r.sal), r.hash)) throw new Erro(400, 'Senha atual incorreta.');
  if (nova === atual) throw new Erro(400, 'A nova senha precisa ser diferente da atual.');
  const sal = hex(crypto.getRandomValues(new Uint8Array(16)));
  await exec(env, 'UPDATE usuarios SET sal = ?, hash = ?, trocar_senha = 0, sessao = sessao + 1, atualizado_em = ? WHERE usuario = ?', sal, await hashSenha(env, nova, sal), agora(), u.usuario);
  await registrar(env, u.usuario, 'trocou-senha', '');
  const novo = await um(env, 'SELECT * FROM usuarios WHERE usuario = ?', u.usuario);
  return { token: await criarSessao(env, novo, true, req) };
}
async function rotaEstado(env, u) {
  const perm = await permissoesDe(env, u.perfil), ac = acessoDe(u.perfil, perm);
  const vals = await todos(env, `SELECT chave, dados FROM valores WHERE chave IN (${VALORES.map(() => '?').join(',')})`, ...VALORES);
  const rq = vals.find(x => x.chave === 'quadro');
  const qTxt = rq ? await montarValorTxt(env, 'quadro', rq.dados) : null, qObj = qTxt && qTxt !== 'null' ? JSON.parse(qTxt) : null;
  const esc = await escopoDe(env, u, qObj);
  const partes = [];
  for (const ds of DATASETS_LISTA) {
    let linhas = null;
    if (ds === 'analises') linhas = ac.ler.analises.length ? await todos(env, `SELECT dados FROM registros WHERE dataset = 'analises' AND apagado = 0 AND tipo IN (${ac.ler.analises.map(() => '?').join(',')})`, ...ac.ler.analises) : [];
    else if (ac.ler[ds]) linhas = await todos(env, 'SELECT dados FROM registros WHERE dataset = ? AND apagado = 0', ds);
    // supervisão: formação só dos treinandos já enviados à supervisão e que não são de outra equipe, sem dados pessoais;
    // análises e checklist de admissão só desses treinandos
    if (esc && !esc.consultor && linhas && (ds === 'formacao' || ds === 'analises' || ds === 'admissao')) {
      if (!esc.formIds) {
        const outra = equipeDoNome(qObj), meu = normN(esc.supervisor || '');
        const fs = ds === 'formacao' ? linhas : (ac.ler.formacao ? await todos(env, 'SELECT dados FROM registros WHERE dataset = ? AND apagado = 0', 'formacao') : []);
        esc.formIds = new Set();
        fs.forEach(r => { try { const d = JSON.parse(r.dados); const enviado = (d.etapa && d.etapa !== 'treinamento') || !!d.enviadoSupEm; const eq = outra.get(normN(d.nome)); if (enviado && (!eq || (meu && eq === meu))) esc.formIds.add(d.id); } catch (e) { /* ignora */ } });
      }
      linhas = linhas.map(r => { try { const d = JSON.parse(r.dados);
        if (ds === 'formacao') return esc.formIds.has(d.id) ? { dados: JSON.stringify(semPessoais(d)) } : null;
        if (ds === 'analises') return esc.formIds.has(d.treinandoId) ? r : null;
        return esc.formIds.has(d.treinandoId || d.id) ? r : null; } catch (e) { return null; } }).filter(Boolean);
    }
    // consultor: só os eventos da agenda em que foi convocado (sem a lista dos outros convocados)
    if (esc && esc.consultor && linhas && ds === 'agenda') {
      linhas = linhas.map(r => { try { const d = JSON.parse(r.dados); const eu = (d.convocados || []).filter(c => esc.daEquipe({ nome: c.nome || c, mat: c.mat || c.matricula })); if (!eu.length) return null; return { dados: JSON.stringify({ id: d.id, tipo: d.tipo, titulo: d.titulo, dataInicio: d.dataInicio, dataFim: d.dataFim, horario: d.horario || '', local: d.local || '', modalidade: d.modalidade || '', status: d.status, instrutor: d.instrutor || '', convocados: eu, atualizadoEm: d.atualizadoEm }) }; } catch (e) { return null; } }).filter(Boolean);
    }
    // supervisor: ocorrências e treinamentos só da própria equipe; consultor: só os dele
    if (esc && linhas && (ds === 'ocorrencias' || ds === 'ativos' || ds === 'monitorias' || ds === 'ajustes')) {
      const idsVistos = new Set(), soDig = v => String(v ?? '').replace(/\.0+$/, '').replace(/\D/g, '').replace(/^0+/, '');
      const fbs = [];
      linhas = linhas.map(r => {
        try {
          const d = JSON.parse(r.dados);
          // pacote de monitorias importadas: entrega só as linhas da equipe (colunas 1 = nome, 2 = matrícula, 3 = supervisor, 6 = ID da ligação)
          if (ds === 'monitorias' && d.tipo === 'lote') { const dz = v => d.v === 2 && typeof v === 'number' ? (d.dic || [])[v] : v; d.linhas = (d.linhas || []).filter(l => esc.daEquipe({ nome: dz(l[1]), mat: dz(l[2]), supervisor: dz(l[3]) })); d.linhas.forEach(l => { const k = soDig(dz(l[6])); if (k) idsVistos.add(k); }); if (esc.consultor) { delete d.arquivo; } return d.linhas.length ? { dados: JSON.stringify(d) } : null; }
          // auditoria automática da IA: só as ligações da equipe / da própria pessoa (3 = agente, 2 = matrícula, 4 = supervisor)
          if (ds === 'monitorias' && d.tipo === 'loteia') { d.linhas = (d.linhas || []).filter(l => esc.daEquipe({ nome: l[3], mat: l[2], supervisor: l[4] })); return d.linhas.length ? { dados: JSON.stringify(d) } : null; }
          // feedbacks (importados e lançados): decididos depois, pelo ID das monitorias que a pessoa pode ver
          if (ds === 'monitorias' && (d.tipo === 'lotefb' || d.tipo === 'feedback')) { fbs.push(d); return null; }
          if (!esc.daEquipe(d)) return null;
          if (ds === 'monitorias') { const k = soDig(d.atendimento || (d.campos || {})['ID Ligação']); if (k) idsVistos.add(k); }
          return r;
        } catch (e) { return null; }
      }).filter(Boolean);
      // consultor: o próprio treinamento sem observações internas nem dados pessoais
      if (esc.consultor && ds === 'ativos') linhas = linhas.map(r => { try { const d = semPessoais(JSON.parse(r.dados)); delete d.obs; delete d.qualAntes; delete d.qualDepois; return { dados: JSON.stringify(d) }; } catch (e) { return null; } }).filter(Boolean);
      fbs.forEach(d => {
        if (d.tipo === 'feedback') { if (idsVistos.has(soDig(d.idMonitoria)) || esc.daEquipe(d)) linhas.push({ dados: JSON.stringify(d) }); return; }
        d.linhas = (d.linhas || []).filter(l => idsVistos.has(soDig(l[0]))); if (d.linhas.length) linhas.push({ dados: JSON.stringify(d) });
      });
    }
    partes.push(JSON.stringify(ds) + ':' + (linhas ? '[' + linhas.map(r => r.dados).join(',') + ']' : 'null'));
  }
  for (const v of VALORES) {
    const r = vals.find(x => x.chave === v);
    let txt = ac.ler[v] && r ? await montarValorTxt(env, v, r.dados) : 'null';
    if (v === 'quadro' && esc && txt !== 'null') txt = JSON.stringify(quadroDaEquipe(JSON.parse(txt), esc));
    // qualidade e consulta veem o BD sem dados pessoais (nascimento, endereço, contatos)
    if (v === 'quadro' && !esc && txt !== 'null' && (u.perfil === 'Qualidade' || u.perfil === 'Consulta')) { const q = JSON.parse(txt); q.itens = (q.itens || []).map(semPessoais); q.saidas = (q.saidas || []).map(semPessoais); q.bds = {}; txt = JSON.stringify(q); }
    // desligamentos: motivo só das pessoas da equipe
    if (v === 'motivos' && esc && txt !== 'null') { const mo = JSON.parse(txt), q2 = quadroDaEquipe(qObj, esc) || {}, ks = new Set(((q2.saidas) || []).map(c => c.chave).filter(Boolean)); txt = JSON.stringify(Object.fromEntries(Object.entries(mo || {}).filter(([k]) => ks.has(k)))); }
    // cadastro único: apelidos só das pessoas da equipe
    if (v === 'pessoas' && esc && txt !== 'null') { const pe = JSON.parse(txt) || {}; pe.apelidos = Object.fromEntries(Object.entries(pe.apelidos || {}).filter(([, m]) => esc.mats.has(String(m)))); pe.ignorar = []; txt = JSON.stringify(pe); }
    if (v === 'desempenho' && esc && txt !== 'null') { const d = JSON.parse(txt), inteiro = { modelos: d.modelos, dados: d.dados }; const memo = new Map(); d.dados = (d.dados || []).filter(x => esc.daEquipe(x)).map(x => { try { const pos = posicoesServidor(inteiro, x, memo); return pos ? { ...x, pos } : x; } catch (e) { return x; } }); if (esc.consultor) { d.importacoes = []; d.grupos = {}; delete d.metasMon; } txt = JSON.stringify(d); }
    partes.push(JSON.stringify(v) + ':' + txt);
  }
  const cab = { versao: await versao(env), usuario: { usuario: u.usuario, nome: u.nome, perfil: u.perfil, trocarSenha: !!u.trocar_senha }, permissoes: perm, acesso: ac, equipe: esc ? { supervisor: esc.supervisor || '', pessoas: esc.nomes.size, consultor: esc.consultor ? (esc.pessoa ? esc.pessoa.nome : '') : undefined } : null };
  return { __bruto: JSON.stringify(cab).slice(0, -1) + ',"datasets":{' + partes.join(',') + '}}' };
}
async function rotaSincronizar(env, u, req) {
  const corpo = await req.json();
  const perm = await permissoesDe(env, u.perfil), ac = acessoDe(u.perfil, perm);
  const esc = await escopoDe(env, u);
  const recusados = [], escritas = [];
  const listas = corpo.listas || {};
  let total = 0;
  for (const ds of DATASETS_LISTA) { const l = listas[ds]; if (l) total += (l.salvar || []).length + (l.apagar || []).length; }
  if (total > MAX_LOTE) throw new Erro(413, `Envie no máximo ${MAX_LOTE} registros por vez.`);
  for (const ds of DATASETS_LISTA) {
    const l = listas[ds]; if (!l || (!(l.salvar || []).length && !(l.apagar || []).length)) continue;
    const ids = [...(l.salvar || []).map(r => r && r.id), ...(l.apagar || [])].filter(x => typeof x === 'string' && x.length <= 80);
    const existentes = new Map((ids.length ? await todos(env, `SELECT id, atualizado_em, apagado, tipo FROM registros WHERE dataset = ? AND id IN (${ids.map(() => '?').join(',')})`, ds, ...ids) : []).map(r => [r.id, r]));
    for (const rec of (l.salvar || [])) {
      if (!rec || typeof rec.id !== 'string' || rec.id.length > 80) continue;
      const tipo = ds === 'analises' ? (rec.tipo === 'supervisao' ? 'supervisao' : 'treinamento') : null;
      const podeEsc = ds === 'analises' ? ac.escrever.analises.includes(tipo) : ac.escrever[ds];
      if (!podeEsc) { recusados.push({ ds, id: rec.id, motivo: 'sem permissão' }); continue; }
      if (esc && (ds === 'ocorrencias' || ds === 'ativos' || ds === 'monitorias' || ds === 'ajustes') && !esc.daEquipe(rec)) { recusados.push({ ds, id: rec.id, motivo: 'fora da sua equipe' }); continue; }
      const atual = existentes.get(rec.id);
      // plano de ação da coordenação: a coordenação só cria/altera o próprio plano; a decisão é da gerência
      if (ds === 'acoes' && (u.perfil === 'Coordenação' || rec.tipo === 'coord')) {
        let ant = null; if (atual && !atual.apagado) { const a0 = await um(env, 'SELECT dados FROM registros WHERE dataset = ? AND id = ?', ds, rec.id); try { ant = JSON.parse(a0.dados); } catch (e) { ant = null; } }
        if (u.perfil === 'Coordenação') {
          if (rec.tipo !== 'coord') { recusados.push({ ds, id: rec.id, motivo: 'a coordenação só grava o próprio plano' }); continue; }
          if (ant && ant.autor && ant.autor !== u.usuario) { recusados.push({ ds, id: rec.id, motivo: 'plano de outra pessoa' }); continue; }
          rec.autor = u.usuario; rec.decisao = ant ? ant.decisao || '' : ''; rec.decididoPor = ant ? ant.decididoPor || '' : ''; rec.decididoEm = ant ? ant.decididoEm || '' : ''; rec.obsGerencia = ant ? ant.obsGerencia || '' : '';
        } else if (ant) { rec.autor = ant.autor; if ((rec.decisao || '') !== (ant.decisao || '')) { rec.decididoPor = u.usuario; rec.decididoEm = agora(); } }
      }
      // pedido de ajuste: o consultor só cria/altera o próprio pedido enquanto pendente; a supervisão decide
      if (ds === 'ajustes') {
        if (u.perfil === 'Consultor') {
          if (rec.status !== 'pendente' || rec.decididoPor || rec.decididoEm) { recusados.push({ ds, id: rec.id, motivo: 'o consultor só envia pedidos pendentes' }); continue; }
          if (atual && !atual.apagado) { const ant = await um(env, 'SELECT dados FROM registros WHERE dataset = ? AND id = ?', ds, rec.id); try { if (JSON.parse(ant.dados).status !== 'pendente') { recusados.push({ ds, id: rec.id, motivo: 'pedido já decidido' }); continue; } } catch (e) { continue; } }
          rec.pedidoPor = u.usuario;
        } else if (!['pendente', 'aprovado', 'recusado'].includes(rec.status)) { recusados.push({ ds, id: rec.id, motivo: 'situação inválida' }); continue; }
        else if (rec.status !== 'pendente') { rec.decididoPor = u.usuario; }
      }
      if (atual && !atual.apagado && !ac.editar && !(ds === 'acoes' && ac.escrever.acoes)) { recusados.push({ ds, id: rec.id, motivo: 'sem permissão para editar' }); continue; }
      if (atual && ds === 'analises' && atual.tipo && atual.tipo !== tipo) { recusados.push({ ds, id: rec.id, motivo: 'tipo diferente' }); continue; }
      const quando = String(rec.atualizadoEm || rec.criadoEm || agora());
      if (atual && atual.atualizado_em > quando) continue; // o servidor já tem versão mais nova
      const txt = JSON.stringify(rec);
      if (txt.length > 200000) { recusados.push({ ds, id: rec.id, motivo: 'registro grande demais' }); continue; }
      escritas.push(env.DB.prepare('INSERT INTO registros (dataset, id, tipo, dados, atualizado_em, apagado, por) VALUES (?,?,?,?,?,0,?) ON CONFLICT(dataset, id) DO UPDATE SET tipo = excluded.tipo, dados = excluded.dados, atualizado_em = excluded.atualizado_em, apagado = 0, por = excluded.por')
        .bind(ds, rec.id, tipo, txt, quando, u.usuario));
    }
    for (const id of (l.apagar || [])) {
      const atual = existentes.get(String(id));
      if (!atual || atual.apagado) continue;
      // plano de ação da coordenação: só a gerência (ou o administrador) exclui; a coordenação não apaga nem o próprio
      if (ds === 'acoes') {
        const a0 = await um(env, 'SELECT dados FROM registros WHERE dataset = ? AND id = ?', ds, String(id)); let reg = null; try { reg = JSON.parse(a0.dados); } catch (e) { reg = null; }
        if (reg && reg.tipo === 'coord') {
          if (!['Gerência', 'Administrador'].includes(u.perfil)) { recusados.push({ ds, id, motivo: 'só a gerência exclui plano de ação' }); continue; }
          escritas.push(env.DB.prepare("UPDATE registros SET apagado = 1, dados = '{}', atualizado_em = ?, por = ? WHERE dataset = ? AND id = ?").bind(agora(), u.usuario, ds, String(id)));
          continue;
        }
      }
      const podeEsc = ds === 'analises' ? ac.escrever.analises.includes(atual.tipo) : ac.escrever[ds];
      if (!podeEsc || !ac.excluir) { recusados.push({ ds, id, motivo: 'sem permissão para excluir' }); continue; }
      escritas.push(env.DB.prepare("UPDATE registros SET apagado = 1, dados = '{}', atualizado_em = ?, por = ? WHERE dataset = ? AND id = ?").bind(agora(), u.usuario, ds, String(id)));
    }
  }
  for (const v of VALORES) {
    if (!Object.prototype.hasOwnProperty.call(corpo.valores || {}, v)) continue;
    if (!ac.escrever[v]) { recusados.push({ ds: v, motivo: 'sem permissão' }); continue; }
    let dados = corpo.valores[v];
    if (v === 'desempenho') { const atual = await lerValor(env, 'desempenho', null); if (atual) dados = mesclarDes(dados, atual); }
    if (v === 'pessoas') { const atual = await lerValor(env, 'pessoas', {}) || {}; const ap = { ...(atual.apelidos || {}) }; const ig = new Set(atual.ignorar || []);
      Object.entries((dados && dados.apelidos) || {}).forEach(([k, m]) => { if (typeof k === 'string' && k.length <= 120 && /^[\w.-]{1,30}$/.test(String(m))) ap[k] = String(m); });
      ((dados && dados.remover) || []).forEach(k => { delete ap[k]; ig.delete(k); }); ((dados && dados.ignorar) || []).forEach(k => { if (typeof k === 'string' && k.length <= 120) ig.add(k); });
      dados = { apelidos: ap, ignorar: [...ig].slice(0, 5000), atualizadoEm: agora() }; }
    if (v === 'bairros') { const atual = await lerValor(env, 'bairros', {}); for (const [c, bs] of Object.entries(dados || {})) atual[c] = [...new Set([...(atual[c] || []), ...(Array.isArray(bs) ? bs : [])])].slice(0, 2000); dados = atual; }
    const txt = JSON.stringify(dados);
    if (txt.length > (v === 'desempenho' ? 40e6 : 5e6)) { recusados.push({ ds: v, motivo: 'grande demais' }); continue; }
    escritas.push(...escritasValor(env, v, txt, u.usuario));
  }
  let ver = await versao(env);
  if (escritas.length) {
    ver += 1;
    escritas.push(env.DB.prepare('INSERT INTO valores (chave, dados, atualizado_em, por) VALUES (?,?,?,?) ON CONFLICT(chave) DO UPDATE SET dados = excluded.dados, atualizado_em = excluded.atualizado_em').bind('versao', String(ver), agora(), ''));
    escritas.push(env.DB.prepare('INSERT INTO log (quando, usuario, acao, detalhe) VALUES (?,?,?,?)').bind(agora(), u.usuario, 'salvou', Object.keys(listas).concat(Object.keys(corpo.valores || {})).join(',')));
    await env.DB.batch(escritas);
  }
  return { versao: ver, recusados };
}

/* ---------------- administrativo ---------------- */
function soAdmin(u) { if (u.perfil !== 'Administrador') throw new Erro(403, 'Somente o administrador.'); }
async function rotaAdmin(env, u, req, partes) {
  soAdmin(u);
  const m = req.method;
  if (partes[1] === 'usuarios') {
    if (m === 'GET') {
      const us = await todos(env, 'SELECT usuario, nome, perfil, ativo, trocar_senha, criado_em, atualizado_em FROM usuarios ORDER BY usuario');
      const cand = candidatosSup(await lerValor(env, 'quadro', null));
      const qd = await lerValor(env, 'quadro', null), pes = ((qd && qd.itens) || []).concat((qd && qd.saidas) || []);
      us.forEach(x => { if (x.perfil === 'Supervisão') x.equipe = acharSupervisor(x.nome, cand) || ''; if (x.perfil === 'Consultor') { const id = normU(x.usuario); const p = pes.find(c => (c.mat && normU(c.mat) === id) || (c.login && normU(c.login) === id)) || pes.find(c => normN(c.nome) === normN(x.nome)); x.equipe = p ? 'BD: ' + p.nome : ''; } });
      return { usuarios: us, supervisoresBD: cand };
    }
    if (m === 'POST') {
      const { usuario, nome, perfil, senha } = await req.json();
      const id = normU(usuario).replace(/\s+/g, '.');
      if (!/^[A-Z0-9._-]{3,40}$/.test(id)) throw new Erro(400, 'Usuário inválido (use letras, números, ponto ou traço).');
      if (!PERFIS.includes(perfil)) throw new Erro(400, 'Perfil inválido.');
      senhaValida(senha, id);
      if (await um(env, 'SELECT 1 FROM usuarios WHERE usuario = ?', id)) throw new Erro(400, 'Esse usuário já existe.');
      const sal = hex(crypto.getRandomValues(new Uint8Array(16)));
      await exec(env, 'INSERT INTO usuarios (usuario, nome, perfil, ativo, sal, hash, trocar_senha, sessao, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?)', id, String(nome || id).slice(0, 80), perfil, 1, sal, await hashSenha(env, senha, sal), 1, 0, agora(), agora());
      await registrar(env, u.usuario, 'criou-usuario', id + ' (' + perfil + ')');
      return { ok: true };
    }
    const alvo = normU(decodeURIComponent(partes[2] || ''));
    const existe = await um(env, 'SELECT usuario, perfil FROM usuarios WHERE usuario = ?', alvo);
    if (!existe) throw new Erro(404, 'Usuário não encontrado.');
    if (m === 'PATCH') {
      const b = await req.json();
      if (alvo === u.usuario && (b.perfil && b.perfil !== 'Administrador' || b.ativo === false)) throw new Erro(400, 'Você não pode tirar o próprio acesso de administrador.');
      if (b.perfil) { if (!PERFIS.includes(b.perfil)) throw new Erro(400, 'Perfil inválido.'); await exec(env, 'UPDATE usuarios SET perfil = ?, sessao = sessao + 1, atualizado_em = ? WHERE usuario = ?', b.perfil, agora(), alvo); }
      if (b.nome) await exec(env, 'UPDATE usuarios SET nome = ?, atualizado_em = ? WHERE usuario = ?', String(b.nome).slice(0, 80), agora(), alvo);
      if (typeof b.ativo === 'boolean') await exec(env, 'UPDATE usuarios SET ativo = ?, sessao = sessao + 1, atualizado_em = ? WHERE usuario = ?', b.ativo ? 1 : 0, agora(), alvo);
      if (b.senha) {
        senhaValida(b.senha, alvo);
        const sal = hex(crypto.getRandomValues(new Uint8Array(16)));
        await exec(env, 'UPDATE usuarios SET sal = ?, hash = ?, trocar_senha = 1, sessao = sessao + 1, atualizado_em = ? WHERE usuario = ?', sal, await hashSenha(env, b.senha, sal), agora(), alvo);
        await exec(env, 'DELETE FROM tentativas WHERE usuario = ?', alvo);
      }
      await registrar(env, u.usuario, 'alterou-usuario', alvo + ' ' + Object.keys(b).join(','));
      return { ok: true };
    }
    if (m === 'DELETE') {
      if (alvo === u.usuario) throw new Erro(400, 'Você não pode excluir o próprio usuário.');
      await exec(env, 'DELETE FROM usuarios WHERE usuario = ?', alvo);
      await registrar(env, u.usuario, 'excluiu-usuario', alvo);
      return { ok: true };
    }
  }
  if (partes[1] === 'permissoes') {
    if (m === 'GET') { const pf = await lerValor(env, 'perfis', {}); return { perfis: (pf._versao || 0) < PERFIS_VERSAO ? {} : pf, padrao: PERM_PADRAO }; }
    if (m === 'PUT') {
      const { perfis } = await req.json(); const limpo = { _versao: PERFIS_VERSAO };
      for (const p of ['Treinamento', 'Supervisão', 'Qualidade', 'Coordenação', 'Gerência', 'Consulta']) if (perfis && perfis[p]) limpo[p] = { abas: (perfis[p].abas || []).filter(a => TODAS_ABAS.includes(a)), botoes: (perfis[p].botoes || []).filter(b => TODOS_BOTOES.includes(b)), itens: [...TODAS_ABAS, ...TODOS_BOTOES] };
      await gravarValor(env, 'perfis', limpo, u.usuario); await subirVersao(env);
      await registrar(env, u.usuario, 'alterou-permissoes', '');
      return { ok: true };
    }
  }
  if (partes[1] === 'log' && m === 'GET') return { log: await todos(env, 'SELECT quando, usuario, acao, detalhe FROM log ORDER BY quando DESC LIMIT 200') };
  if (partes[1] === 'saude' && m === 'GET') return await rotaSaude(env);
  if (partes[1] === 'retencao' && m === 'PUT') {
    const b = await req.json().catch(() => ({})), r = {};
    Object.keys(RETENCAO_PADRAO).forEach(k => { const v = Math.round(+b[k]); r[k] = isFinite(v) && v >= 0 ? Math.min(v, k === 'logDias' ? 3650 : 240) : RETENCAO_PADRAO[k]; });
    if (r.logDias && r.logDias < 30) r.logDias = 30; // o registro de acessos precisa de pelo menos 30 dias
    await gravarValor(env, 'retencao', r, u.usuario); await registrar(env, u.usuario, 'alterou retenção', JSON.stringify(r));
    return { ok: true, retencao: r };
  }
  if (partes[1] === 'retencao' && partes[2] === 'aplicar' && m === 'POST') { const res = await aplicarRetencao(env, u.usuario); await registrar(env, u.usuario, 'aplicou retenção', JSON.stringify(res)); return { ok: true, res }; }
  if (partes[1] === 'backup' && partes[2] === 'r2' && m === 'POST') { const info = await copiaR2(env); if (!info) throw new Erro(400, 'O armazenamento R2 (ligação BACKUP) não está configurado.'); return { ok: true, info }; }
  if (partes[1] === 'backup' && partes[2] === 'baixado' && m === 'POST') { const b = await req.json().catch(() => ({})); const info = { em: agora(), onde: 'Arquivo baixado por ' + u.usuario, linhas: b.linhas || {} }; await gravarValor(env, 'ultimo_backup', info, u.usuario); await registrar(env, u.usuario, 'baixou cópia de segurança', ''); return { ok: true }; }
  throw new Erro(404, 'Rota não encontrada.');
}

/* ---------------- importações: histórico e desfazer ----------------
   Antes de gravar uma importação, o site chama /importacao/iniciar com os registros (ou o valor) que vão mudar.
   O servidor guarda uma cópia do que existe agora ("desfazer:<id>") e o histórico ("importacoes").
   Desfazer devolve a cópia (e apaga o que a importação criou). Só a última importação de cada tipo pode ser desfeita. */
const TIPOS_IMP = { monitorias: { ds: 'monitorias' }, feedbacks: { ds: 'monitorias' }, auditoria: { ds: 'monitorias' }, desempenho: { valores: ['desempenho'] }, bd: { valores: ['quadro', 'gestao', 'supervisores'] } };
async function lerRegistros(env, ds, ids) {
  const out = []; for (let i = 0; i < ids.length; i += 90) { const pd = ids.slice(i, i + 90); out.push(...await todos(env, `SELECT id, tipo, dados, atualizado_em, apagado FROM registros WHERE dataset = ? AND id IN (${pd.map(() => '?').join(',')})`, ds, ...pd)); }
  return out;
}
async function rotaImportacao(env, u, req, partes) {
  const perm = await permissoesDe(env, u.perfil), ac = acessoDe(u.perfil, perm);
  const podeTipo = t => { const c = TIPOS_IMP[t]; return !!c && (c.ds ? !!ac.escrever[c.ds] : !!ac.escrever[c.valores[0]]); };
  const hist = async () => (await lerValor(env, 'importacoes', [])) || [];
  if (partes[1] === undefined || partes[1] === '') {
    if (req.method !== 'GET') throw new Erro(405, 'Método não permitido.');
    const h = (await hist()).filter(x => u.perfil === 'Administrador' || podeTipo(x.tipo));
    const ultima = {}; h.forEach(x => { if (!x.desfeitaEm && !ultima[x.tipo]) ultima[x.tipo] = x.id; });
    return { importacoes: h.map(x => ({ ...x, podeDesfazer: !x.desfeitaEm && ultima[x.tipo] === x.id && x.temCopia && (u.perfil === 'Administrador' || x.por === u.usuario) })) };
  }
  if (partes[1] === 'iniciar' && req.method === 'POST') {
    const c = await req.json().catch(() => ({})); const t = String(c.tipo || '');
    if (!podeTipo(t)) throw new Erro(403, 'Sem permissão para esta importação.');
    const cfg = TIPOS_IMP[t], id = 'imp-' + Date.now().toString(36) + '-' + hex(crypto.getRandomValues(new Uint8Array(3)));
    let copia = null, tam = 0;
    if (cfg.ds) {
      const ids = [...new Set((Array.isArray(c.ids) ? c.ids : []).filter(x => typeof x === 'string' && x.length <= 80))].slice(0, 3000);
      const ex = await lerRegistros(env, cfg.ds, ids); const tem = new Set(ex.filter(r => !r.apagado).map(r => r.id));
      copia = { ds: cfg.ds, antes: ex.filter(r => !r.apagado).map(r => ({ id: r.id, tipo: r.tipo, dados: r.dados, atualizado_em: r.atualizado_em })), novos: ids.filter(x => !tem.has(x)) };
    } else {
      copia = { valores: {} };
      for (const v of cfg.valores) { const r = await um(env, 'SELECT dados FROM valores WHERE chave = ?', v); copia.valores[v] = r ? await montarValorTxt(env, v, r.dados) : 'null'; }
    }
    const txt = JSON.stringify(copia); tam = txt.length;
    const temCopia = tam <= 60e6;
    const st = temCopia ? escritasValor(env, 'desfazer:' + id, txt, u.usuario) : [];
    const h = await hist();
    const item = { id, tipo: t, arquivo: String(c.arquivo || '').slice(0, 200), resumo: String(c.resumo || '').slice(0, 400), meses: (Array.isArray(c.meses) ? c.meses : []).map(String).slice(0, 36), linhas: +c.linhas || 0, por: u.usuario, nome: u.nome, em: agora(), temCopia, tamanho: tam };
    const nova = [item, ...h].slice(0, 60);
    // só as 8 cópias mais recentes ficam guardadas (o histórico continua)
    const manter = new Set(nova.filter(x => x.temCopia && !x.desfeitaEm).slice(0, 8).map(x => x.id));
    nova.forEach(x => { if (x.temCopia && !manter.has(x.id)) x.temCopia = false; });
    st.push(...escritasValor(env, 'importacoes', JSON.stringify(nova), u.usuario));
    for (const x of h) if (!manter.has(x.id)) st.push(env.DB.prepare("DELETE FROM valores WHERE chave = ? OR chave LIKE ?").bind('desfazer:' + x.id, 'desfazer:' + x.id + '::%'));
    await env.DB.batch(st);
    await registrar(env, u.usuario, 'importou', t + ' · ' + item.arquivo);
    return { id };
  }
  if (partes[2] === 'desfazer' && req.method === 'POST') {
    const id = String(partes[1] || ''), h = await hist(), it = h.find(x => x.id === id);
    if (!it) throw new Erro(404, 'Importação não encontrada.');
    if (!podeTipo(it.tipo) || (u.perfil !== 'Administrador' && it.por !== u.usuario)) throw new Erro(403, 'Só quem importou (ou o administrador) pode desfazer.');
    const ultima = h.find(x => x.tipo === it.tipo && !x.desfeitaEm);
    if (!ultima || ultima.id !== id) throw new Erro(400, 'Só a importação mais recente deste tipo pode ser desfeita.');
    const copia = await lerValor(env, 'desfazer:' + id, null); if (!copia) throw new Erro(400, 'A cópia desta importação não está mais guardada.');
    const st = []; let n = 0;
    if (copia.ds) {
      // o que a importação criou sai; o que existia antes volta como era
      const voltam = new Set(copia.antes.map(r => r.id));
      // registros gravados pela importação que não existiam antes (inclui os que ela criou com outro id no mesmo pacote)
      for (const nid of copia.novos || []) { st.push(env.DB.prepare("UPDATE registros SET apagado = 1, dados = '{}', atualizado_em = ?, por = ? WHERE dataset = ? AND id = ?").bind(agora(), u.usuario, copia.ds, nid)); n++; }
      for (const r of copia.antes) { st.push(env.DB.prepare('INSERT INTO registros (dataset, id, tipo, dados, atualizado_em, apagado, por) VALUES (?,?,?,?,?,0,?) ON CONFLICT(dataset, id) DO UPDATE SET tipo = excluded.tipo, dados = excluded.dados, atualizado_em = excluded.atualizado_em, apagado = 0, por = excluded.por').bind(copia.ds, r.id, r.tipo, r.dados, agora(), u.usuario)); n++; }
      void voltam;
    } else for (const [valor, txt0] of Object.entries(copia.valores || {})) {
      let txt = txt0 || 'null';
      if (valor === 'desempenho' && txt !== 'null') { const d = JSON.parse(txt); const t0 = agora(); d.grupos = d.grupos || {}; // tudo o que a cópia tem passa a valer como "mais novo"
        const atual = await lerValor(env, 'desempenho', null); const kOf = x => x.fonte + '|' + x.mes + '|' + (x.op || '');
        const tem = new Set((d.dados || []).map(kOf)); Object.keys(d.grupos).forEach(k => { d.grupos[k] = t0; }); tem.forEach(k => { d.grupos[k] = t0; });
        ((atual && atual.dados) || []).forEach(x => { const k = kOf(x); if (!tem.has(k)) d.grupos[k] = t0; }); // grupo criado pela importação: vazio = apagado de propósito
        txt = JSON.stringify(d); }
      if (txt === 'null') st.push(env.DB.prepare('DELETE FROM valores WHERE chave = ? OR chave LIKE ?').bind(valor, valor + '::%'));
      else st.push(...escritasValor(env, valor, txt, u.usuario));
      n++;
    }
    it.desfeitaEm = agora(); it.desfeitaPor = u.usuario; it.temCopia = false;
    st.push(...escritasValor(env, 'importacoes', JSON.stringify(h), u.usuario));
    st.push(env.DB.prepare('DELETE FROM valores WHERE chave = ? OR chave LIKE ?').bind('desfazer:' + id, 'desfazer:' + id + '::%'));
    const ver = (await versao(env)) + 1;
    st.push(env.DB.prepare('INSERT INTO valores (chave, dados, atualizado_em, por) VALUES (?,?,?,?) ON CONFLICT(chave) DO UPDATE SET dados = excluded.dados, atualizado_em = excluded.atualizado_em').bind('versao', String(ver), agora(), ''));
    for (let i = 0; i < st.length; i += 80) await env.DB.batch(st.slice(i, i + 80));
    await registrar(env, u.usuario, 'desfez importação', it.tipo + ' · ' + it.arquivo);
    return { ok: true, alterados: n };
  }
  throw new Erro(404, 'Rota não encontrada.');
}

/* ---------------- erros da tela (para o administrador ver o que quebrou) ---------------- */
const errosPorUsuario = new Map();
async function rotaErro(env, u, req) {
  const hora = Math.floor(Date.now() / 36e5), k = u.usuario + '|' + hora, n = (errosPorUsuario.get(k) || 0) + 1; errosPorUsuario.set(k, n);
  if (errosPorUsuario.size > 2000) errosPorUsuario.clear();
  if (n > 20) return { ok: true, ignorado: true }; // no máximo 20 por pessoa por hora
  const c = await req.json().catch(() => ({}));
  const limpa = t => String(t || '').replace(/[\r\n\t]+/g, ' ').replace(/\d{11}/g, '***').slice(0, 220); // sem números longos (CPF, telefone)
  await registrar(env, u.usuario, c.tipo === 'sinc' ? 'falha-sinc' : 'erro-tela', `${limpa(c.msg)} · ${limpa(c.onde).slice(0, 60)} · ${limpa(c.versao).slice(0, 20)}`);
  return { ok: true };
}

/* ---------------- retenção (LGPD), saúde e cópia de segurança ---------------- */
// padrão: nada é apagado (0 = guardar para sempre). Só apaga se o administrador definir um prazo.
const RETENCAO_PADRAO = { monitoriasMeses: 0, desempenhoMeses: 0, desligadosMeses: 0, logDias: 0, formacaoContatoMeses: 0 };
const mesesAtras = n => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - n); return d.toISOString().slice(0, 7); };
async function aplicarRetencao(env, por) {
  const r = { ...RETENCAO_PADRAO, ...((await lerValor(env, 'retencao', {})) || {}) }, res = { log: 0, monitorias: 0, desempenho: 0, desligados: 0, formacao: 0 };
  let mudou = false;
  if (r.logDias > 0) { const corte = new Date(Date.now() - r.logDias * 864e5).toISOString(); const x = await um(env, 'SELECT COUNT(*) AS n FROM log WHERE quando < ?', corte); res.log = (x && x.n) || 0; if (res.log) await exec(env, 'DELETE FROM log WHERE quando < ?', corte); }
  if (r.monitoriasMeses > 0) {
    const corte = mesesAtras(r.monitoriasMeses), st = [];
    const regs = await todos(env, "SELECT id, dados FROM registros WHERE dataset = 'monitorias' AND apagado = 0");
    for (const x of regs) {
      let d; try { d = JSON.parse(x.dados); } catch (e) { continue; }
      const velho = d.tipo === 'lote' ? (d.mes && d.mes < corte) : d.tipo === 'lotefb' || d.tipo === 'loteia' ? (String(d.importadoEm || '').slice(0, 7) < corte) : (d.data && String(d.data).slice(0, 7) < corte);
      if (velho) { st.push(env.DB.prepare("UPDATE registros SET apagado = 1, dados = '{}', atualizado_em = ?, por = ? WHERE dataset = 'monitorias' AND id = ?").bind(agora(), por, x.id)); res.monitorias++; }
    }
    for (let i = 0; i < st.length; i += 80) await env.DB.batch(st.slice(i, i + 80));
    if (st.length) mudou = true;
  }
  if (r.desempenhoMeses > 0) {
    const d = await lerValor(env, 'desempenho', null);
    if (d && Array.isArray(d.dados)) { const corte = mesesAtras(r.desempenhoMeses), t0 = agora(), kOf = x => x.fonte + '|' + x.mes + '|' + (x.op || ''); const fora = d.dados.filter(x => x.mes && x.mes < corte);
      if (fora.length) { d.grupos = d.grupos || {}; fora.forEach(x => { d.grupos[kOf(x)] = t0; }); d.dados = d.dados.filter(x => !(x.mes && x.mes < corte)); res.desempenho = fora.length; const st = escritasValor(env, 'desempenho', JSON.stringify(d), por); await env.DB.batch(st); mudou = true; } }
  }
  if (r.desligadosMeses > 0) {
    const q = await lerValor(env, 'quadro', null);
    if (q && Array.isArray(q.saidas)) { const corte = mesesAtras(r.desligadosMeses); const sai = q.saidas.filter(c => (c.desligamento || c.detectadoEm || '9999').slice(0, 7) < corte);
      if (sai.length) { const ks = new Set(sai.map(c => c.chave)); q.saidas = q.saidas.filter(c => !ks.has(c.chave)); res.desligados = sai.length; await env.DB.batch(escritasValor(env, 'quadro', JSON.stringify(q), por));
        const mo = await lerValor(env, 'motivos', null); if (mo) { ks.forEach(k => { delete mo[k]; }); await gravarValor(env, 'motivos', mo, por); } mudou = true; } }
  }
  if (r.formacaoContatoMeses > 0) {
    const corte = mesesAtras(r.formacaoContatoMeses), st = [];
    const regs = await todos(env, "SELECT id, dados FROM registros WHERE dataset = 'formacao' AND apagado = 0");
    for (const x of regs) { let d; try { d = JSON.parse(x.dados); } catch (e) { continue; } const fim = String(d.dataFim || d.dataInicio || '').slice(0, 7);
      if (fim && fim < corte && !d.anonimizadoEm) { const c = semPessoais(d); c.anonimizadoEm = agora(); st.push(env.DB.prepare('UPDATE registros SET dados = ?, atualizado_em = ?, por = ? WHERE dataset = ? AND id = ?').bind(JSON.stringify(c), agora(), por, 'formacao', x.id)); res.formacao++; } }
    for (let i = 0; i < st.length; i += 80) await env.DB.batch(st.slice(i, i + 80));
    if (st.length) mudou = true;
  }
  if (mudou) await subirVersao(env);
  await gravarValor(env, 'retencao_ultima', { em: agora(), por, res }, por);
  return res;
}
// cópia de segurança diária no Cloudflare R2 (ligação "BACKUP"); guarda as 14 mais recentes
async function copiaR2(env) {
  if (!env.BACKUP || typeof env.BACKUP.put !== 'function') return null;
  const dump = { servico: 'treinamento-inovacao-casa', em: agora(), tabelas: {} };
  for (const t of TABELAS_MIG) dump.tabelas[t] = await todos(env, `SELECT * FROM ${t}`);
  const corpo = new Blob([JSON.stringify(dump)]).stream().pipeThrough(new CompressionStream('gzip'));
  const nome = 'backup-' + agora().slice(0, 10) + '.json.gz';
  await env.BACKUP.put(nome, await new Response(corpo).arrayBuffer());
  // as cópias antigas ficam guardadas; só são apagadas se a variável BACKUPS_GUARDAR (número) for definida
  const guardar = +env.BACKUPS_GUARDAR || 0;
  if (guardar > 0) { const lista = await env.BACKUP.list({ prefix: 'backup-' }); const velhos = (lista.objects || []).map(o => o.key).sort().slice(0, -guardar); for (const k of velhos) await env.BACKUP.delete(k); }
  const info = { em: agora(), onde: 'Cloudflare R2', arquivo: nome, linhas: Object.fromEntries(Object.entries(dump.tabelas).map(([k, v]) => [k, v.length])) };
  await gravarValor(env, 'ultimo_backup', info, 'sistema');
  return info;
}
async function rotaSaude(env) {
  const desde = new Date(Date.now() - 864e5).toISOString(), c = {};
  for (const t of TABELAS_MIG) c[t] = ((await um(env, `SELECT COUNT(*) AS n FROM ${t}`)) || {}).n || 0;
  const cont = async a => ((await um(env, 'SELECT COUNT(*) AS n FROM log WHERE acao = ? AND quando >= ?', a, desde)) || {}).n || 0;
  return { contagem: c, logins24h: await cont('login'), falhasLogin24h: await cont('login-falhou'), errosTela24h: await cont('erro-tela'), falhasSinc24h: await cont('falha-sinc'),
    erros: await todos(env, "SELECT quando, usuario, acao, detalhe FROM log WHERE acao IN ('erro-tela','falha-sinc') ORDER BY quando DESC LIMIT 60"),
    ultimoBackup: await lerValor(env, 'ultimo_backup', null), retencao: { ...RETENCAO_PADRAO, ...((await lerValor(env, 'retencao', {})) || {}) }, retencaoUltima: await lerValor(env, 'retencao_ultima', null),
    r2: !!(env.BACKUP && env.BACKUP.put), interno: !!env.INTERNO };
}

/* ---------------- diagnóstico (não mostra nenhum valor secreto) ---------------- */
async function diagnostico(env) {
  const d = { servico: 'treinamento-inovacao-casa', versao_codigo: '2026-12-09-v25', interno: !!env.INTERNO, ia_ligada: !!(env.AI && env.AI.run), banco_ligado: !!(env.DB && env.DB.prepare), tabelas: [], segredo_sessao: !!(env.SEGREDO_SESSAO && env.SEGREDO_SESSAO.length >= 20), pimenta: !!env.PIMENTA, origens: String(env.ORIGENS || '') };
  if (d.banco_ligado) {
    try { await garantirTabelas(env); } catch (e) { d.erro_criar_tabelas = String(e.message || e).slice(0, 200); }
    for (const t of ['usuarios', 'registros', 'valores', 'tentativas', 'log']) {
      try { await um(env, `SELECT 1 AS x FROM ${t} LIMIT 1`); d.tabelas.push(t); } catch (e) { d.erro_banco = String(e.message || e).slice(0, 200); }
    }
  }
  if (d.tabelas.includes('valores')) { try { const mp = await um(env, "SELECT dados FROM valores WHERE chave = 'migrado_para'"); if (mp) d.migrado_para = JSON.parse(mp.dados); } catch (e) { /* sem aviso */ } }
  const faltam = ['usuarios', 'registros', 'valores', 'tentativas', 'log'].filter(t => !d.tabelas.includes(t));
  d.problemas = [];
  if (!d.banco_ligado) d.problemas.push('O banco não está ligado: em Settings → Bindings, adicione D1 com o nome DB.');
  else if (faltam.length) d.problemas.push('Faltam tabelas no banco (' + faltam.join(', ') + '): rode o schema.sql no Console do D1.');
  if (!d.segredo_sessao) d.problemas.push('Falta o segredo SEGREDO_SESSAO (mínimo 20 caracteres) em Settings → Variables and Secrets.');
  if (!d.pimenta) d.problemas.push('Falta o segredo PIMENTA em Settings → Variables and Secrets.');
  if (!d.origens) d.problemas.push('Falta a variável ORIGENS com o endereço do site.');
  d.ok = d.problemas.length === 0;
  return d;
}

/* ---------------- entrada ---------------- */
function cors(env, req) {
  const origem = req.headers.get('Origin') || '';
  const permitidas = String(env.ORIGENS || 'https://emersonaraujodefreitas.github.io').split(',').map(s => s.trim()).filter(Boolean);
  const ok = !!origem && origemPermitida(env, origem);
  return { 'Access-Control-Allow-Origin': ok ? origem : (permitidas.find(p => !p.includes('*')) || ''), 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'Authorization,Content-Type,X-Dispositivo', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
}
const resposta = (env, req, corpo, status = 200) => new Response(corpo && corpo.__bruto ? corpo.__bruto : JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains', 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'", 'Cross-Origin-Resource-Policy': 'cross-origin', ...cors(env, req) } });

/* ---------------- IA: avaliação do plano de ação da coordenação ----------------
   Usa o Workers AI do Cloudflare (ligação "AI" no worker). Sem a ligação, responde 501 e o site
   usa a avaliação por regras. O texto vai só para o Workers AI da própria conta. */
async function rotaIAPlano(env, u, req) {
  if (!['Coordenação', 'Gerência', 'Administrador'].includes(u.perfil)) throw new Erro(403, 'Sem permissão.');
  if (!env.AI || typeof env.AI.run !== 'function') throw new Erro(501, 'IA não configurada no servidor.');
  const txt = await req.text(); if (txt.length > 12000) throw new Erro(413, 'Plano grande demais.');
  let c; try { c = JSON.parse(txt); } catch (e) { throw new Erro(400, 'Dados inválidos.'); }
  const lim = (v, n) => String(v ?? '').slice(0, n);
  const p = c.plano || {}, ctx = c.contexto || {};
  const prompt = `Você avalia planos de ação de uma central de atendimento educacional (captação e permanência de alunos).
Indicador alvo: ${lim(p.indicador, 80)} · operação: ${lim(p.op, 20)} · valor atual: ${lim(ctx.atual, 30)} · valor do mês anterior: ${lim(ctx.anterior, 30)} · meta proposta: ${lim(p.meta, 30)}
Causa raiz informada: ${lim(p.causa, 1200)}
Ações: ${lim(p.acoes, 2500)}
Responsável: ${lim(p.resp, 80)} · prazo: ${lim(p.prazo, 20)} (hoje ${agora().slice(0, 10)})
Acompanhamento: ${lim(p.acomp, 800)}
Responda SOMENTE com JSON: {"taxa": número de 0 a 100 com a chance estimada de o plano atingir a meta no prazo, "fortes": [até 3 frases curtas], "riscos": [até 3 frases curtas], "sugestoes": [até 3 frases curtas]}. Português do Brasil. Seja rigoroso: comece de 0 e só some pelo que está escrito de forma concreta. Sem causa raiz com dados, sem ações com prazo e responsável ou sem acompanhamento com frequência, a taxa fica abaixo de 20. Meta que não melhora o indicador fica abaixo de 10. Textos curtos, genéricos ou sem sentido valem 0. Só passe de 70 com causa apoiada em números, 3 ou mais ações específicas e acompanhamento semanal.`;
  const r = await env.AI.run(env.MODELO_IA || '@cf/meta/llama-3.1-8b-instruct', { messages: [{ role: 'user', content: prompt }], max_tokens: 500 });
  const bruto = String((r && (r.response || r.result || '')) || ''), m = bruto.match(/\{[\s\S]*\}/);
  let j = null; try { j = m ? JSON.parse(m[0]) : null; } catch (e) { j = null; }
  if (!j || !isFinite(+j.taxa)) throw new Erro(502, 'A IA não devolveu uma avaliação válida.');
  const lista = x => (Array.isArray(x) ? x : []).slice(0, 3).map(t => lim(t, 240));
  await registrar(env, u.usuario, 'avaliou plano com IA', lim(p.indicador, 80));
  return { taxa: Math.max(0, Math.min(100, Math.round(+j.taxa))), fortes: lista(j.fortes), riscos: lista(j.riscos), sugestoes: lista(j.sugestoes), modelo: env.MODELO_IA || '@cf/meta/llama-3.1-8b-instruct' };
}

/* ---------------- migração para um servidor interno (rede da empresa) ----------------
   exportar/contagem: lidos pelo administrador no servidor de origem.
   importar: só existe no servidor interno (env.INTERNO) e exige o administrador logado nele.
   concluir: grava para onde o site foi (todos os navegadores que abrirem o site de fora vão para o interno).
   limpar: apaga os dados deste servidor depois de concluída a migração (fica só o administrador e o aviso). */
const TABELAS_MIG = ['usuarios', 'registros', 'valores', 'log'];
async function rotaMigracao(env, u, req, partes) {
  soAdmin(u);
  const acao = partes[1], m = req.method, url = new URL(req.url);
  if (acao === 'contagem' && m === 'GET') { const c = {}; for (const t of TABELAS_MIG) c[t] = ((await um(env, `SELECT COUNT(*) AS n FROM ${t}`)) || {}).n || 0; return { contagem: c, migrado_para: await lerValor(env, 'migrado_para', '') }; }
  if (acao === 'exportar' && m === 'GET') {
    const t = url.searchParams.get('tabela'); if (!TABELAS_MIG.includes(t)) throw new Erro(400, 'Tabela inválida.');
    const depois = Math.max(0, +url.searchParams.get('depois') || 0), lim = Math.min(400, Math.max(1, +url.searchParams.get('limite') || 200));
    const linhas = await todos(env, `SELECT rowid AS _r, * FROM ${t} WHERE rowid > ? ORDER BY rowid LIMIT ?`, depois, lim);
    if (t === 'usuarios') linhas.forEach(l => { l.sessao = 0; });
    await registrar(env, u.usuario, 'exportou para migração', t + ' a partir de ' + depois);
    return { linhas, proximo: linhas.length === lim ? linhas[linhas.length - 1]._r : null };
  }
  if (acao === 'importar' && m === 'POST') {
    const c = await req.json().catch(() => ({})), t = c.tabela;
    // no externo só serve para restaurar uma cópia de segurança (com a confirmação escrita)
    if (!env.INTERNO && c.restaurar !== 'RESTAURAR') throw new Erro(404, 'Rota não encontrada.'); if (!TABELAS_MIG.includes(t)) throw new Erro(400, 'Tabela inválida.');
    const COLS = { usuarios: ['usuario', 'nome', 'perfil', 'ativo', 'sal', 'hash', 'trocar_senha', 'sessao', 'criado_em', 'atualizado_em'], registros: ['dataset', 'id', 'tipo', 'dados', 'atualizado_em', 'apagado', 'por'], valores: ['chave', 'dados', 'atualizado_em', 'por'], log: ['quando', 'usuario', 'acao', 'detalhe'] }[t];
    if (c.limpar) await exec(env, t === 'usuarios' ? 'DELETE FROM usuarios WHERE usuario <> ?' : `DELETE FROM ${t}`, ...(t === 'usuarios' ? [u.usuario] : []));
    const st = [];
    for (const l of (Array.isArray(c.linhas) ? c.linhas : []).slice(0, 400)) {
      if (t === 'usuarios' && l.usuario === u.usuario) continue; // quem está migrando mantém a própria senha deste servidor
      if (t === 'valores' && l.chave === 'migrado_para') continue;
      st.push(env.DB.prepare(`INSERT OR REPLACE INTO ${t} (${COLS.join(',')}) VALUES (${COLS.map(() => '?').join(',')})`).bind(...COLS.map(k => l[k] === undefined ? null : l[k])));
    }
    if (st.length) await env.DB.batch(st);
    return { ok: true, gravados: st.length };
  }
  if (acao === 'concluir' && m === 'POST') {
    const c = await req.json().catch(() => ({})), d = String(c.destino || '').trim();
    if (!/^https?:\/\/[^\s/]+/.test(d)) throw new Erro(400, 'Endereço inválido.');
    await gravarValor(env, 'migrado_para', d, u.usuario); await registrar(env, u.usuario, 'migrou o site para', d);
    return { ok: true };
  }
  if (acao === 'reverter' && m === 'POST') { await exec(env, "DELETE FROM valores WHERE chave = 'migrado_para'"); await registrar(env, u.usuario, 'voltou a usar este servidor', ''); return { ok: true }; }
  if (acao === 'limpar' && m === 'POST') {
    const c = await req.json().catch(() => ({}));
    if (c.confirmar !== 'APAGAR TUDO') throw new Erro(400, 'Confirmação inválida.');
    const destino = await lerValor(env, 'migrado_para', ''); if (!destino) throw new Erro(400, 'Conclua a migração antes de apagar os dados deste servidor.');
    const antes = {}; for (const t of TABELAS_MIG) antes[t] = ((await um(env, `SELECT COUNT(*) AS n FROM ${t}`)) || {}).n || 0;
    await env.DB.batch([env.DB.prepare('DELETE FROM registros'), env.DB.prepare("DELETE FROM valores WHERE chave <> 'migrado_para'"), env.DB.prepare('DELETE FROM log'), env.DB.prepare('DELETE FROM tentativas'), env.DB.prepare('DELETE FROM usuarios WHERE usuario <> ?').bind(u.usuario)]);
    await registrar(env, u.usuario, 'apagou os dados deste servidor após a migração', destino);
    return { ok: true, apagados: antes };
  }
  throw new Erro(404, 'Rota não encontrada.');
}

export default {
  // tarefa diária (Cron Trigger do Cloudflare ou relógio do servidor interno): cópia de segurança e retenção
  async scheduled(evento, env, ctx) {
    const tarefa = (async () => { await garantirTabelas(env); try { await copiaR2(env); } catch (e) { await registrar(env, 'sistema', 'falha-backup', String(e.message || e)); } try { await aplicarRetencao(env, 'sistema'); } catch (e) { await registrar(env, 'sistema', 'falha-retencao', String(e.message || e)); } })();
    if (ctx && ctx.waitUntil) ctx.waitUntil(tarefa); else await tarefa;
  },
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env, req) });
    try {
      const origem = req.headers.get('Origin');
      // a mensagem mostra a origem recusada para facilitar incluir o endereço novo em ORIGENS
      if (origem && !origemPermitida(env, origem)) throw new Erro(403, 'Origem não permitida: ' + origem.slice(0, 120) + '. Inclua esse endereço na variável ORIGENS do Worker.');
      // corpo grande demais é recusado antes de ler (o maior envio legítimo é o histórico do desempenho)
      if (+(req.headers.get('Content-Length') || 0) > 45e6) throw new Erro(413, 'Envio grande demais.');
      if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) throw new Erro(405, 'Método não permitido.');
      const partes = new URL(req.url).pathname.replace(/^\/+|\/+$/g, '').split('/');
      const rota = partes[0];
      if (rota === '' || rota === 'saude') return resposta(env, req, await diagnostico(env));
      await garantirAdmin(env);
      if (rota === 'login' && req.method === 'POST') return resposta(env, req, await rotaLogin(env, req));
      const u = await autenticar(env, req);
      if (u.trocar_senha && rota !== 'senha') throw new Erro(403, 'Troque a senha para continuar.');
      if (rota === 'senha' && req.method === 'POST') return resposta(env, req, await rotaTrocarSenha(env, u, req));
      // LGPD: registra quem abriu a ficha de um consultor
      if (rota === 'acesso-ficha' && req.method === 'POST') { const c = await req.json().catch(() => ({})); await registrar(env, u.usuario, 'abriu ficha', String(c.nome || '').slice(0, 120)); return resposta(env, req, { ok: true }); }
      if (rota === 'renovar' && req.method === 'POST') return resposta(env, req, { token: await criarSessao(env, u, false, req) });
      if (rota === 'versao' && req.method === 'GET') return resposta(env, req, { versao: await versao(env) });
      if (rota === 'estado' && req.method === 'GET') return resposta(env, req, await rotaEstado(env, u));
      if (rota === 'sincronizar' && req.method === 'POST') return resposta(env, req, await rotaSincronizar(env, u, req));
      if (rota === 'admin') return resposta(env, req, await rotaAdmin(env, u, req, partes));
      if (rota === 'migracao') return resposta(env, req, await rotaMigracao(env, u, req, partes));
      if (rota === 'ia-plano' && req.method === 'POST') return resposta(env, req, await rotaIAPlano(env, u, req));
      if (rota === 'importacao' || rota === 'importacoes') return resposta(env, req, await rotaImportacao(env, u, req, partes));
      if (rota === 'erro' && req.method === 'POST') return resposta(env, req, await rotaErro(env, u, req));
      throw new Erro(404, 'Rota não encontrada.');
    } catch (e) {
      const status = e.status || 500;
      if (status === 500) console.error(e);
      return resposta(env, req, { erro: status === 500 ? 'Erro no servidor.' : e.message }, status);
    }
  }
};
