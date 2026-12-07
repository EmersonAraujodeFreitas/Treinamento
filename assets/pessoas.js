/* =========================================================
   Painel de Controle · cadastro único de pessoas
   Toda base importada (monitorias, feedbacks, auditoria da IA, desempenho, ocorrências…)
   é ligada a uma pessoa do BD pela matrícula. Quando o relatório não traz a matrícula,
   a pessoa é achada pelo nome, nesta ordem:
     1. ligação manual já feita (apelido) · 2. matrícula, ID Olos, HubSpot, login ou e-mail
     3. nome completo igual · 4. nome sem "de/da/dos" · 5. todos os nomes do relatório aparecem no BD
     6. nome do BD contido no do relatório · 7. diferença de digitação pequena (1 ou 2 letras)
   Se mais de uma pessoa servir, nada é escolhido sozinho: a tela pede para escolher.
   ========================================================= */
(function () {
'use strict';
const KEY_Q = 'inovacao_treinamento_quadro_v1', KEY_P = 'inovacao_treinamento_pessoas_v1';
const PART = new Set(['de', 'da', 'do', 'dos', 'das', 'e', 'd']);
const norm = t => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9@._ -]/g, ' ').replace(/\s+/g, ' ').trim();
const tokens = t => norm(t).replace(/[^a-z ]/g, ' ').split(' ').filter(x => x && !PART.has(x));
const ler = (k, p) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v === null ? p : v; } catch (e) { return p; } };
const soDig = v => String(v ?? '').replace(/\.0+$/, '').replace(/\D/g, '').replace(/^0+/, '');
/* chave de um texto de relatório (para guardar a ligação manual) */
const chave = t => tokens(t).join(' ') || norm(t);

function lev(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let menor = i;
    for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (cur[j] < menor) menor = cur[j]; }
    if (menor > max) return max + 1; prev = cur;
  }
  return prev[b.length];
}
const tokIgual = (a, b) => a === b || (a.length >= 5 && b.length >= 5 && lev(a, b, 1) <= 1);

/* ---------- índice do BD (refeito só quando o BD ou as ligações mudam) ---------- */
let cache = null, cacheK = '', conferidoEm = 0;
// ler o BD do navegador custa caro (vários MB): confere se mudou no máximo a cada 3 s, e na hora quando os dados são atualizados
window.addEventListener('dados-atualizados', () => { conferidoEm = 0; });
function indice() {
  const agora = Date.now(); if (cache && agora - conferidoEm < 3000) return cache; conferidoEm = agora;
  const tq = localStorage.getItem(KEY_Q) || '', tp = localStorage.getItem(KEY_P) || '';
  const k = tq.length + '|' + tq.slice(0, 80) + tq.slice(-80) + '|' + tp.length + tp.slice(-60);
  if (cache && k === cacheK) return cache;
  const q = ler(KEY_Q, {}) || {}, pes = ler(KEY_P, {}) || {};
  const lista = (q.itens || []).concat((q.saidas || []).filter(s => !(q.itens || []).some(c => c.mat && c.mat === s.mat)));
  const id = new Map(), nomes = new Map(), semPart = new Map(), porMat = new Map();
  const add = (m, k2, c) => { if (!k2) return; const a = m.get(k2); if (!a) m.set(k2, [c]); else if (!a.includes(c)) a.push(c); };
  lista.forEach(c => {
    c._tk = tokens(c.nome);
    if (c.mat) { add(id, 'm:' + soDig(c.mat), c); porMat.set(String(c.mat), c); porMat.set(soDig(c.mat), c); }
    if (c.idOlos) add(id, 'o:' + soDig(c.idOlos), c);
    if (c.hubspot) add(id, 'h:' + soDig(c.hubspot), c);
    if (c.login) add(id, 'l:' + norm(c.login), c);
    if (c.email) { add(id, 'e:' + norm(c.email), c); add(id, 'l:' + norm(String(c.email).split('@')[0]), c); }
    add(nomes, norm(c.nome), c); add(semPart, c._tk.join(' '), c);
  });
  ['m:', 'o:', 'h:', 'l:', 'e:'].forEach(x => id.delete(x));
  cache = { lista, id, nomes, semPart, porMat, apelidos: pes.apelidos || {}, ignorar: new Set(pes.ignorar || []), memo: new Map() };
  cacheK = k; return cache;
}
/* um só candidato; se houver vários, prefere o único ativo */
const unico = arr => { if (!arr || !arr.length) return null; if (arr.length === 1) return arr[0]; const at = arr.filter(c => c.status !== 'Desligado' && !c.desligamento); return at.length === 1 ? at[0] : null; };

