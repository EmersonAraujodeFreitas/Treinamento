/* =========================================================
   Inovação Casa · Treinamento — acesso e sincronização com o servidor
   - Usuário e senha conferidos no SERVIDOR (Cloudflare Worker + D1)
   - O servidor só entrega os dados que o perfil pode ver e recusa
     gravações sem permissão; nada fica guardado no GitHub
   - Alterações vão para o servidor e chegam para quem estiver com o
     site aberto em poucos segundos
   ========================================================= */
(function () {
'use strict';

// app do Power Apps: os dados vêm do Dataverse pela ponte (powerapps/ponte), e a entrada é pela conta Microsoft
const PONTE = window.PONTE_DV || null;
const API = PONTE ? 'power-apps' : String(window.TREINAMENTO_API || localStorage.getItem('inovacao_api_url') || '').replace(/\/+$/, '');
const VERSAO_APP = document.currentScript ? (document.currentScript.src.split('?v=')[1] || '') : '';
const DS = {
  formacao: 'inovacao_treinamento_registros_v1', ativos: 'inovacao_treinamento_ativos_v1', analises: 'inovacao_treinamento_analises_v1', ocorrencias: 'inovacao_treinamento_ocorrencias_v1', monitorias: 'inovacao_treinamento_monitorias_v1', agenda: 'inovacao_treinamento_agenda_v1', admissao: 'inovacao_treinamento_admissao_v1', desempenho: 'inovacao_treinamento_desempenho_v1', acoes: 'inovacao_treinamento_acoes_v1', ajustes: 'inovacao_treinamento_ajustes_v1', motivos: 'inovacao_treinamento_motivos_v1',
  pessoas: 'inovacao_treinamento_pessoas_v1', quadro: 'inovacao_treinamento_quadro_v1', gestao: 'inovacao_treinamento_gestao_v1', supervisores: 'inovacao_treinamento_supervisores_v1', bairros: 'inovacao_treinamento_bairros_v1', meta: 'inovacao_treinamento_meta_v1'
};
const LISTAS = ['formacao', 'ativos', 'analises', 'ocorrencias', 'monitorias', 'agenda', 'admissao', 'acoes', 'ajustes'], VALORES = ['quadro', 'gestao', 'supervisores', 'bairros', 'meta', 'desempenho', 'motivos', 'pessoas'];
const CHAVE_DS = Object.fromEntries(Object.entries(DS).map(([k, v]) => [v, k]));
const K_SESSAO = 'inovacao_sessao_v2', K_PEND = 'inovacao_pendentes_v2', K_MIGRADO = 'inovacao_migrado_v2';
const PERFIS = ['Treinamento', 'Supervisão', 'Qualidade', 'Coordenação', 'Gerência', 'Consulta', 'Consultor', 'Administrador'];
const PERFIL_DESC = {
  'Treinamento': 'Formação inicial completa (cadastro, análise do treinamento, base), reciclagens dos ativos e ocorrências.',
  'Supervisão': 'Só a própria equipe: painel, ficha dos consultores, ocorrências, análise da experiência e treinamentos da equipe. A equipe é ligada sozinha pelo nome completo no BD ADM.',
  'Qualidade': 'Monitores: lançam monitorias e feedbacks de todas as equipes, veem desempenho e o resumo executivo.',
  'Consultor': 'Só o próprio resultado: indicadores do mês, quartil, monitorias e feedbacks. Não edita nem filtra nada e não vê dados de outras pessoas.',
  'Coordenação': 'Coordenadores: visão consolidada da qualidade, oportunidades e desempenho, e as guias de Treinamento, Qualidade e Supervisão para consulta.',
  'Gerência': 'Gerentes e coordenadores: veem tudo (todas as equipes, indicadores e o quadro de gestão do BD ADM), sem alterar dados.',
  'Consulta': 'Só indicadores: painel e dashboards, sem dados sensíveis.',
  'Administrador': 'Tudo, inclusive usuários, importação do BD e publicação.'
};
const ITENS = {
  abas: [['cadastro', 'Formação · Cadastro de formação'], ['analise-trein', 'Formação · Análise treinamento'], ['analise-sup', 'Formação · Análise supervisão'], ['dashboard', 'Formação · Dashboard'], ['base', 'Formação · Base de dados'],
    ['at-cadastro', 'Ativos · Registrar treinamento'], ['at-registros', 'Ativos · Registros'], ['at-dashboard', 'Ativos · Dashboard'], ['at-base', 'Ativos · Base de dados (BD da operação)'], ['at-gestao', 'Ativos · Quadro de gestão (BD ADM)'], ['painel', 'Gestão · Painel da operação (pendências e indicadores)'], ['buscar', 'Gestão · Buscar consultor (atestados, faltas, medidas)'], ['desempenho', 'Planejamento · Relatório gerencial em gráficos (Olos, HubSpot e metas)'], ['monitorias', 'Gestão · Monitorias de qualidade'], ['resumo', 'Gerência · Resultado gerencial (consolidado de qualidade e planejamento)'], ['meu', 'Meu resultado (perfil Consultor)'], ['meusdados', 'Meus dados (perfil Consultor)'], ['plano', 'Gerente · Plano de ação (no fim do Resultado gerencial)'], ['ajustes', 'Supervisão · Pedidos de ajuste cadastral'], ['agenda', 'Formação · Planejamento de turmas e reciclagens'], ['admissao', 'Formação · Checklist de admissão']],
  botoes: [['editar', 'Editar registros e análises'], ['excluir', 'Excluir registros'], ['exportar', 'Exportar planilhas (CSV)'], ['imprimir', 'Imprimir / PDF'], ['backup', 'Baixar e importar backup'],
    ['importarBD', 'Importar BD da operação'], ['supervisores', 'Gerenciar supervisores'], ['exemplo', 'Dados de exemplo'], ['apagar', 'Apagar tudo'], ['ocorrencias', 'Lançar ocorrências (atestado, falta, atraso, feedback, medida disciplinar)'], ['monitorar', 'Lançar monitorias de qualidade'], ['importarDesempenho', 'Importar relatórios de desempenho']]
};
const TODAS_ABAS = ITENS.abas.map(a => a[0]), TODOS_BOTOES = ITENS.botoes.map(b => b[0]);
const MAX_LOTE = 30;
['inovacao_nuvem_config', 'inovacao_nuvem_sessao', 'inovacao_nuvem_ts', 'inovacao_nuvem_apagados', 'inovacao_nuvem_sinc', 'inovacao_treinamento_gh_token', 'inovacao_treinamento_senha_equipe'].forEach(k => { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) { /* ok */ } });

/* ---------------- utilidades ---------------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lerJ = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const setOrig = Storage.prototype.setItem;
const gravarJ = (k, v) => { try { setOrig.call(localStorage, k, JSON.stringify(v)); } catch (e) { /* cheio */ } };
const normU = u => String(u || '').trim().toUpperCase();
function toastN(t) { const el = document.getElementById('toast'); if (!el) return; el.textContent = t; el.hidden = false; clearTimeout(toastN._t); toastN._t = setTimeout(() => el.hidden = true, 3200); }

/* ---------------- estado ---------------- */
// identificador deste aparelho (navegador): a sessão do servidor só vale junto com ele
const K_DISP = 'inovacao_dispositivo_v1';
function dispositivo() {
  let d = ''; try { d = localStorage.getItem(K_DISP) || ''; } catch (e) { /* segue */ }
  if (!/^[a-f0-9]{32,64}$/.test(d)) { d = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join(''); try { localStorage.setItem(K_DISP, d); } catch (e) { /* segue */ } }
  return d;
}
let sessao = null;             // { token, usuario:{usuario,nome,perfil}, permissoes, manter }
let servidorDesatualizado = false;
let versaoLocal = -1, aplicando = false, enviando = false, statusSinc = { estado: 'local', msg: '' };
const modoLocal = () => !API;