function porNome(txt, ix) {
  const n = norm(txt); if (!n) return null;
  const tk = tokens(txt); if (!tk.length) return null;
  let r = unico(ix.nomes.get(n)) || unico(ix.semPart.get(tk.join(' '))); if (r) return r;
  if (tk.length >= 2) {
    // todos os nomes do relatório aparecem no BD (falta nome do meio) — com tolerância de 1 letra em nomes longos
    const contem = (grande, peq) => peq.every(t => grande.some(g => tokIgual(g, t)));
    r = unico(ix.lista.filter(c => c._tk[0] && tokIgual(c._tk[0], tk[0]) && contem(c._tk, tk))); if (r) return r;
    // o nome do BD (mais curto) está todo dentro do nome do relatório
    r = unico(ix.lista.filter(c => c._tk.length >= 2 && tokIgual(c._tk[0], tk[0]) && contem(tk, c._tk))); if (r) return r;
    // digitação: nome inteiro com até 2 letras de diferença (e bem mais perto que o segundo colocado)
    const alvo = tk.join(' '), max = alvo.length >= 18 ? 2 : 1; let melhor = null, d1 = 99, d2 = 99;
    ix.lista.forEach(c => { const d = lev(alvo, c._tk.join(' '), max + 1); if (d < d1) { d2 = d1; d1 = d; melhor = c; } else if (d < d2) d2 = d; });
    if (melhor && d1 <= max && d2 > d1) return melhor;
  }
  return null;
}
/* acha a pessoa do BD por um texto (matrícula, login, e-mail ou nome) ou por um objeto { mat, nome, login, email, idOlos } */
function achar(v) {
  if (v === null || v === undefined) return null;
  const ix = indice();
  if (typeof v === 'object') {
    for (const k of ['mat', 'matricula']) if (v[k]) { const c = achar(String(v[k])); if (c) return c; }
    for (const k of ['idOlos', 'login', 'email']) if (v[k]) { const c = achar(String(v[k])); if (c) return c; }
    return v.nome ? achar(String(v.nome)) : null;
  }
  const t = String(v).trim(); if (!t) return null;
  if (ix.memo.has(t)) return ix.memo.get(t);
  let r = null;
  const ap = ix.apelidos[chave(t)]; if (ap) r = ix.porMat.get(String(ap)) || ix.porMat.get(soDig(ap)) || null;
  if (!r) {
    if (/@/.test(t)) r = unico(ix.id.get('e:' + norm(t))) || unico(ix.id.get('l:' + norm(t.split('@')[0])));
    else if (/^\d[\d.\-/ ]*$/.test(t)) { const d = soDig(t); r = unico(ix.id.get('m:' + d)) || unico(ix.id.get('o:' + d)) || unico(ix.id.get('h:' + d)); }
    else r = unico(ix.id.get('l:' + norm(t))) || unico(ix.id.get('l:' + norm(t).replace(/\s+/g, '.'))) || porNome(t, ix);
  }
  ix.memo.set(t, r); return r;
}
/* candidatos mais parecidos (para a tela de escolha) */
function sugestoes(txt, n = 5) {
  const ix = indice(), tk = tokens(txt), alvo = tk.join(' '); if (!alvo) return [];
  return ix.lista.map(c => {
    const comuns = tk.filter(t => c._tk.some(g => tokIgual(g, t))).length;
    const s = comuns / Math.max(tk.length, c._tk.length) + (c._tk[0] === tk[0] ? .3 : 0) + (c._tk[c._tk.length - 1] === tk[tk.length - 1] ? .2 : 0) - lev(alvo, c._tk.join(' '), 40) / 200;
    return { c, s };
  }).filter(x => x.s > .2).sort((a, b) => b.s - a.s).slice(0, n).map(x => x.c);
}
const ignorado = txt => indice().ignorar.has(chave(txt));
/* grava ligações manuais (vão para o servidor junto com o resto) */
function gravarLigacoes(lig, ign, remover) {
  const p = ler(KEY_P, {}) || {}; p.apelidos = p.apelidos || {}; p.ignorar = p.ignorar || [];
  Object.entries(lig || {}).forEach(([txt, mat]) => { if (mat) p.apelidos[chave(txt)] = String(mat); });
  (ign || []).forEach(txt => { const k = chave(txt); if (!p.ignorar.includes(k)) p.ignorar.push(k); });
  (remover || []).forEach(k => { delete p.apelidos[k]; p.ignorar = p.ignorar.filter(x => x !== k); });
  p.atualizadoEm = new Date().toISOString();
  localStorage.setItem(KEY_P, JSON.stringify(p)); cache = null; conferidoEm = 0;
}