/* ---------------- servidor ---------------- */
async function api(metodo, caminho, corpo) {
  if (!API) throw new Error('Servidor não configurado.');
  if (PONTE) {
    try { return await PONTE.chamar(metodo, caminho, corpo); }
    catch (e) { const x = new Error(e.message || 'Erro no Dataverse'); x.status = e.status || 500; if (!e.status) x.rede = true; throw x; }
  }
  let r;
  try {
    r = await fetch(API + caminho, { method: metodo, headers: { 'Content-Type': 'application/json', 'X-Dispositivo': dispositivo(), ...(sessao && sessao.token ? { Authorization: 'Bearer ' + sessao.token } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined, cache: 'no-store' });
  } catch (e) { const x = new Error('Sem conexão com o servidor.'); x.rede = true; throw x; }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && caminho !== '/login') { encerrar(j.erro || 'Sua sessão terminou. Entre novamente.'); throw new Error(j.erro || 'Sessão encerrada'); }
  if (!r.ok) { const x = new Error(j.erro || 'Erro ' + r.status); x.status = r.status; throw x; }
  return j;
}

/* ---------------- alterações locais → pendentes ---------------- */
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
window.mesclarDes = mesclarDes;
// só reenvia quando o navegador tem algum relatório/mês/operação mais novo (ou que o servidor não tem).
// Comparar o texto inteiro fazia reenviar sempre (ordem dos campos) e a fila nunca terminava.
let diagDes = null, versaoSrv = null;
function localTemMais(srv, loc) {
  if (!loc || !Array.isArray(loc.dados)) return false; if (!srv || !Array.isArray(srv.dados)) return loc.dados.length > 0;
  const kOf = d => d.fonte + '|' + d.mes + '|' + (d.op || ''), gs = srv.grupos || {}, gl = loc.grupos || {};
  const temS = new Map(); srv.dados.forEach(d => { const k = kOf(d); temS.set(k, (temS.get(k) || 0) + 1); });
  const temL = new Map(); loc.dados.forEach(d => { const k = kOf(d); temL.set(k, (temL.get(k) || 0) + 1); });
  for (const k of new Set([...temL.keys(), ...Object.keys(gl)])) {
    const ts = gs[k] || (temS.has(k) ? '0' : ''), tl = gl[k] || (temL.has(k) ? '0' : '');
    if (tl > ts) return true;
  }
  return false;
}
let carimbo = 0;
const marca = v => typeof v === 'string' ? v : JSON.stringify(v); // pendentes antigos guardavam o registro inteiro
function pendentes() { return lerJ(K_PEND, { listas: {}, valores: {} }); }
Storage.prototype.setItem = function (k, v) {
  const ds = this === localStorage ? CHAVE_DS[k] : null;
  const antes = ds ? this.getItem(k) : null;
  setOrig.call(this, k, v);
  if (!ds || aplicando || antes === v || !sessao) return;
  const p = pendentes();
  if (LISTAS.includes(ds)) {
    let velho = [], novo = [];
    try { velho = JSON.parse(antes || '[]') || []; novo = JSON.parse(v || '[]') || []; } catch (e) { return; }
    const mv = new Map(velho.filter(r => r && r.id).map(r => [r.id, JSON.stringify(r)]));
    const l = p.listas[ds] = p.listas[ds] || { salvar: {}, apagar: {} };
    const idsNovos = new Set();
    // o pendente guarda só um carimbo; o registro é lido do navegador na hora de enviar (não duplica o espaço usado)
    novo.forEach(r => { if (!r || !r.id) return; idsNovos.add(r.id); const t = JSON.stringify(r); if (mv.get(r.id) !== t) { l.salvar[r.id] = ++carimbo + '-' + Date.now(); delete l.apagar[r.id]; } });
    mv.forEach((_, id) => { if (!idsNovos.has(id)) { l.apagar[id] = true; delete l.salvar[id]; } });
  } else {
    p.valores[ds] = ++carimbo + '-' + Date.now();
  }
  gravarJ(K_PEND, p);
  agendarEnvio();
};
function contarPendentes(p = pendentes()) {
  let n = Object.keys(p.valores || {}).length;
  Object.values(p.listas || {}).forEach(l => { n += Object.keys(l.salvar || {}).length + Object.keys(l.apagar || {}).length; });
  return n;
}

/* ---------------- enviar e receber ---------------- */
function agendarEnvio() {
  if (modoLocal()) return;
  setStatus('pendente');
  clearTimeout(agendarEnvio._t); agendarEnvio._t = setTimeout(() => enviar().catch(() => {}), 1200);
}
async function enviar() {
  if (modoLocal() || !sessao) return false;
  if (enviando) { agendarEnvio(); return false; }
  let p = pendentes();
  if (!contarPendentes(p)) { setStatus('ok'); return true; }
  enviando = true; setStatus('enviando');
  const recusados = [];
  try {
    let primeiro = true;
    while (contarPendentes(p)) {
      const lote = { listas: {}, valores: {} }, marcas = { listas: {}, valores: {} }; let n = 0;
      if (primeiro) { for (const [ds, mv] of Object.entries(p.valores || {})) { let v = null; try { v = typeof mv === 'string' ? JSON.parse(localStorage.getItem(DS[ds]) ?? 'null') : mv; } catch (e) { continue; } lote.valores[ds] = v; marcas.valores[ds] = marca(mv); } }
      for (const ds of LISTAS) {
        const l = (p.listas || {})[ds]; if (!l) continue;
        let atual = null;
        for (const [id, mk] of Object.entries(l.salvar || {})) {
          if (n >= MAX_LOTE) break;
          if (typeof mk === 'string' && !atual) { try { atual = new Map((JSON.parse(localStorage.getItem(DS[ds]) || '[]') || []).filter(r => r && r.id).map(r => [r.id, r])); } catch (e) { atual = new Map(); } }
          const rec = typeof mk === 'string' ? atual.get(id) : mk;
          if (!rec) { delete l.salvar[id]; continue; }
          (lote.listas[ds] = lote.listas[ds] || { salvar: [], apagar: [] }).salvar.push(rec); (marcas.listas[ds] = marcas.listas[ds] || {})[id] = marca(mk); n++;
        }
        gravarJ(K_PEND, p);
        for (const id of Object.keys(l.apagar || {})) { if (n >= MAX_LOTE) break; (lote.listas[ds] = lote.listas[ds] || { salvar: [], apagar: [] }).apagar.push(id); n++; }
      }
      if (lote.valores.desempenho) logN('enviando ao servidor', { linhas: (lote.valores.desempenho.dados || []).length, tamanho: JSON.stringify(lote.valores.desempenho).length });
      const r = await api('POST', '/sincronizar', lote);
      if (lote.valores.desempenho) logN('servidor respondeu', { recusados: (r.recusados || []).filter(x => x.ds === 'desempenho') });
      (r.recusados || []).forEach(x => recusados.push(x));
      // tira do pendente o que foi enviado (mesmo se recusado: o servidor manda a versão correta depois)
      p = pendentes();
      if (primeiro) { Object.keys(lote.valores).forEach(k => { if (p.valores[k] !== undefined && marca(p.valores[k]) === marcas.valores[k]) delete p.valores[k]; }); }
      for (const [ds, l] of Object.entries(lote.listas)) {
        const pl = p.listas[ds]; if (!pl) continue;
        l.salvar.forEach(rec => { if (pl.salvar[rec.id] !== undefined && marca(pl.salvar[rec.id]) === (marcas.listas[ds] || {})[rec.id]) delete pl.salvar[rec.id]; });
        l.apagar.forEach(id => delete pl.apagar[id]);
      }
      gravarJ(K_PEND, p);
      primeiro = false;
      if (!n && !Object.keys(lote.valores).length) break;
    }
    if (recusados.length) { const g = recusados.filter(x => /grande/.test(x.motivo || '')); toastN(g.length ? `O servidor recusou ${g.map(x => x.ds).join(', ')}: grande demais para gravar. Os dados continuam neste navegador.` : `${recusados.length} alteração(ões) não foram aceitas pelo servidor por falta de permissão.`); }
    await puxar(true);
    setStatus('ok');
    return true;
  } catch (e) {
    if (!sessao) return false;
    if (contarPendentes() && (pendentes().valores || {}).desempenho) logN('erro ao enviar', { erro: e.message, status: e.status || null });
    setStatus('erro', e.message); if (!e.rede) avisarErro('sinc', e.message, 'envio'); return false;
  } finally { enviando = false; if (contarPendentes()) agendarEnvio(); }
}
function aplicarEstado(est) {
  const p = pendentes();
  aplicando = true;
  try {
    for (const ds of LISTAS) {
      if (!Object.prototype.hasOwnProperty.call(est.datasets, ds)) { servidorDesatualizado = true; continue; } // servidor ainda sem este conjunto: mantém o que está no navegador
      const servidor = est.datasets[ds];
      if (servidor === null || servidor === undefined) { setOrig.call(localStorage, DS[ds], '[]'); delete p.listas[ds]; continue; }
      const mapa = new Map(servidor.map(r => [r.id, r]));
      const l = p.listas[ds] || { salvar: {}, apagar: {} };
      const ids = Object.keys(l.salvar || {});
      if (ids.length) { let local = new Map(); try { local = new Map((JSON.parse(localStorage.getItem(DS[ds]) || '[]') || []).filter(r => r && r.id).map(r => [r.id, r])); } catch (e) { /* segue */ } ids.forEach(id => { const mk = l.salvar[id]; const r = typeof mk === 'string' ? local.get(id) : mk; if (r) mapa.set(id, r); }); }
      Object.keys(l.apagar || {}).forEach(id => mapa.delete(id));
      setOrig.call(localStorage, DS[ds], JSON.stringify([...mapa.values()]));
    }
    for (const v of VALORES) {
      if (!Object.prototype.hasOwnProperty.call(est.datasets, v)) { servidorDesatualizado = true; continue; } // servidor antigo sem este conjunto: mantém o do navegador
      if (v === 'desempenho' && Object.prototype.hasOwnProperty.call(p.valores || {}, v)) { const val = est.datasets[v]; diagDes = { em: new Date().toISOString(), servidor: val && Array.isArray(val.dados) ? val.dados.length : null, pendente: true }; logN('servidor lido (navegador com envio pendente: mantido)', { servidor: diagDes.servidor }); }
      if (Object.prototype.hasOwnProperty.call(p.valores || {}, v)) continue;
      const val = est.datasets[v];
      if (v === 'desempenho') diagDes = { em: new Date().toISOString(), servidor: val && Array.isArray(val.dados) ? val.dados.length : null, pendente: Object.prototype.hasOwnProperty.call(p.valores || {}, v) };
      if (v === 'desempenho' && (val === null || val === undefined || !Array.isArray(val.dados))) {
        // o servidor ainda não tem os relatórios (ou não conseguiu gravar): nunca apaga os do navegador; manda de novo
        let local = null; try { local = JSON.parse(localStorage.getItem(DS[v]) || 'null'); } catch (e) { /* segue */ }
        if (local && Array.isArray(local.dados) && local.dados.length) p.valores[v] = ++carimbo + '-' + Date.now();
        logN('servidor sem desempenho (navegador mantido)');
        continue;
      }
      if (v === 'desempenho' && val) {
        // nunca troca o histórico local pelo do servidor: junta os dois (o que for mais novo em cada mês/operação fica)
        let local = null; try { local = JSON.parse(localStorage.getItem(DS[v]) || 'null'); } catch (e) { /* segue */ }
        const junto = mesclarDes(val, local), txt = JSON.stringify(junto);
        setOrig.call(localStorage, DS[v], txt);
        if (localTemMais(val, local)) p.valores[v] = ++carimbo + '-' + Date.now(); // o servidor não tinha tudo: envia de novo
        logN('recebido do servidor', { servidor: val.dados.length, local: local && local.dados ? local.dados.length : null, reenviar: !!p.valores[v] });
        continue;
      }
      if (val === null || val === undefined) localStorage.removeItem(DS[v]); else setOrig.call(localStorage, DS[v], JSON.stringify(val));
    }
  } finally { aplicando = false; }
  gravarJ(K_PEND, p);
  if (Object.prototype.hasOwnProperty.call(p.valores || {}, 'desempenho')) setTimeout(() => agendarEnvio(), 50);
  versaoLocal = est.versao;
  sessao.permissoes = est.permissoes; sessao.usuario = est.usuario; sessao.equipe = est.equipe || null; salvarSessao();
  window.dispatchEvent(new CustomEvent('dados-atualizados'));
  aplicarPermissoes(); atualizarTopo();
}
async function puxar(forcar) {
  if (modoLocal() || !sessao) return false;
  if (!forcar) { const v = await api('GET', '/versao'); if (v.versao === versaoLocal) return false; }
  aplicarEstado(await api('GET', '/estado'));
  return true;
}
let timerPoll = null;
function iniciarAtualizacaoAoVivo() {
  clearInterval(timerPoll);
  timerPoll = setInterval(() => { if (!document.hidden && !enviando && sessao) puxar(false).then(() => setStatus(contarPendentes() ? 'pendente' : 'ok')).catch(e => { if (e.rede) setStatus('erro', e.message); }); }, 15000);
  window.addEventListener('focus', () => { if (!enviando && sessao) puxar(false).catch(() => {}); });
}

/* ---------------- status no topo ---------------- */
function setStatus(e, msg) {
  statusSinc = { estado: e, msg: msg || '' };
  const el = document.getElementById('nuvemStatus'); if (!el) return;
  const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const txt = { ok: `Sincronizado ${hora}`, pendente: 'Alterações a enviar…', enviando: 'Enviando…', erro: 'Sem conexão com o servidor', local: 'Modo local (sem servidor)' }[e] || '';
  el.className = 'nuvem-status ' + e; el.title = msg || txt; $('span', el).textContent = txt;
  document.dispatchEvent(new CustomEvent('nuvem-status', { detail: statusSinc }));
}

/* ---------------- permissões (tela) ---------------- */
const ehAdmin = () => !!sessao && sessao.usuario.perfil === 'Administrador';
function permissoes() {
  if (!sessao) return { abas: [], botoes: [] };
  if (ehAdmin()) return { abas: TODAS_ABAS.filter(a => a !== 'meu' && a !== 'meusdados'), botoes: TODOS_BOTOES };
  return sessao.permissoes || { abas: [], botoes: [] };
}
const pode = item => { const p = permissoes(); return p.abas.includes(item) || p.botoes.includes(item); };
function aplicarPermissoes() {
  if (!sessao) return;
  const p = permissoes();
  let css = '';
  const veConsultor = ['Administrador', 'Gerência', 'Coordenação', 'Supervisão'].includes(sessao.usuario.perfil);
  TODAS_ABAS.filter(a => !p.abas.includes(a) && !(a === 'meu' && veConsultor)).forEach(a => { css += `.aba[data-aba="${a}"],#aba-${a}{display:none!important}`; });
  TODOS_BOTOES.filter(b => !p.botoes.includes(b)).forEach(b => { css += `[data-perm~="${b}"]{display:none!important}`; });
  if (!p.botoes.includes('excluir')) css += '[data-del]{display:none!important}';
  document.body.classList.toggle('so-consultor', sessao.usuario.perfil === 'Consultor');
  document.body.dataset.perfil = String(sessao.usuario.perfil || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (!p.botoes.includes('editar')) css += '.btn-icone[data-edit],.btn-icone[data-ids],#buscaEdit,#atBuscaEdit,.regs-lista [data-edit],[data-treinar]{display:none!important}td.lk{pointer-events:none;color:inherit!important;font-weight:600}';
  let st = document.getElementById('estiloPermissoes');
  if (!st) { st = document.createElement('style'); st.id = 'estiloPermissoes'; document.head.appendChild(st); }
  st.textContent = css;
  document.body.classList.toggle('eh-admin', ehAdmin());
  if (window.APP && window.APP.montarMenu) window.APP.montarMenu();
  const aberta = document.querySelector('.painel.ativo');
  const nome = aberta ? aberta.id.replace(/^aba-/, '') : '';
  if (window.APP && (!nome || (!p.abas.includes(nome) && nome !== 'config' && !(nome === 'meu' && veConsultor))) && p.abas.length) window.APP.abrirAba(p.abas[0]);
  if (!p.abas.length && window.APP) document.querySelector('main').innerHTML = '<div class="vazio"><b>Seu perfil ainda não tem nenhuma guia liberada.</b><p>Fale com o administrador do site.</p></div>';
}

/* ---------------- sessão ---------------- */
function salvarSessao() {
  // fica guardada neste navegador (recarregar não pede login); a inatividade de 2 horas encerra
  setOrig.call(localStorage, K_SESSAO, JSON.stringify(sessao));
}

/* ---------------- inatividade: 2 horas sem uso desconecta ---------------- */
const INATIVO_MS = 2 * 36e5, AVISO_MS = 2 * 6e4, K_ATIV = 'inovacao_ultima_atividade';
const ultimaAtividade = () => +(localStorage.getItem(K_ATIV) || 0);
let ultimoRegistro = 0;
function registrarAtividade() {
  const agora = Date.now(); if (agora - ultimoRegistro < 15000) return; // grava no máximo a cada 15 s
  ultimoRegistro = agora; setOrig.call(localStorage, K_ATIV, String(agora));
  const av = document.getElementById('avisoInativo'); if (av) av.remove();
}
function vigiarInatividade() {
  ['pointerdown', 'keydown', 'wheel', 'touchstart', 'mousemove', 'scroll'].forEach(ev => window.addEventListener(ev, registrarAtividade, { passive: true, capture: true }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) verificarInatividade(); });
  ultimoRegistro = 0; registrarAtividade();
  setInterval(verificarInatividade, 20000);
  setInterval(renovarSessao, 15 * 6e4);
}
function verificarInatividade() {
  if (!sessao || PONTE) return; // no Power Apps quem cuida da sessão é a conta Microsoft
  const parado = Date.now() - ultimaAtividade();
  if (parado >= INATIVO_MS) { encerrar('Você foi desconectado por inatividade (2 horas sem uso).'); return; }
  if (parado >= INATIVO_MS - AVISO_MS && !document.getElementById('avisoInativo')) {
    document.body.insertAdjacentHTML('beforeend', `<div class="aviso-inativo" id="avisoInativo" role="alertdialog"><b>Você ainda está aí?</b><span>Por inatividade, o site vai desconectar em menos de 2 minutos.</span><button type="button" class="btn btn-pri" id="avisoInativoOk">Continuar conectado</button></div>`);
    document.getElementById('avisoInativoOk').onclick = () => { ultimoRegistro = 0; registrarAtividade(); renovarSessao(true); };
  }
}
// enquanto a pessoa usa o site, troca o token por um novo (o servidor só aceita tokens de até 3 horas)
async function renovarSessao(forcar) {
  if (!sessao || !sessao.token || modoLocal()) return;
  if (!forcar && Date.now() - ultimaAtividade() > 20 * 6e4) return;
  try { const r = await api('POST', '/renovar'); if (r && r.token) { sessao.token = r.token; salvarSessao(); } } catch (e) { /* servidor antigo sem /renovar: segue com o token atual */ }
}

/* ---------------- tela de carregamento ---------------- */
function carregando(txt, pctBarra) {
  const t = document.getElementById('carrTexto'), b = document.getElementById('carrBarra');
  if (t && txt) t.textContent = txt; if (b && pctBarra !== undefined) b.style.width = pctBarra + '%';
}
function fimCarregamento() {
  const el = document.getElementById('carregamento'); carregando(null, 100);
  setTimeout(() => { document.body.classList.remove('carregando'); if (el) el.classList.add('saindo'); setTimeout(() => el && el.remove(), 450); }, 180);
}
function logN(ev, x) { try { const K = 'inovacao_treinamento_zlog_desempenho'; const l = JSON.parse(localStorage.getItem(K) || '[]'); let g = {}; try { const d0 = JSON.parse(localStorage.getItem(DS.desempenho) || 'null'); (d0 && d0.dados || []).forEach(d => { const k = d.mes + '·' + (d.op || 'sem op'); g[k] = (g[k] || 0) + 1; }); } catch (e) { g = null; } l.push({ t: new Date().toLocaleString('pt-BR'), ev, extra: x || null, grupos: g }); localStorage.setItem(K, JSON.stringify(l.slice(-80))); } catch (e) { /* segue */ } }
function limparDadosLocais() {
  logN('dados locais apagados (saída/sessão)');
  Object.values(DS).forEach(k => localStorage.removeItem(k));
  localStorage.removeItem(K_PEND);
}
function sair() {
  if (contarPendentes() && !modoLocal() && !confirm('Ainda há alterações não enviadas ao servidor. Sair mesmo assim? Elas serão perdidas.')) return;
  sessionStorage.removeItem(K_SESSAO); localStorage.removeItem(K_SESSAO); localStorage.removeItem(K_ATIV);
  if (!modoLocal()) limparDadosLocais(); // nada fica guardado no computador depois de sair
  location.reload();
}
function encerrar(msg) {
  if (PONTE) { toastN(msg || 'Sessão encerrada.'); setTimeout(() => location.reload(), 1500); return; }
  sessionStorage.removeItem(K_SESSAO); localStorage.removeItem(K_SESSAO); localStorage.removeItem(K_ATIV);
  // sessão caiu sozinha com alterações ainda não enviadas (ex.: relatórios importados): não apaga nada;
  // ao entrar de novo, o que ficou pendente é enviado ao servidor
  const temPend = contarPendentes() > 0;
  if (!modoLocal() && !temPend) limparDadosLocais();
  sessionStorage.setItem('inovacao_msg_login', (msg || '') + (temPend ? ' Suas alterações ainda não enviadas foram mantidas neste navegador e serão enviadas quando você entrar.' : ''));
  location.reload();
}

/* ---------------- carregar o site ---------------- */
const SCRIPTS = ['assets/comum.js', 'assets/pessoas.js', 'assets/graficos.js', 'assets/app.js', 'assets/xlsx-leitor.js', 'assets/ativos.js', 'assets/analises.js', 'assets/buscar.js', 'assets/painel.js', 'assets/dash.js', 'assets/desempenho.js', 'assets/monitorias.js', 'assets/resumo.js', 'assets/meu.js', 'assets/ajustes.js', 'assets/plano.js', 'assets/planocoord.js', 'assets/exportar.js', 'assets/configuracao.js', 'assets/agenda.js', 'assets/relatorio.js'];
function carregarApp() {
  return new Promise(res => {
    let i = 0;
    const prox = () => {
      if (i >= SCRIPTS.length) return res();
      carregando('Carregando…', 45 + Math.round(i / SCRIPTS.length * 50));
      const s = document.createElement('script'); s.src = SCRIPTS[i++] + (VERSAO_APP ? '?v=' + VERSAO_APP : ''); s.onload = prox; s.onerror = prox; document.body.appendChild(s);
    };
    prox();
  });
}
let iniciado = false;
async function iniciar() {
  if (iniciado) return; iniciado = true;
  document.body.classList.remove('bloqueado');
  document.getElementById('login').hidden = true;
  montarTopo();
  await carregarApp();
  window.dispatchEvent(new Event('load-app'));
  aplicarPermissoes();
  // início de cada perfil: consultor no próprio resultado; gestão no resumo executivo
  if (window.APP) { const h = (location.hash || '').slice(1); if (!h || !pode(h) || sessao.usuario.perfil === 'Consultor') window.APP.abrirInicio(); }
  setStatus(modoLocal() ? 'local' : contarPendentes() ? 'pendente' : 'ok');
  if (!modoLocal()) { iniciarAtualizacaoAoVivo(); if (contarPendentes()) enviar(); }
  vigiarInatividade();
  fimCarregamento();
}
const iconeEngrenagem = '<svg viewBox="0 0 24 24" class="ico-topo"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
const iconeSair = '<svg viewBox="0 0 24 24" class="ico-topo"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>';
function montarTopo() {
  const topo = document.querySelector('.topo-in'); if (!topo || document.getElementById('usuarioTopo')) return;
  topo.insertAdjacentHTML('beforeend', `<div class="usuario-topo" id="usuarioTopo">
    <div class="nuvem-status local" id="nuvemStatus"><i></i><span></span></div>
    <button type="button" class="btn-topo admin-only" id="btnAdmin" title="Administrativo">${iconeEngrenagem}<span>Administrativo</span></button>
    <button type="button" class="quem" id="btnQuem" title="Trocar minha senha"><b></b><small></small></button>
    <button type="button" class="btn-topo" id="btnSair" title="Sair">${iconeSair}<span>Sair</span></button></div>`);
  document.getElementById('btnSair').onclick = sair;
  document.getElementById('btnAdmin').onclick = abrirAdmin;
  document.getElementById('btnQuem').onclick = () => { if (!modoLocal()) abrirTrocaSenha(false); };
  atualizarTopo();
}
function atualizarTopo() {
  const q = document.getElementById('btnQuem'); if (!q || !sessao) return;
  $('b', q).textContent = sessao.usuario.nome || sessao.usuario.usuario; $('small', q).textContent = sessao.usuario.perfil + (modoLocal() ? ' · local' : '');
}

/* ---------------- login ---------------- */
function telaLogin() {
  fimCarregamento();
  const f = document.getElementById('loginForm'), msg = document.getElementById('loginMsg'), btn = document.getElementById('loginBtn');
  const aviso = sessionStorage.getItem('inovacao_msg_login'); if (aviso) { msg.textContent = aviso; sessionStorage.removeItem('inovacao_msg_login'); }
  if (modoLocal()) {
    f.insertAdjacentHTML('beforeend', `<div class="login-aviso"><b>Servidor ainda não configurado.</b> Só o administrador entra, e os dados ficam apenas neste navegador.
      <details><summary>Configurar servidor</summary><input id="loginApi" placeholder="https://treinamento-inovacao-casa.SEU-USUARIO.workers.dev"><button type="button" class="btn btn-sec" id="loginApiOk">Salvar endereço</button></details></div>`);
    document.getElementById('loginApiOk').onclick = () => { const v = document.getElementById('loginApi').value.trim(); if (/^https:\/\//.test(v)) { localStorage.setItem('inovacao_api_url', v); location.reload(); } else alert('Informe o endereço começando com https://'); };
  }
  f.addEventListener('submit', async e => {
    e.preventDefault(); msg.textContent = ''; btn.disabled = true; btn.firstChild.textContent = 'Entrando…';
    const usuario = document.getElementById('loginUsuario').value, senha = document.getElementById('loginSenha').value, manter = true;
    try {
      if (modoLocal()) {
        if (normU(usuario) !== 'EMERSON' || senha !== '12345678') throw new Error('Usuário ou senha incorretos.');
        sessao = { token: '', usuario: { usuario: 'EMERSON', nome: 'Emerson', perfil: 'Administrador' }, permissoes: { abas: TODAS_ABAS, botoes: TODOS_BOTOES }, manter };
        salvarSessao(); await iniciar(); return;
      }
      const r = await api('POST', '/login', { usuario, senha, manter });
      // outro usuário neste computador: não mistura dados
      const anterior = lerJ('inovacao_ultimo_usuario', '');
      if (anterior && anterior !== r.usuario.usuario) limparDadosLocais();
      gravarJ('inovacao_ultimo_usuario', r.usuario.usuario);
      sessao = { token: r.token, usuario: r.usuario, permissoes: r.permissoes, manter };
      setOrig.call(localStorage, K_ATIV, String(Date.now()));
      salvarSessao();
      if (r.usuario.trocarSenha) { abrirTrocaSenha(true, senha); return; }
      await entrarNoSite();
    } catch (err) { msg.textContent = err.message || 'Não foi possível entrar.'; document.getElementById('loginSenha').select(); }
    finally { btn.disabled = false; btn.firstChild.textContent = 'Entrar'; }
  });
  document.getElementById('loginUsuario').focus();
}
// Power Apps: entra direto com a conta Microsoft; o perfil vem da tabela Acesso
async function entrarPowerApps() {
  carregando('Entrando com a sua conta Microsoft…', 20);
  try {
    const r = await api('POST', '/login', {});
    const anterior = lerJ('inovacao_ultimo_usuario', '');
    if (anterior && anterior !== r.usuario.usuario) limparDadosLocais();
    gravarJ('inovacao_ultimo_usuario', r.usuario.usuario);
    sessao = { token: r.token, usuario: r.usuario, permissoes: r.permissoes, manter: true };
    setOrig.call(localStorage, K_ATIV, String(Date.now())); salvarSessao();
    await entrarNoSite();
  } catch (e) {
    console.error(e); fimCarregamento();
    const f = document.getElementById('loginForm'); if (!f) return;
    f.querySelectorAll('label.campo, button, .login-aviso').forEach(el => { el.hidden = true; });
    const msg = document.getElementById('loginMsg'); if (msg) msg.textContent = e.message || 'Não foi possível entrar.';
  }
}
async function entrarNoSite() {
  // primeira entrada do administrador neste navegador: envia ao servidor o que já existia aqui
  if (ehAdmin() && !localStorage.getItem(K_MIGRADO)) {
    const p = pendentes(); let n = 0;
    for (const ds of LISTAS) { const l = p.listas[ds] = p.listas[ds] || { salvar: {}, apagar: {} }; (lerJ(DS[ds], []) || []).forEach(r => { if (r && r.id) { l.salvar[r.id] = r; n++; } }); }
    for (const v of VALORES) { const val = lerJ(DS[v], null); if (val !== null && val !== undefined && !(Array.isArray(val) && !val.length)) p.valores[v] = val; }
    gravarJ(K_PEND, p); setOrig.call(localStorage, K_MIGRADO, '1');
    if (n) toastN(`${n} registros deste navegador serão enviados ao servidor.`);
  }
  aplicarEstado(await api('GET', '/estado'));
  await iniciar();
}
async function retomarSessao() {
  const s = JSON.parse(localStorage.getItem(K_SESSAO) || sessionStorage.getItem(K_SESSAO) || 'null');
  if (!s) return false;
  // passou 2 horas sem uso desde a última vez: não retoma
  const ult = ultimaAtividade();
  if (ult && Date.now() - ult >= INATIVO_MS) {
    localStorage.removeItem(K_SESSAO); sessionStorage.removeItem(K_SESSAO); localStorage.removeItem(K_ATIV);
    if (!modoLocal() && !contarPendentes()) limparDadosLocais(); // com envio pendente, guarda até entrar de novo
    sessionStorage.setItem('inovacao_msg_login', 'Você foi desconectado por inatividade (2 horas sem uso).');
    return false;
  }
  sessao = s;
  carregando('Carregando…', 20);
  if (modoLocal()) { if (s.token) return false; await iniciar(); return true; }
  try { aplicarEstado(await api('GET', '/estado')); carregando('Carregando…', 45); renovarSessao(true); }
  catch (e) {
    if (e.status === 403) { fimCarregamento(); abrirTrocaSenha(true); return true; }
    if (!e.rede) return false;
    toastN('Sem conexão com o servidor: mostrando os últimos dados deste computador.');
  }
  await iniciar();
  return true;
}

/* ---------------- trocar senha ---------------- */
function abrirTrocaSenha(obrigatoria, senhaAtual) {
  const d = document.getElementById('dlgSenhaNova');
  document.getElementById('snTitulo').textContent = obrigatoria ? 'Crie uma senha nova para continuar' : 'Trocar minha senha';
  document.getElementById('snAtualCampo').hidden = !!senhaAtual;
  document.getElementById('snAtual').value = senhaAtual || '';
  document.getElementById('snNova').value = ''; document.getElementById('snConf').value = ''; document.getElementById('snMsg').textContent = '';
  document.getElementById('snCancelar').hidden = obrigatoria;
  d.dataset.obrigatoria = obrigatoria ? '1' : '';
  d.showModal(); setTimeout(() => document.getElementById(senhaAtual ? 'snNova' : 'snAtual').focus(), 50);
}
function ligarTrocaSenha() {
  const d = document.getElementById('dlgSenhaNova');
  d.addEventListener('cancel', e => { if (d.dataset.obrigatoria) e.preventDefault(); });
  document.getElementById('snForm').addEventListener('submit', async e => {
    if (e.submitter && e.submitter.value === 'cancelar') return;
    e.preventDefault();
    const m = document.getElementById('snMsg'), nova = document.getElementById('snNova').value;
    if (nova.length < 8) { m.textContent = 'A senha precisa ter ao menos 8 caracteres.'; return; }
    if (!/[A-Za-z]/.test(nova) || !/\d/.test(nova)) { m.textContent = 'Use letras e números na senha.'; return; }
    if (nova !== document.getElementById('snConf').value) { m.textContent = 'A confirmação não confere.'; return; }
    try {
      const r = await api('POST', '/senha', { atual: document.getElementById('snAtual').value, nova });
      sessao.token = r.token; sessao.usuario.trocarSenha = false; salvarSessao();
      d.close(); toastN('Senha alterada.');
      if (!iniciado) await entrarNoSite();
    } catch (err) { m.textContent = err.message; }
  });
}

/* =========================================================
   PAINEL ADMINISTRATIVO
   ========================================================= */
function abrirAdmin(aba) {
  if (!ehAdmin()) return;
  renderAdmin(modoLocal() ? 'servidor' : (typeof aba === 'string' && aba) || 'usuarios');
  document.getElementById('dlgAdmin').showModal();
}
async function renderAdmin(aba) {
  const corpo = document.getElementById('admCorpo');
  document.querySelectorAll('#admAbas button').forEach(b => b.classList.toggle('on', b.dataset.t === aba));
  if (modoLocal() && aba !== 'servidor') aba = 'servidor';
  if (aba === 'servidor') {
    const pend = contarPendentes();
    corpo.innerHTML = `<div class="adm-bloco"><h3>Servidor</h3>
      ${modoLocal() ? `<p>O servidor ainda não está configurado. Enquanto isso, os dados ficam só neste navegador e apenas o EMERSON entra.</p>
        <label class="campo"><span>Endereço do servidor (Cloudflare Worker)</span><input id="admApi" placeholder="https://treinamento-inovacao-casa.SEU-USUARIO.workers.dev"></label>
        <div class="adm-acoes"><button type="button" class="btn btn-pri" id="admApiOk">Conectar</button></div>`
      : `<p class="adm-ok">✓ Conectado a ${esc(API)}</p>
        <p class="dica">Usuários, senhas e permissões são conferidos no servidor. Cada perfil recebe só os dados que pode ver. Versão dos dados: ${versaoLocal} · alterações aguardando envio: ${pend}</p>
        <div class="adm-acoes"><button type="button" class="btn btn-pri" id="admPublicar">Publicar agora</button><button type="button" class="btn btn-sec" id="admPuxar">Buscar atualizações</button><button type="button" class="btn btn-sec" id="admMigrar">Enviar todos os dados deste navegador</button></div>`}
      <p class="msg" id="admMsg"></p></div>
      <div class="adm-bloco"><h3>Trazer dados do sistema anterior</h3>
        <p class="dica">Os cadastros feitos na versão anterior (que guardava os dados no GitHub) são trazidos para cá e enviados ao servidor. Use o usuário e a senha que você usava naquela versão.</p>
        <div class="adm-grade"><label class="campo"><span>Usuário anterior</span><input id="antUsuario" value="EMERSON"></label><label class="campo"><span>Senha anterior</span><input type="password" id="antSenha" autocomplete="off"></label></div>
        <div class="adm-acoes"><button type="button" class="btn btn-sec" id="antImportar">Importar dados anteriores</button></div><p class="msg" id="antMsg"></p></div>
      <div class="adm-bloco" id="admLgpd"></div>`;
    document.dispatchEvent(new CustomEvent('admin-servidor', { detail: document.getElementById('admLgpd') }));
    const m = document.getElementById('admMsg');
    document.getElementById('antImportar').onclick = async () => {
      const am = document.getElementById('antMsg'); am.textContent = 'Abrindo os dados anteriores…'; am.className = 'msg';
      try {
        const r = await importarAntigo(document.getElementById('antUsuario').value, document.getElementById('antSenha').value);
        am.innerHTML = `${r.n} registros trazidos${modoLocal() ? ' para este navegador (vão para o servidor quando ele for conectado)' : ' e enviados ao servidor'}.` + (r.usuarios.length ? `<br>Usuários da versão anterior para recriar na aba Usuários: <b>${r.usuarios.map(u => esc(u.usuario) + ' (' + esc(u.perfil) + ')').join(', ')}</b>` : '');
        am.className = 'msg ok';
        if (!modoLocal()) enviar();
      } catch (e) { am.textContent = e.message; am.className = 'msg erro'; }
    };
    if (modoLocal()) { document.getElementById('admApiOk').onclick = () => { const v = document.getElementById('admApi').value.trim(); if (!/^https:\/\//.test(v)) { m.textContent = 'O endereço precisa começar com https://'; m.className = 'msg erro'; return; } localStorage.setItem('inovacao_api_url', v); localStorage.removeItem(K_SESSAO); sessionStorage.removeItem(K_SESSAO); location.reload(); }; return; }
    document.getElementById('admPublicar').onclick = async () => { m.textContent = 'Publicando…'; m.className = 'msg'; const ok = await enviar(); await puxar(true).catch(() => {}); m.textContent = ok ? 'Publicado. Todos recebem em até 15 segundos.' : 'Não foi possível publicar: ' + statusSinc.msg; m.className = 'msg ' + (ok ? 'ok' : 'erro'); };
    document.getElementById('admPuxar').onclick = async () => { m.textContent = 'Buscando…'; await puxar(true).catch(e => { m.textContent = e.message; }); m.textContent = 'Atualizado.'; m.className = 'msg ok'; };
    document.getElementById('admMigrar').onclick = async () => {
      if (!confirm('Enviar ao servidor todos os registros que estão neste navegador? Registros iguais não são duplicados.')) return;
      localStorage.removeItem(K_MIGRADO); m.textContent = 'Enviando…'; await entrarNoSite().catch(() => {}); const ok = await enviar(); m.textContent = ok ? 'Dados enviados.' : 'Erro: ' + statusSinc.msg; m.className = 'msg ' + (ok ? 'ok' : 'erro');
    };
    return;
  }
  corpo.innerHTML = '<p class="dica">Carregando…</p>';
  if (aba === 'usuarios') {
    let lista = [];
    let supsBD = [];
    try { const r = await api('GET', '/admin/usuarios'); lista = r.usuarios; supsBD = r.supervisoresBD || []; } catch (e) { corpo.innerHTML = `<p class="msg erro">${esc(e.message)}</p>`; return; }
    corpo.innerHTML = `
      <div class="adm-bloco" id="admLote"></div>
      <div class="adm-bloco"><h3>Novo usuário</h3>
        <div class="adm-grade">
          <label class="campo"><span>Usuário (login)</span><input id="nuUsuario" placeholder="Ex.: MARIA.SILVA" autocomplete="off"></label>
          <label class="campo"><span>Nome completo</span><input id="nuNome" placeholder="Como está no BD" list="nuSups"><datalist id="nuSups">${supsBD.map(n => `<option value="${esc(n)}">`).join('')}</datalist></label>
          <label class="campo"><span>Perfil</span><select id="nuPerfil">${PERFIS.map(p => `<option>${p}</option>`).join('')}</select></label>
          <label class="campo"><span>Senha provisória</span><input type="text" id="nuSenha" placeholder="Mínimo 8 caracteres" autocomplete="off"></label>
        </div>
        <p class="dica perfil-desc" id="nuDesc"></p>
        <p class="dica">No primeiro acesso a pessoa é obrigada a criar a própria senha. Os perfis já vêm prontos: é só escolher.</p>
        <div class="adm-acoes"><button type="button" class="btn btn-pri" id="nuCriar">Criar usuário</button><span class="msg" id="nuMsg"></span></div></div>
      <div class="adm-bloco"><h3>Usuários (${lista.length})</h3>
        <table class="tabela adm-tab"><thead><tr><th>Usuário</th><th>Nome</th><th>Perfil</th><th>Equipe</th><th>Situação</th><th></th></tr></thead><tbody id="usLista">
        ${lista.map(u => { const eu = normU(u.usuario) === normU(sessao.usuario.usuario); return `<tr data-u="${esc(u.usuario)}"><td><b>${esc(u.usuario)}</b></td><td>${esc(u.nome)} <button type="button" class="btn-link-mini" data-acao="nome" title="Corrigir o nome completo">editar</button></td>
          <td><select data-acao="perfil"${eu ? ' disabled' : ''}>${PERFIS.map(p => `<option${p === u.perfil ? ' selected' : ''}>${p}</option>`).join('')}</select></td>
          <td>${u.perfil === 'Supervisão' ? (u.equipe ? `<span class="tag bom" title="Ligado automaticamente pelo nome">${esc(u.equipe)}</span>` : '<span class="tag alerta" title="O nome não bate com nenhum supervisor do BD ADM. Edite o nome completo.">nome não encontrado no BD</span>') : u.perfil === 'Administrador' || u.perfil === 'Gerência' ? '<span class="dica">todas</span>' : '<span class="dica">—</span>'}</td>
          <td>${u.ativo ? '<span class="tag bom">Ativo</span>' : '<span class="tag ruim">Desativado</span>'}${u.trocar_senha ? ' <span class="tag alerta">senha provisória</span>' : ''}</td>
          <td class="adm-bts"><button type="button" class="btn btn-sec btn-mini" data-acao="senha">Nova senha</button>${eu ? '' : `<button type="button" class="btn btn-sec btn-mini" data-acao="ativo">${u.ativo ? 'Desativar' : 'Ativar'}</button><button type="button" class="btn btn-perigo btn-mini" data-acao="excluir">Excluir</button>`}</td></tr>`; }).join('')}
        </tbody></table><p class="msg" id="usMsg"></p></div>`;
    montarLote(document.getElementById('admLote'), lista);
    const desc = () => { document.getElementById('nuDesc').innerHTML = `<b>${esc(document.getElementById('nuPerfil').value)}:</b> ${esc(PERFIL_DESC[document.getElementById('nuPerfil').value] || '')}`; };
    document.getElementById('nuPerfil').onchange = desc; desc();
    document.getElementById('nuCriar').onclick = async () => {
      const m = document.getElementById('nuMsg');
      try {
        await api('POST', '/admin/usuarios', { usuario: document.getElementById('nuUsuario').value, nome: document.getElementById('nuNome').value, perfil: document.getElementById('nuPerfil').value, senha: document.getElementById('nuSenha').value });
        toastN('Usuário criado'); renderAdmin('usuarios');
      } catch (e) { m.textContent = e.message; m.className = 'msg erro'; }
    };
    document.getElementById('usLista').addEventListener('click', async e => {
      const b = e.target.closest('button[data-acao]'); if (!b) return;
      const usuario = b.closest('tr').dataset.u, m = document.getElementById('usMsg'), url = '/admin/usuarios/' + encodeURIComponent(usuario);
      try {
        if (b.dataset.acao === 'nome') { const n = prompt(`Nome completo de ${usuario} (para Supervisão, igual ao BD ADM):`, b.closest('td').firstChild.textContent.trim()); if (!n) return; await api('PATCH', url, { nome: n }); renderAdmin('usuarios'); return; }
        if (b.dataset.acao === 'senha') { const s = prompt(`Senha provisória para ${usuario} (mínimo 8 caracteres). A pessoa terá que trocar no próximo acesso:`); if (!s) return; await api('PATCH', url, { senha: s }); m.textContent = `Senha de ${usuario} redefinida.`; m.className = 'msg ok'; }
        if (b.dataset.acao === 'ativo') { await api('PATCH', url, { ativo: b.textContent === 'Ativar' }); renderAdmin('usuarios'); }
        if (b.dataset.acao === 'excluir') { if (!confirm(`Excluir o usuário ${usuario}?`)) return; await api('DELETE', url); renderAdmin('usuarios'); }
      } catch (err) { m.textContent = err.message; m.className = 'msg erro'; }
    });
    document.getElementById('usLista').addEventListener('change', async e => {
      const s = e.target.closest('select[data-acao="perfil"]'); if (!s) return;
      try { await api('PATCH', '/admin/usuarios/' + encodeURIComponent(s.closest('tr').dataset.u), { perfil: s.value }); toastN('Perfil alterado'); } catch (err) { alert(err.message); }
    });
    return;
  }
  if (aba === 'permissoes') {
    let dados; try { dados = await api('GET', '/admin/permissoes'); } catch (e) { corpo.innerHTML = `<p class="msg erro">${esc(e.message)}</p>`; return; }
    const perfis = ['Treinamento', 'Supervisão', 'Qualidade', 'Coordenação', 'Gerência', 'Consulta'];
    const atual = p => (dados.perfis || {})[p] || dados.padrao[p];
    const linha = (tipo, [k, t]) => `<tr><td>${t}</td>${perfis.map(p => `<td class="cel-ck"><input type="checkbox" data-p="${p}" data-tipo="${tipo}" data-k="${k}"${atual(p)[tipo].includes(k) ? ' checked' : ''}></td>`).join('')}</tr>`;
    corpo.innerHTML = `<div class="adm-bloco"><h3>Perfis prontos</h3>
      <div class="perfis-cards">${PERFIS.map(p => `<div><b>${p}</b><span>${esc(PERFIL_DESC[p])}</span></div>`).join('')}</div>
      <p class="dica">Os perfis já vêm configurados e valem no servidor: quem não tem a guia não recebe aqueles dados, e quem não tem o botão não consegue gravar. Só mude abaixo se precisar de uma exceção.</p>
      <table class="tabela adm-tab perm-tab"><thead><tr><th>Guias</th>${perfis.map(p => `<th class="cel-ck">${p}</th>`).join('')}</tr></thead><tbody>${ITENS.abas.filter(i => i[0] !== 'meu' && i[0] !== 'meusdados').map(i => linha('abas', i)).join('')}</tbody>
      <thead><tr><th>Botões e ações</th>${perfis.map(p => `<th class="cel-ck">${p}</th>`).join('')}</tr></thead><tbody>${ITENS.botoes.map(i => linha('botoes', i)).join('')}</tbody></table>
      <div class="adm-acoes"><button type="button" class="btn btn-pri" id="permSalvar">Salvar permissões</button><button type="button" class="btn btn-sec" id="permPadrao">Voltar ao padrão</button><span class="msg" id="permMsg"></span></div></div>`;
    document.getElementById('permPadrao').onclick = async () => {
      if (!confirm('Voltar todos os perfis para o padrão?')) return;
      const m = document.getElementById('permMsg');
      try { await api('PUT', '/admin/permissoes', { perfis: dados.padrao }); m.textContent = 'Perfis de volta ao padrão.'; m.className = 'msg ok'; renderAdmin('permissoes'); } catch (e) { m.textContent = e.message; m.className = 'msg erro'; }
    };
    document.getElementById('permSalvar').onclick = async () => {
      const novo = {}; perfis.forEach(p => novo[p] = { abas: [], botoes: [] });
      corpo.querySelectorAll('input[data-p]').forEach(c => { if (c.checked) novo[c.dataset.p][c.dataset.tipo].push(c.dataset.k); });
      const m = document.getElementById('permMsg');
      try { await api('PUT', '/admin/permissoes', { perfis: novo }); m.textContent = 'Permissões salvas. Valem para todos na hora.'; m.className = 'msg ok'; } catch (e) { m.textContent = e.message; m.className = 'msg erro'; }
    };
    return;
  }
  if (aba === 'log') {
    let log = []; try { log = (await api('GET', '/admin/log')).log; } catch (e) { corpo.innerHTML = `<p class="msg erro">${esc(e.message)}</p>`; return; }
    const nomes = { login: 'Entrou', 'login-falhou': 'Senha errada', salvou: 'Salvou dados', 'trocou-senha': 'Trocou a senha', 'criou-usuario': 'Criou usuário', 'alterou-usuario': 'Alterou usuário', 'excluiu-usuario': 'Excluiu usuário', 'alterou-permissoes': 'Alterou permissões' };
    corpo.innerHTML = `<div class="adm-bloco"><h3>Últimos acessos e alterações</h3><table class="tabela adm-tab"><thead><tr><th>Quando</th><th>Usuário</th><th>Ação</th><th>Detalhe</th></tr></thead><tbody>
      ${log.map(l => `<tr><td>${new Date(l.quando).toLocaleString('pt-BR')}</td><td>${esc(l.usuario)}</td><td>${l.acao === 'login-falhou' ? '<span class="tag ruim">Senha errada</span>' : esc(nomes[l.acao] || l.acao)}</td><td>${esc(l.detalhe)}</td></tr>`).join('') || '<tr><td colspan="4" class="dica">Nada registrado ainda.</td></tr>'}</tbody></table></div>`;
  }
}

/* ---------------- acessos de todos a partir do BD (consultores e BD ADM) ---------------- */
const semAc = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
const perfilDoCargo = c => { const x = semAc(c); return /SUPERVIS/.test(x) ? 'Supervisão' : /MONITOR|QUALIDADE|AUDITOR/.test(x) ? 'Qualidade' : /GERENT|COORDEN|DIRET|HEAD/.test(x) ? 'Gerência' : /TREINA|INSTRUT|MULTIPLIC/.test(x) ? 'Treinamento' : 'Consulta'; };
function idDe(p) {
  const m = semAc(p.mat).replace(/[^A-Z0-9]/g, ''); if (m.length >= 3) return m;
  const l = semAc(String(p.login || '').split('@')[0]).replace(/[^A-Z0-9._-]/g, ''); if (l.length >= 3) return l.slice(0, 40);
  const ps = semAc(p.nome).replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(Boolean); return ps.length > 1 ? (ps[0] + '.' + ps[ps.length - 1]).slice(0, 40) : '';
}
// senha provisória aleatória (sem letras e números parecidos), com letra e número; a pessoa troca no 1º acesso
function senhaAleatoria() {
  const L = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ', N = '23456789', T = L + N, r = crypto.getRandomValues(new Uint32Array(10));
  let s = L[r[0] % L.length] + N[r[1] % N.length]; for (let i = 2; i < 10; i++) s += T[r[i] % T.length];
  return s.split('').sort(() => crypto.getRandomValues(new Uint8Array(1))[0] - 128).join('');
}
function candidatosAcesso(existentes) {
  let q = {}; try { q = JSON.parse(localStorage.getItem(DS.quadro) || '{}') || {}; } catch (e) { /* vazio */ }
  const jaU = new Set(existentes.map(u => normU(u.usuario))), jaN = new Set(existentes.map(u => semAc(u.nome).replace(/\s+/g, ' ').trim()));
  const out = [], vistos = new Set();
  const add = (p, perfil, origem) => {
    const usuario = idDe(p), nome = String(p.nome || '').trim(); if (!usuario || !nome) return;
    const k = semAc(nome).replace(/\s+/g, ' ').trim(); if (vistos.has(usuario) || vistos.has('n:' + k)) return; vistos.add(usuario); vistos.add('n:' + k);
    out.push({ usuario, nome, perfil, origem, existe: jaU.has(usuario) || jaN.has(k) });
  };
  (q.gestao || []).filter(g => !/DESLIG/.test(semAc(g.status))).forEach(g => add(g, perfilDoCargo(g.cargo), (g.cargo || 'BD ADM')));
  (q.itens || []).filter(c => c.status !== 'Desligado' && !c.supForaQuadro).forEach(c => add(c, 'Consultor', 'Consultor'));
  return { lista: out, periodo: q.periodo || '' };
}
function montarLote(el, existentes) {
  if (!el) return;
  const { lista, periodo } = candidatosAcesso(existentes), novos = lista.filter(x => !x.existe);
  const porPerfil = {}; novos.forEach(x => { porPerfil[x.perfil] = (porPerfil[x.perfil] || 0) + 1; });
  const ordem = ['Consultor', 'Supervisão', 'Qualidade', 'Gerência', 'Treinamento', 'Consulta'].filter(p => porPerfil[p]);
  el.innerHTML = `<h3>Criar os acessos de todos pelo BD</h3>
    <p class="dica">Usa o BD da operação${periodo ? ` (${esc(periodo.split('-').reverse().join('/'))})` : ''} e o BD ADM. Usuário = matrícula (ou login); perfil pelo cargo: supervisor → Supervisão, monitor → Qualidade, gerente/coordenador → Gerência, treinamento → Treinamento, consultor → Consultor (vê só o próprio resultado). Cada um recebe uma senha provisória aleatória e troca no primeiro acesso. Quem já tem usuário fica de fora.</p>
    ${novos.length ? `<div class="lote-perfis">${ordem.map(p => `<label class="ck"><input type="checkbox" data-lp="${esc(p)}" checked> <span><b>${porPerfil[p]}</b> ${esc(p)}</span></label>`).join('')}</div>
    <details class="lote-prev"><summary>Ver a lista (${novos.length})</summary><div class="tabela-wrap"><table class="tabela adm-tab"><thead><tr><th>Usuário</th><th>Nome</th><th>Perfil</th><th>Origem</th></tr></thead><tbody>${novos.slice(0, 600).map(x => `<tr><td>${esc(x.usuario)}</td><td>${esc(x.nome)}</td><td>${esc(x.perfil)}</td><td>${esc(x.origem)}</td></tr>`).join('')}</tbody></table></div></details>
    <div class="adm-acoes"><button type="button" class="btn btn-pri" id="loteCriar">Criar acessos</button><span class="msg" id="loteMsg"></span></div>
    <p class="dica">Ao terminar, baixa uma planilha com usuário e senha provisória de cada um para entregar. Guarde em local seguro e apague depois de entregar: as senhas não ficam salvas em lugar nenhum.</p>`
    : `<p class="adm-ok">✓ ${lista.length ? 'Todos do BD já têm acesso.' : 'Importe o BD da operação para criar os acessos.'}</p>`}`;
  const bt = el.querySelector('#loteCriar'); if (!bt) return;
  bt.onclick = async () => {
    const sel = new Set([...el.querySelectorAll('[data-lp]:checked')].map(i => i.dataset.lp)), alvo = novos.filter(x => sel.has(x.perfil)), m = el.querySelector('#loteMsg');
    if (!alvo.length) { m.textContent = 'Marque ao menos um perfil.'; m.className = 'msg erro'; return; }
    if (!confirm(`Criar ${alvo.length} acesso(s)? Cada pessoa recebe uma senha provisória.`)) return;
    bt.disabled = true; const feitos = [], erros = [];
    for (let i = 0; i < alvo.length; i++) {
      const x = alvo[i], senha = senhaAleatoria(); m.textContent = `Criando ${i + 1} de ${alvo.length}…`; m.className = 'msg';
      try { await api('POST', '/admin/usuarios', { usuario: x.usuario, nome: x.nome, perfil: x.perfil, senha }); feitos.push({ ...x, senha }); }
      catch (e) { erros.push(`${x.usuario}: ${e.message}`); if (/sessão|entre novamente/i.test(e.message)) break; }
    }
    if (feitos.length) {
      const csv = '\ufeffUsuário;Nome;Perfil;Senha provisória\n' + feitos.map(x => [x.usuario, x.nome, x.perfil, x.senha].map(v => '"' + String(v).replace(/"/g, '""') + '"').join(';')).join('\n');
      window.APP.baixar(`acessos-iniciais-${new Date().toLocaleDateString('pt-BR').replace(/\//g, '-')}.csv`, csv, 'text/csv;charset=utf-8');
    }
    m.textContent = `${feitos.length} acesso(s) criado(s)${erros.length ? ` · ${erros.length} com erro: ${erros.slice(0, 3).join('; ')}` : ''}.`; m.className = 'msg ' + (erros.length ? 'erro' : 'ok');
    bt.disabled = false; setTimeout(() => renderAdmin('usuarios'), erros.length ? 6000 : 2500);
  };
}

/* ---------------- importar do sistema anterior (arquivo criptografado no GitHub) ---------------- */
const deb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
async function importarAntigo(usuario, senha) {
  const pegar = async arq => { const r = await fetch(arq + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error('Arquivo do sistema anterior não encontrado.'); return r.json(); };
  const acesso = await pegar('dados/acesso.json'), pkg = await pegar('dados/estado.json');
  const ent = (acesso.usuarios || []).find(u => normU(u.usuario) === normU(usuario));
  if (!ent) throw new Error('Usuário não encontrado no sistema anterior.');
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveKey']);
  const kSenha = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: deb64(ent.sal), iterations: 200000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  let raw;
  try { raw = deb64(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deb64(ent.iv) }, kSenha, deb64(ent.chave)))); }
  catch (e) { throw new Error('Senha do sistema anterior incorreta.'); }
  const kDados = await crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['decrypt']);
  const est = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deb64(pkg.iv) }, kDados, deb64(pkg.dados))));
  const d = est.datasets || {}; let n = 0;
  for (const ds of LISTAS) {
    const atual = lerJ(DS[ds], []) || [], mapa = new Map(atual.map(r => [r.id, r]));
    (d[ds] || []).forEach(r => { if (!r || !r.id) return; const x = mapa.get(r.id); if (!x || (r.atualizadoEm || '') > (x.atualizadoEm || '')) { mapa.set(r.id, r); n++; } });
    localStorage.setItem(DS[ds], JSON.stringify([...mapa.values()])); // passa pelo registro de pendentes
  }
  for (const v of ['quadro', 'supervisores', 'meta']) if (d[v] !== null && d[v] !== undefined) localStorage.setItem(DS[v], JSON.stringify(d[v]));
  if (d.bairros) { const b = lerJ(DS.bairros, {}) || {}; Object.entries(d.bairros).forEach(([c, l]) => b[c] = [...new Set([...(b[c] || []), ...l])]); localStorage.setItem(DS.bairros, JSON.stringify(b)); }
  const usuarios = ((est.config || {}).usuarios || []).filter(u => normU(u.usuario) !== 'EMERSON');
  window.dispatchEvent(new CustomEvent('dados-atualizados'));
  return { n, usuarios };
}

/* ---------------- API para os outros módulos ---------------- */
/* erros da tela vão para o registro do servidor (o administrador vê em Configuração → Saúde do sistema).
   Só a mensagem e o lugar; nunca dados da tela. No máximo 10 por sessão. */
let errosEnviados = 0; const errosVistos = new Set();
function avisarErro(tipo, msg, onde) {
  try {
    if (!sessao || modoLocal() || errosEnviados >= 10) return;
    const k = tipo + '|' + String(msg).slice(0, 80); if (errosVistos.has(k)) return; errosVistos.add(k); errosEnviados++;
    const v = ((document.querySelector('script[src*="nuvem.js"]') || {}).src || '').split('v=')[1] || '';
    api('POST', '/erro', { tipo, msg: String(msg || '').slice(0, 220), onde: String(onde || '').slice(0, 120), versao: v.slice(0, 20) }).catch(() => {});
  } catch (e) { /* nunca atrapalha a tela */ }
}
window.addEventListener('error', e => { if (e && e.message && !/ResizeObserver|Script error/i.test(e.message)) avisarErro('tela', e.message, (String(e.filename || '').split('/').pop() || '') + ':' + (e.lineno || '')); });
window.addEventListener('unhandledrejection', e => { const r = e && e.reason; if (r && !r.rede && !r.status) avisarErro('tela', (r && r.message) || String(r), 'promessa'); });
window.NUVEM = {
  usuario: () => sessao && { ...sessao.usuario }, ehAdmin, pode, permissoes,
  apiUrl: () => API, api: (metodo, caminho, corpo) => api(metodo, caminho, corpo), dispositivo: () => dispositivo(),
  avaliarPlano: corpo => (modoLocal() || !API) ? Promise.reject(Object.assign(new Error('Sem servidor.'), { status: 501 })) : api('POST', '/ia-plano', corpo),
  equipe: () => sessao && sessao.equipe || null, registrarAcesso: nome => { if (!modoLocal() && sessao) api('POST', '/acesso-ficha', { nome }).catch(() => {}); }, publicarAgora: () => enviar(), sincronizarAgora: () => puxar(true).catch(() => false), status: () => statusSinc, diagDesempenho: () => diagDes,
  versaoServidor: async () => { if (versaoSrv !== null || modoLocal() || !API) return versaoSrv; try { const r = await fetch(API + '/saude'); const j = await r.json(); versaoSrv = j.versao_codigo || ''; } catch (e) { versaoSrv = ''; } return versaoSrv; }, ativo: () => !modoLocal(), abrirAdmin, servidorDesatualizado: () => servidorDesatualizado
};

/* ---------------- menu lateral e tema ---------------- */
function ligarCasca() {
  const raiz = document.documentElement, topo = document.querySelector('.topo');
  const altura = () => { if (topo) raiz.style.setProperty('--topo-h', topo.offsetHeight + 'px'); };
  altura(); window.addEventListener('resize', altura); if (window.ResizeObserver && topo) new ResizeObserver(altura).observe(topo);
  const menu = document.getElementById('btnMenu'), fundo = document.getElementById('lateralFundo');
  const abrir = v => { document.body.classList.toggle('menu-aberto', v); if (menu) menu.setAttribute('aria-expanded', v ? 'true' : 'false'); };
  if (menu) menu.onclick = () => abrir(!document.body.classList.contains('menu-aberto'));
  if (fundo) fundo.onclick = () => abrir(false);
  document.querySelectorAll('.lateral .aba').forEach(b => b.addEventListener('click', () => abrir(false)));
  const rec = document.getElementById('btnRecolher');
  if (rec) rec.onclick = () => { const r = !raiz.classList.contains('menu-recolhido'); raiz.classList.toggle('menu-recolhido', r); try { localStorage.setItem('inovacao_menu', r ? 'recolhido' : 'aberto'); } catch (e) { /* ok */ } };
  const tema = document.getElementById('btnTema');
  if (tema) tema.onclick = () => { const t = raiz.dataset.tema === 'escuro' ? 'claro' : 'escuro'; raiz.dataset.tema = t; try { localStorage.setItem('inovacao_tema', t); } catch (e) { /* ok */ } window.dispatchEvent(new Event('tema-alterado')); };
  // segue o tema do computador enquanto a pessoa não escolher um
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => { if (!localStorage.getItem('inovacao_tema')) raiz.dataset.tema = e.matches ? 'escuro' : 'claro'; }); } catch (e) { /* ok */ }
}