/* ---------- conferência geral: quem, em alguma base, não está ligado ao BD ---------- */
function conferir() {
  const faltam = new Map(), add = (nome, mat, fonte) => {
    const t = String(nome || mat || '').trim(); if (!t || /^(total|geral|media|média)$/i.test(t)) return;
    if (achar({ mat, nome }) || ignorado(t)) return;
    const k = chave(t), x = faltam.get(k) || { texto: t, mat: mat || '', fontes: new Set(), n: 0 }; x.n++; x.fontes.add(fonte); faltam.set(k, x);
  };
  const mon = ler('inovacao_treinamento_monitorias_v1', []) || [];
  mon.forEach(r => {
    if (r.tipo === 'lote') { const dz = v => r.v === 2 && typeof v === 'number' ? (r.dic || [])[v] : v; (r.linhas || []).forEach(l => add(dz(l[1]), dz(l[2]), 'Monitorias')); }
    else if (r.tipo === 'loteia') (r.linhas || []).forEach(l => add(l[3], l[2], 'Auditoria IA'));
    else if (r.tipo !== 'lotefb' && r.tipo !== 'feedback' && r.nome) add(r.nome, r.matricula || r.mat, 'Monitorias');
  });
  const des = ler('inovacao_treinamento_desempenho_v1', {}) || {};
  (des.dados || []).forEach(d => add(d.nome, d.mat, 'Desempenho'));
  (ler('inovacao_treinamento_ocorrencias_v1', []) || []).forEach(r => add(r.nome, r.matricula, 'Ocorrências'));
  (ler('inovacao_treinamento_ajustes_v1', []) || []).forEach(r => add(r.nome, r.matricula || r.mat, 'Ajustes'));
  return [...faltam.values()].map(x => ({ ...x, fontes: [...x.fontes] })).sort((a, b) => b.n - a.n);
}

/* ---------- tela de escolha: lista de nomes não encontrados, cada um com as pessoas parecidas do BD ----------
   el: onde desenhar · itens: [{ texto, mat?, n?, fontes? }] · aoMudar(qtdFaltando) */
function resolverUI(el, itens, aoMudar) {
  const escolha = {}, ign = new Set();
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tit = s => String(s || '').toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase()).replace(/\b(De|Da|Do|Dos|Das|E)\b/g, x => x.toLowerCase());
  const todos = indice().lista.slice().sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
  const opc = c => `<option value="${esc(c.mat)}">${esc(tit(c.nome))} · ${esc(c.mat)}${c.supervisor ? ' · ' + esc(tit(c.supervisor)) : ''}${c.status === 'Desligado' || c.desligamento ? ' · desligado' : ''}</option>`;
  el.innerHTML = `<div class="ps-res">${itens.map((x, i) => { const sg = sugestoes(x.texto, 6).filter(c => c.mat);
    return `<div class="ps-lin" data-i="${i}"><div class="ps-txt"><b>${esc(x.texto)}</b><small>${x.mat ? 'matrícula ' + esc(x.mat) + ' · ' : ''}${x.n ? x.n + ' linha(s)' : ''}${x.fontes && x.fontes.length ? ' · ' + x.fontes.map(esc).join(', ') : ''}</small></div>
      <select data-i="${i}"><option value="">Escolha a pessoa do BD…</option>${sg.length ? `<optgroup label="Mais parecidos">${sg.map(opc).join('')}</optgroup>` : ''}<optgroup label="Todos do BD">${todos.filter(c => c.mat).map(opc).join('')}</optgroup><option value="__ign">Não é consultor (ignorar esta linha)</option></select></div>`; }).join('')}</div>`;
  const faltando = () => itens.filter((x, i) => !escolha[i] && !ign.has(i)).length;
  el.querySelectorAll('select[data-i]').forEach(s => s.onchange = () => { const i = +s.dataset.i; delete escolha[i]; ign.delete(i); if (s.value === '__ign') ign.add(i); else if (s.value) escolha[i] = s.value; s.closest('.ps-lin').classList.toggle('ok', !!s.value); if (aoMudar) aoMudar(faltando()); });
  if (aoMudar) aoMudar(faltando());
  return {
    faltando,
    // grava as escolhas como ligações (próximas importações já encontram sozinhas)
    gravar() { const lig = {}, ig = []; itens.forEach((x, i) => { if (escolha[i]) { lig[x.texto] = escolha[i]; if (x.mat && x.mat !== x.texto) lig[x.mat] = escolha[i]; } else if (ign.has(i)) ig.push(x.texto); }); gravarLigacoes(lig, ig); return { ligados: Object.keys(lig).length, ignorados: ig.length }; }
  };
}

window.PESSOAS = { achar, sugestoes, chave, conferir, resolverUI, gravarLigacoes, ignorado, base: () => indice().lista, ligacoes: () => ler(KEY_P, {}) || {} };
})();