// site mudou para o servidor interno da empresa: quem abrir pelo endereço antigo é levado para o novo
function conferirMudanca() {
  if (!API || PONTE) return;
  fetch(API + '/saude', { cache: 'no-store' }).then(r => r.json()).then(j => {
    const d = j && j.migrado_para; if (!d) return;
    let alvo; try { alvo = new URL(d); } catch (e) { return; }
    if (alvo.origin === location.origin) return;
    const div = document.createElement('div'); div.className = 'aviso-mudanca';
    div.innerHTML = `<div><b>O Painel de Controle mudou de endereço.</b><p>Agora ele fica no servidor interno da empresa. Você será levado para lá em instantes.</p><a class="btn btn-pri" href="${alvo.href.replace(/"/g, '')}">Ir agora</a><small>${alvo.origin.replace(/</g, '')}</small></div>`;
    document.body.appendChild(div);
    setTimeout(() => { location.href = alvo.href; }, 4000);
  }).catch(() => { /* sem aviso */ });
}

document.addEventListener('DOMContentLoaded', () => {
  conferirMudanca();
  ligarCasca();
  document.querySelectorAll('#admAbas button').forEach(b => b.onclick = () => renderAdmin(b.dataset.t));
  ligarTrocaSenha();
  // espera os dados do navegador (IndexedDB) ficarem prontos antes de qualquer leitura
  if (PONTE) { (window.ARMAZEM ? window.ARMAZEM.pronto : Promise.resolve()).then(entrarPowerApps); return; }
  (window.ARMAZEM ? window.ARMAZEM.pronto : Promise.resolve()).then(() => retomarSessao()).then(ok => { if (!ok) telaLogin(); }).catch(e => { console.error(e); telaLogin(); });
});
})();
