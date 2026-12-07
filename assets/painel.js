/* =========================================================
   Inovação Casa · Treinamento — Painel da operação
   Pendências do dia (o que precisa ser feito e por quem) e os
   indicadores de uma operação de call center: headcount, turnover,
   absenteísmo, funil da formação e visão por supervisor.
   Tudo é calculado no navegador com os dados que o perfil pode ver.
   ========================================================= */
(function () {
'use strict';
const A = window.APP;
const { $$, norm, fmt, pct, esc, hoje, dataBR, cmpTxt, ler } = A;
const K = { motivos: 'inovacao_treinamento_motivos_v1', admissao: 'inovacao_treinamento_admissao_v1', agenda: 'inovacao_treinamento_agenda_v1', quadro: 'inovacao_treinamento_quadro_v1', ativos: 'inovacao_treinamento_ativos_v1', an: 'inovacao_treinamento_analises_v1', oc: 'inovacao_treinamento_ocorrencias_v1' };
const EXP_TOTAL = 90, EXP_MARCO = 45, BD_VELHO = 35;
const somaDias = (iso, d) => { const x = new Date(iso + 'T12:00'); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };
const diasAte = iso => Math.round((new Date(iso + 'T12:00') - new Date(hoje() + 'T12:00')) / 864e5);
const desde = d => somaDias(hoje(), -d);
const mesTxt = m => { const [a, mm] = m.split('-'); return ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][+mm - 1] + '/' + a.slice(2); };
const podeVer = aba => (!window.NUVEM || !NUVEM.pode || NUVEM.pode(aba)) && (!A.abaVisivel || A.abaVisivel(aba));
const raiz = document.getElementById('painelRaiz');

function dados() {
  const quadro = ler(K.quadro, { itens: [] });
  const ativosBD = (quadro.itens || []).filter(c => c.status !== 'Desligado' && !c.supForaQuadro);
  const form = A.vista ? A.vista() : A.formacao();
  const an = ler(K.an, []);
  const sup = new Map(an.filter(a => a.tipo === 'supervisao').map(a => [a.treinandoId, a]));
  const trein = new Map(an.filter(a => a.tipo === 'treinamento').map(a => [a.treinandoId, a]));
  return { quadro, ativosBD, form, sup, trein, regs: ler(K.ativos, []), oc: ler(K.oc, []), motivos: ler(K.motivos, {}) || {}, admissao: ler(K.admissao, []) || [], agenda: ler(K.agenda, []) || [] };
}
const chaveP = (mat, nome) => mat ? 'm:' + mat : 'n:' + norm(nome);

/* ---------------- pendências ---------------- */
function pendencias(D) {
  const P = [];
  // cada perfil só vê as pendências da guia em que ele resolve (BD só para quem importa)
  const add = (nivel, ic, titulo, desc, aba, itens) => {
    if (!itens.length || !podeVer(aba)) return;
    if ((ic === 'database' || /hierarquia/i.test(titulo)) && !podeVer('importarBD')) return;
    P.push({ nivel, ic, titulo, desc, aba, itens });
  };
  const pessoa = (nome, info) => ({ nome, info });

  // formação: treinamento terminou e ninguém confirmou o envio
  const semEnvio = D.form.filter(r => r.etapa === 'treinamento' && r.dataFim && r.dataFim < hoje());
  add('alta', 'send', 'Treinamento encerrado sem envio para a supervisão', 'A turma já terminou. A analista de treinamento precisa lançar o parecer e confirmar o envio.', 'analise-trein',
    semEnvio.map(r => pessoa(r.nome, `${r.turma || 'sem turma'} · terminou em ${dataBR(r.dataFim)}`)));

  // experiência: marcos de 45 e 90 dias
  const exp = D.form.filter(r => r.etapa === 'supervisao').map(r => {
    const s = D.sup.get(r.id), ini = (s && s.experiencia && s.experiencia.inicio) || r.enviadoSupEm || r.dataHabilitacao || hoje();
    return { r, s, ini, fim: (s && s.experiencia && s.experiencia.fim) || somaDias(ini, EXP_TOTAL), marco: somaDias(ini, EXP_MARCO) };
  });
  add('alta', 'flag', 'Período de experiência vencido sem conclusão', 'Definir com a supervisão: efetivar ou desligar.', 'analise-sup',
    exp.filter(e => diasAte(e.fim) < 0).map(e => pessoa(e.r.nome, `venceu em ${dataBR(e.fim)} · ${e.r.supervisor || e.r.turma || ''}`)));
  add('media', 'clock', 'Experiência termina nos próximos 15 dias', 'Fazer a avaliação final e registrar o resultado na Análise supervisão.', 'analise-sup',
    exp.filter(e => diasAte(e.fim) >= 0 && diasAte(e.fim) <= 15).map(e => pessoa(e.r.nome, `termina em ${dataBR(e.fim)} (${diasAte(e.fim)} dia(s))`)));
  add('media', 'calendar', 'Marco de 45 dias da experiência', 'Primeira avaliação do contrato de experiência: registrar o acompanhamento.', 'analise-sup',
    exp.filter(e => diasAte(e.marco) <= 7 && diasAte(e.fim) > 15 && !(e.s && e.s.atualizadoEm && e.s.atualizadoEm.slice(0, 10) >= somaDias(e.marco, -10))).map(e => pessoa(e.r.nome, `45 dias em ${dataBR(e.marco)}`)));
  add('media', 'headset', 'Em experiência sem nenhum acompanhamento', 'Enviados há mais de 15 dias e a supervisão ainda não registrou nada.', 'analise-sup',
    exp.filter(e => !e.s && diasAte(e.ini) < -15).map(e => pessoa(e.r.nome, `enviado em ${dataBR(e.ini)}`)));

  // ativos: treinamentos atrasados
  const ultimoPor = new Map();
  D.regs.forEach(r => { const k = chaveP(r.matricula, r.nome); const u = ultimoPor.get(k); if (!u || (r.data || '') > (u.data || '')) ultimoPor.set(k, r); });
  const atrasados = D.regs.filter(r => ((r.status === 'Pendente' || r.status === 'Reagendado') && r.data && r.data < hoje()) ||
    (r.proxima && r.proxima < hoje() && (ultimoPor.get(chaveP(r.matricula, r.nome)) || {}).id === r.id));
  add('media', 'rocket', 'Reciclagens e treinamentos atrasados', 'Pendentes, reagendados ou com a próxima ação vencida.', 'at-registros',
    atrasados.map(r => pessoa(r.nome, `${r.tema || r.tipo || 'treinamento'} · ${r.proxima && r.proxima < hoje() ? 'próxima ação ' + dataBR(r.proxima) : dataBR(r.data)}`)));

  // consultores ativos que nunca passaram por treinamento de ativos (90+ dias de casa)
  const treinados = new Set(D.regs.filter(r => r.presenca === 'Presente').map(r => chaveP(r.matricula, r.nome)));
  const nomesTrein = new Set(D.regs.filter(r => r.presenca === 'Presente').map(r => norm(r.nome)));
  const nunca = D.ativosBD.filter(c => c.status === 'Ativo' && c.admissao && c.admissao < desde(90) && !treinados.has(chaveP(c.mat, c.nome)) && !nomesTrein.has(norm(c.nome)));


  // consultores com supervisor que não está no quadro de gestão (BD ADM)
  const semSup = (D.quadro.itens || []).filter(c => c.supForaQuadro && c.status !== 'Desligado');

  // feedbacks e medidas: plano de ação e ciência
  add('alta', 'scale', 'Medidas disciplinares sem ciência do colaborador', 'Advertência ou suspensão aplicada sem registro de ciência. Registre a assinatura ou a recusa.', 'buscar',
    D.oc.filter(o => (o.tipo === 'Advertência' || o.tipo === 'Suspensão') && o.ciencia === 'Pendente').map(o => pessoa(o.nome, `${o.tipo} de ${dataBR(o.data)}`)));
  add('media', 'target', 'Reavaliações de feedback vencidas', 'O prazo do combinado passou: registre se foi cumprido.', 'buscar',
    D.oc.filter(o => o.reavaliarEm && o.reavaliarEm < hoje() && (!o.resultado || o.resultado === 'Em andamento')).map(o => pessoa(o.nome, `${o.tipo}${o.origem ? ' (' + o.origem + ')' : ''} de ${dataBR(o.data)} · reavaliar em ${dataBR(o.reavaliarEm)}`)));
  // checklist de admissão incompleto perto do fim do treinamento
  if (A.pendenciasAdmissao) { const pa = A.pendenciasAdmissao(); add('media', 'check', 'Checklist de admissão incompleto', 'Treinamento termina em até 5 dias (ou já terminou) e ainda faltam acessos ou documentos.', 'admissao', pa.map(x => pessoa(x.nome, `faltam: ${x.faltam.join(', ')}`))); }
  // ocorrências
  const oc30 = D.oc.filter(o => o.data >= desde(30));
  add('alta', 'scale', 'Medidas disciplinares nos últimos 30 dias', 'Acompanhar com o supervisor e alinhar plano de desenvolvimento.', 'buscar',
    oc30.filter(o => o.tipo === 'Suspensão' || o.tipo === 'Advertência').sort((a, b) => b.data.localeCompare(a.data)).map(o => pessoa(o.nome, `${o.tipo}${o.tipo === 'Suspensão' ? ` de ${o.dias} dia(s)` : o.forma ? ' ' + o.forma.toLowerCase() : ''} · ${dataBR(o.data)}`)));
  const porP = new Map(); oc30.forEach(o => { const k = chaveP(o.matricula, o.nome); const x = porP.get(k) || { nome: o.nome, f: 0, a: 0, at: 0 }; if (o.tipo === 'Falta') x.f++; if (o.tipo === 'Atraso') x.a++; if (o.tipo === 'Atestado') x.at++; porP.set(k, x); });
  // consultores com Q4 em 2+ indicadores: não é mais pendência (sem notificação); aparece na guia Monitorias
  add('media', 'alert', 'Absenteísmo alto (30 dias)', '3 ou mais faltas/atrasos, ou 2 ou mais atestados. Conversa de feedback recomendada.', 'buscar',
    [...porP.values()].filter(x => x.f + x.a >= 3 || x.at >= 2).map(x => pessoa(x.nome, [x.f && `${x.f} falta(s)`, x.a && `${x.a} atraso(s)`, x.at && `${x.at} atestado(s)`].filter(Boolean).join(' · '))));

  // base
  const idadeBD = D.quadro.importadoEm ? Math.floor((Date.now() - new Date(D.quadro.importadoEm)) / 864e5) : null;
  if (idadeBD === null) add('media', 'database', 'BD da operação não importado', 'Importe o BD GERAL em Colaboradores ativos → Base de dados.', 'at-base', [pessoa('BD GERAL', 'nunca importado')]);
  else if (idadeBD > BD_VELHO) add('baixa', 'database', 'BD da operação desatualizado', `Última importação há ${idadeBD} dias. Importe o BD do mês para atualizar ativos e desligados.`, 'at-base', [pessoa(D.quadro.arquivo || 'BD', `importado em ${dataBR(D.quadro.importadoEm.slice(0, 10))}`)]);
  const ordem = { alta: 0, media: 1, baixa: 2 };
  return P.sort((a, b) => ordem[a.nivel] - ordem[b.nivel] || b.itens.length - a.itens.length);
}

/* ---------------- indicadores ---------------- */
function indicadores(D) {
  const hc = D.ativosBD.length;
  const mes = hoje().slice(0, 7);
  const saidas = (D.quadro.saidas || []).map(s => ({ ...s, mes: (s.desligamento || s.detectadoEm || '').slice(0, 7) }));
  const deslMes = saidas.filter(s => s.mes === mes).length;
  const turnover = hc + deslMes ? deslMes / (hc + deslMes) : null;
  const oc30 = D.oc.filter(o => o.data >= desde(30));
  const diasPerdidos = oc30.filter(o => o.tipo === 'Falta').length + oc30.filter(o => o.tipo === 'Atestado').reduce((s, o) => s + (o.dias || 0), 0);
  const uteis = A.diasUteis ? A.diasUteis(desde(30), hoje()) : 22;
  const absente = hc && uteis ? diasPerdidos / (hc * uteis) : null;
  const meses = []; for (let i = 5; i >= 0; i--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); meses.push(d.toISOString().slice(0, 7)); }
  const porMes = meses.map(m => ({ m, n: saidas.filter(s => s.mes === m).length }));
  return { hc, deslMes, turnover, absente, diasPerdidos, uteis, porMes, saidas };
}

const MOTIVO_TIPO = { 'Pedido de demissão': 'Voluntário', 'Abandono de emprego': 'Voluntário', 'Término do contrato de experiência': 'Involuntário', 'Dispensa sem justa causa': 'Involuntário', 'Dispensa por justa causa': 'Involuntário', 'Acordo entre as partes': 'Acordo', 'Transferência ou promoção interna': 'Movimentação', 'Outro': 'Outro' };
function saidasAnalise(D) {
  const s12 = (D.quadro.saidas || []).filter(s => (s.desligamento || s.detectadoEm || '') >= desde(365));
  const motivoDe = s => D.motivos[s.chave] || '';
  const porMotivo = {}; s12.forEach(s => { const m = motivoDe(s) || 'Sem motivo informado'; porMotivo[m] = (porMotivo[m] || 0) + 1; });
  const tipos = { Voluntário: 0, Involuntário: 0, Acordo: 0, Movimentação: 0, Outro: 0, 'Sem motivo': 0 };
  s12.forEach(s => { const m = motivoDe(s); tipos[m ? MOTIVO_TIPO[m] || 'Outro' : 'Sem motivo']++; });
  const faixa = s => { const a = s.admissao, d = s.desligamento || s.detectadoEm; if (!a || !d) return 'Sem data'; const m = (new Date(d) - new Date(a)) / (30.44 * 864e5); return m < 3 ? 'Até 3 meses' : m < 6 ? '3 a 6 meses' : m < 12 ? '6 a 12 meses' : 'Mais de 1 ano'; };
  const porFaixa = { 'Até 3 meses': 0, '3 a 6 meses': 0, '6 a 12 meses': 0, 'Mais de 1 ano': 0, 'Sem data': 0 }; s12.forEach(s => porFaixa[faixa(s)]++);
  return { total: s12.length, porMotivo, tipos, porFaixa };
}
// curva de retenção da formação: dos que começaram há pelo menos N dias, quantos seguiam na operação no dia N
function retencao(D) {
  const saidas = new Map((D.quadro.saidas || []).map(s => [norm(s.nome), s.desligamento || s.detectadoEm]));
  const lin = D.form.filter(r => r.dataInicio).map(r => {
    let saiu = saidas.get(norm(r.nome)) || '';
    if (!saiu && (r.status === 'Reprovado' || r.status === 'Desistente')) saiu = r.dataFim || r.dataInicio;
    const s = D.sup.get(r.id); if (!saiu && s && s.concluido && s.resultadoFinal !== 'Efetivado') saiu = s.concluidoEm || '';
    return { r, ini: r.dataInicio, saiu };
  });
  const marcos = [30, 60, 90, 180];
  const taxa = (xs, n) => { const el = xs.filter(x => x.ini <= desde(n)); if (!el.length) return null; const ok = el.filter(x => !x.saiu || (new Date(x.saiu) - new Date(x.ini)) / 864e5 > n); return { pct: ok.length / el.length, n: el.length }; };
  const turmas = {}; lin.forEach(x => (turmas[x.r.turma || 'Sem turma'] = turmas[x.r.turma || 'Sem turma'] || []).push(x));
  return { marcos, geral: marcos.map(n => taxa(lin, n)), turmas: Object.entries(turmas).map(([t, xs]) => ({ t, ini: xs.map(x => x.ini).sort()[0], cad: xs.length, v: marcos.map(n => taxa(xs, n)) })).sort((a, b) => (b.ini || '').localeCompare(a.ini || '')).slice(0, 10) };
}
function funil(D) {
  const f = D.form;
  const enviados = f.filter(r => r.enviadoSupEm || r.etapa === 'supervisao' || (r.etapa === 'concluido' && D.sup.has(r.id)));
  const efetivados = f.filter(r => r.status === 'Aprovado' && D.sup.has(r.id) && D.sup.get(r.id).concluido);
  const perdasTrein = f.filter(r => r.status === 'Reprovado' || (r.status === 'Desistente' && !D.sup.has(r.id)));
  const perdasExp = f.filter(r => D.sup.has(r.id) && D.sup.get(r.id).concluido && r.status !== 'Aprovado');
  const turmas = new Map();
  f.forEach(r => { const t = r.turma || 'Sem turma'; const x = turmas.get(t) || { turma: t, ini: r.dataInicio || '', cad: 0, trein: 0, exp: 0, efet: 0, perda: 0 };
    x.cad++; if (r.etapa === 'treinamento') x.trein++; if (r.etapa === 'supervisao') x.exp++;
    if (efetivados.includes(r)) x.efet++; if (perdasTrein.includes(r) || perdasExp.includes(r)) x.perda++;
    if (r.dataInicio && (!x.ini || r.dataInicio < x.ini)) x.ini = r.dataInicio; turmas.set(t, x); });
  return { cad: f.length, emTrein: f.filter(r => r.etapa === 'treinamento').length, enviados: enviados.length, emExp: f.filter(r => r.etapa === 'supervisao').length, efetivados: efetivados.length, perdasTrein: perdasTrein.length, perdasExp: perdasExp.length, turmas: [...turmas.values()].sort((a, b) => (b.ini || '').localeCompare(a.ini || '')) };
}

function porSupervisor(D, I) {
  const m = new Map(), FORA = 'Supervisor fora do BD ADM (planilha desatualizada)';
  const atuais = (A.supAtuais && A.supAtuais()) || new Set(D.ativosBD.map(c => norm(c.supervisor)).filter(Boolean));
  const g = nome => { let k = (nome || 'Sem supervisor').toUpperCase(); if (nome && atuais.size && !atuais.has(norm(nome))) k = FORA; if (!m.has(k)) m.set(k, { sup: k, hc: 0, ferias: 0, desl90: 0, faltas: 0, atrasos: 0, atest: 0, diasAt: 0, medidas: 0, feedbacks: 0, trein90: 0 }); return m.get(k); };
  const supDe = new Map(); D.ativosBD.forEach(c => { supDe.set(chaveP(c.mat, c.nome), c.supervisor); supDe.set('n:' + norm(c.nome), c.supervisor); });
  D.ativosBD.forEach(c => { const x = g(c.supervisor); x.hc++; if (c.status !== 'Ativo') x.ferias++; });
  I.saidas.filter(s => (s.desligamento || s.detectadoEm || '') >= desde(90)).forEach(s => g(s.supervisor).desl90++);
  D.oc.filter(o => o.data >= desde(30)).forEach(o => { const x = g(o.supervisor || supDe.get(chaveP(o.matricula, o.nome)) || supDe.get('n:' + norm(o.nome)));
    if (o.tipo === 'Falta') x.faltas++; else if (o.tipo === 'Atraso') x.atrasos++; else if (o.tipo === 'Atestado') { x.atest++; x.diasAt += o.dias || 0; } else if (o.tipo === 'Feedback') x.feedbacks++; else x.medidas++; });
  D.regs.filter(r => r.presenca === 'Presente' && (r.data || '') >= desde(90)).forEach(r => { const s = r.supervisor || supDe.get(chaveP(r.matricula, r.nome)); if (s) g(s).trein90++; });
  return [...m.values()].filter(x => x.hc || x.desl90 || x.faltas || x.medidas).sort((a, b) => (a.sup === FORA) - (b.sup === FORA) || b.hc - a.hc || cmpTxt(a.sup, b.sup)).map(x => ({ ...x, fora: x.sup === FORA }));
}

/* ---------------- tela (mesmo visual do Planejamento e da Qualidade) ---------------- */
function render() {
  const D = dados(), P = pendencias(D), I = indicadores(D), Fu = funil(D), S = porSupervisor(D, I);
  const urg = P.filter(p => p.nivel === 'alta').reduce((s, p) => s + p.itens.length, 0), aten = P.filter(p => p.nivel === 'media').reduce((s, p) => s + p.itens.length, 0);
  contador(urg + aten);
  const nivelTxt = { alta: 'Urgente', media: 'Atenção', baixa: 'Planejar' };
  const u = (window.NUVEM && NUVEM.usuario && NUVEM.usuario()) || { nome: 'Emerson', perfil: 'Administrador' };
  const perfil = u.perfil, eq = window.NUVEM && NUVEM.equipe && NUVEM.equipe();
  // na seção Supervisão, só o que é da supervisão (atalhos e pendências)
  const DA_SUP = ['analise-sup', 'buscar', 'ajustes'];
  const naSup = document.body.dataset.secao === 'supervisao';
  const atalhos = ATALHOS.filter(a => a.perfis.includes(perfil) && podeVer(a.aba) && (!naSup || DA_SUP.includes(a.aba)));
  const Pv = naSup ? P.filter(p => DA_SUP.includes(p.aba)) : P;
  const expL = D.form.filter(r => r.etapa === 'supervisao').map(r => { const sv = D.sup.get(r.id), ini = (sv && sv.experiencia && sv.experiencia.inicio) || r.enviadoSupEm || r.dataHabilitacao || hoje(); const fim = (sv && sv.experiencia && sv.experiencia.fim) || somaDias(ini, EXP_TOTAL); return { nome: r.nome, fim, d: diasAte(fim), sup: r.supervisor || '' }; }).sort((a, b) => a.d - b.d);
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'], mt = m => m ? MES[+m.slice(5, 7) - 1] + '/' + m.slice(0, 4) : '';
  const oc30 = D.oc.filter(o => o.data >= desde(30)), c30 = t => oc30.filter(o => o.tipo === t).length;
  const desl90 = I.saidas.filter(s => (s.desligamento || s.detectadoEm || '') >= desde(90)).length;
  const pd = A.pulsoDesempenho ? A.pulsoDesempenho() : null;
  const mons = A.monitorias ? A.monitorias() : [], um = mons.length ? mons.map(m => m.data || '').sort().pop().slice(0, 7) : '', mm = mons.filter(m => (m.data || '').startsWith(um));
  const notaMon = (() => { const v = mm.map(m => m.nota).filter(x => x !== null && x !== undefined && isFinite(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; })();
  const k = (t, v, s) => `<div class="pj-k gk"><small>${t}</small><b>${v}</b>${s ? `<span class="db-delta neutro">${s}</span>` : ''}</div>`;
  const card = (id, span, ic, tit, sub, corpo, extra = '') => `<article class="pj-c pj-s${span}" id="${id}"><header><span class="pj-ic">${G.ic(ic)}</span><div><h3>${tit}</h3>${sub ? `<p>${sub}</p>` : ''}</div>${extra ? `<div class="pj-hx">${extra}</div>` : ''}</header>${corpo}</article>`;
  const equipeTxt = perfil === 'Supervisão' ? (eq && eq.supervisor ? `Equipe de <b>${esc(eq.supervisor)}</b>` : '<span class="g-and" style="background:#ffd6d1">Seu nome não foi achado como supervisor no BD ADM</span>') : perfil === 'Treinamento' ? 'Formação inicial, reciclagens e ocorrências' : 'Todas as equipes';
  // pulso por operação
  const pulso = pd && pd.ops.length ? pd.ops.map(o => { const qt = o.q.reduce((a, b) => a + b, 0);
    return `<div class="mn-op"><h4>${esc(o.op)} <small>${mt(o.mes)} · ${o.n} consultor(es)</small></h4>
      ${qt ? `<div class="pj-qb mn-qb">${o.q.map((n, i) => n ? `<div class="pj-qf" style="flex:${n};--c:${['#12a150', '#7cb342', '#f2a900', '#e0443e'][i]}" data-tip="Q${i + 1}: ${n} consultor(es)">Q${i + 1}<em>${n}</em></div>` : '').join('')}</div><small class="mn-q4">${o.alerta.length} consultor(es) com Q4 em 2 ou mais indicadores</small>` : ''}
      <div class="mn-ks">${o.itens.map(x => `<div><small>${esc(x.r)}</small><b>${x.txt}</b>${x.delta}</div>`).join('')}</div></div>`; }).join('') : '';
  // resumo de planejamento da equipe (relatório de desempenho do último mês; a supervisão só recebe a própria equipe)
  const indP = A.indicadoresPlano ? A.indicadoresPlano() : [], planMes = indP.map(o => o.mes).filter(Boolean).sort().pop() || '';
  const CHAVE = ['Efetividade', 'Aceites', 'Matrículas', 'Aceites reingresso', 'Matrículas reingresso', 'Revertidos', 'Taxa de reversão', 'ABS', 'C-SAT final', 'Nota monitor', 'Aderência'];
  const planEq = indP.length ? indP.map(o => { const po = pd && pd.ops.find(x => x.op === o.op), qt = po ? po.q.reduce((a, b) => a + b, 0) : 0;
    return `<div class="mn-op"><h4>${esc(o.op)} <small>${mt(o.mes)}${po ? ` · ${po.n} consultor(es)` : ''}</small></h4>
      ${qt ? `<div class="pj-qb mn-qb">${po.q.map((n, i) => n ? `<div class="pj-qf" style="flex:${n};--c:${['#12a150', '#7cb342', '#f2a900', '#e0443e'][i]}" data-tip="Q${i + 1}: ${n} consultor(es)">Q${i + 1}<em>${n}</em></div>` : '').join('')}</div><small class="mn-q4">${po.alerta.length} consultor(es) com Q4 em 2 ou mais indicadores</small>` : ''}
      <div class="mn-ks">${o.ind.filter(x => CHAVE.includes(x.rot)).map(x => `<div><small>${esc(x.rot)}</small><b>${x.txt}</b>${x.a !== null && x.a !== undefined ? DB.delta(x.v, x.a, x.sentido, x.tipo === 'pct' ? 'pct' : /tempo/i.test(x.tipo) ? 'tempo' : '') : ''}</div>`).join('')}</div></div>`; }).join('') : '';
  // resumo de monitorias da equipe (último mês com monitoria)
  const qualMes = window.MON_MESES ? (MON_MESES()[0] || '') : '', MR = qualMes && window.MON_RESUMO ? MON_RESUMO(qualMes) : null, kq = MR && MR.kpi;
  const qualEq = kq && kq.total ? `<div class="mn-ks mn-qk">
      <div><small>Nota média</small><b>${kq.nota === null ? '—' : fmt(kq.nota, 1) + '%'}</b>${kq.notaAnt !== null && kq.nota !== null ? DB.delta(kq.nota / 100, kq.notaAnt / 100, 1, 'pct') : ''}</div>
      <div><small>Monitorias</small><b>${kq.total}</b>${kq.geral && kq.geral.meta ? `<span class="db-delta neutro">${fmt(kq.geral.feitas / kq.geral.meta * 100, 0)}% da meta</span>` : ''}</div>
      <div><small>Com feedback</small><b>${fmt(kq.fb.com / kq.total * 100, 0)}%</b><span class="db-delta neutro">${kq.fb.pend} pendente(s)</span></div>
      <div><small>Consultores sem monitoria</small><b>${kq.semMon || 0}</b><span class="db-delta neutro">de ${kq.ativos || 0} ativos</span></div></div>
    ${kq.pecs && kq.pecs.length ? `<h5 class="mn-h5">Ofensores mais frequentes</h5>${kq.pecs.slice(0, 4).map(x => `<div class="gq-of"><span>${esc(x.pec)}</span><i style="--w:${Math.max(4, x.mons / kq.total * 100)}%"></i><b>${x.mons}</b></div>`).join('')}` : ''}
    ${kq.ofensores && kq.ofensores.length ? `<h5 class="mn-h5">Menores notas do mês</h5><ul class="mn-exp">${kq.ofensores.slice(0, 5).map(x => `<li><b>${esc(x.nome)}</b><span class="${x.v < 70 ? 'r' : x.v < 85 ? 'a' : ''}">${fmt(x.v, 1)}% · ${x.q} monit.</span></li>`).join('')}</ul>` : ''}` : '';
  // desligamentos por mês (gráfico com as cores do tema)
  const maxD = Math.max(1, ...I.porMes.map(x => x.n));
  const desl = `<div class="mn-desl">${I.porMes.map(x => `<div><span style="--h:${Math.round(x.n / maxD * 100)}%"><b>${x.n}</b></span><small>${mesTxt(x.m)}</small></div>`).join('')}</div>`;
  // pendências
  const pend = Pv.length ? `<div class="mn-pend">${Pv.map((p, i) => `<details class="mn-pi mn-${p.nivel}"${i < 2 && p.nivel === 'alta' ? ' open' : ''}><summary><span class="mn-pic">${G.ic(p.ic, '')}</span><span class="mn-ptx"><b>${esc(p.titulo)}</b><small>${esc(p.desc)}</small></span><span class="mn-niv">${nivelTxt[p.nivel]}</span><b class="mn-pn">${p.itens.length}</b></summary>
    <ul>${p.itens.slice(0, 60).map(x => `<li><b>${esc(x.nome)}</b><small>${esc(x.info)}</small></li>`).join('')}${p.itens.length > 60 ? `<li class="dica">e mais ${p.itens.length - 60}…</li>` : ''}</ul>
    ${podeVer(p.aba) ? `<button type="button" class="btn btn-sec btn-mini" data-ir="${p.aba}">${G.ic('arrow-right', '')}Abrir ${esc(NOME_ABA[p.aba] || '')}</button>` : ''}</details>`).join('')}</div>` : `<div class="mn-ok">${G.ic('check', '')}<span>Nenhuma pendência. Equipe em dia.</span></div>`;
  // equipes
  const mx = (f) => Math.max(1, ...S.map(f));
  const cal = (v, m, inv) => v ? ` class="pj-hc" style="--h:${Math.round((inv ? 1 - v / m : v / m) * 120)}"` : '';
  const equipes = S.length ? `<div class="pj-tabw"><table class="pj-tab pj-calor"><thead><tr><th>Supervisor</th><th>Equipe</th><th>Férias/afast.</th><th>Desligados 90d</th><th>Faltas 30d</th><th>Atrasos 30d</th><th>Atestados 30d (dias)</th><th>Advert./susp.</th><th>Feedbacks</th><th>Treinados 90d</th></tr></thead><tbody>
    ${S.map(x => `<tr${x.fora ? ' class="pn-fora"' : ''}><td>${x.fora ? `<span class="dica">${esc(x.sup)}</span>` : esc(tit(x.sup))}</td><td>${x.hc}</td><td>${x.ferias || '—'}</td><td${cal(x.desl90, mx(y => y.desl90), true)}>${x.desl90 || '—'}</td><td${cal(x.faltas, mx(y => y.faltas), true)}>${x.faltas || '—'}</td><td${cal(x.atrasos, mx(y => y.atrasos), true)}>${x.atrasos || '—'}</td><td${cal(x.atest, mx(y => y.atest), true)}>${x.atest ? `${x.atest} (${x.diasAt})` : '—'}</td><td${cal(x.medidas, mx(y => y.medidas), true)}>${x.medidas || '—'}</td><td>${x.feedbacks || '—'}</td><td>${x.hc ? `${x.trein90} <small class="dica">${pct(Math.min(1, x.trein90 / x.hc))}</small>` : x.trein90 || '—'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="dica">Importe o BD da operação para ver as equipes.</p>';
  raiz.innerHTML = `<section class="pj-hero">
    <div class="pj-hero-top"><div><small>Minha área · ${esc(perfil)}</small><h1>Olá, ${esc(tit(String(u.nome || u.usuario || '').split(' ')[0]))}</h1><p>${equipeTxt} · ${new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}</p></div>
      <div class="pj-filtros"><label>&nbsp;<span class="qd-bts">${naSup && A.lancarMonitoria && (!window.NUVEM || !NUVEM.pode || NUVEM.pode('monitorar')) ? `<button type="button" class="pj-btn" id="pnMon" data-perm="monitorar">${G.ic('plus')} Lançar monitoria</button><button type="button" class="pj-btn" id="pnFb" data-perm="monitorar">${G.ic('clipboard')} Lançar feedback</button>` : ''}<button type="button" class="pj-btn" id="pnRel" data-perm="imprimir">${G.ic('print')} Relatório do mês</button><button type="button" class="pj-btn" id="pnAtualizar">${G.ic('clock')} Atualizar</button></span></label></div></div>
    <div class="pj-kpis">
      ${k('Equipe', I.hc, D.quadro.importadoEm ? `${D.ativosBD.filter(c => !/^ativ/.test(norm(c.status))).length} férias/afast.` : 'importe o BD')}
      ${k('Pendências', urg + aten, `${urg} urgente(s)`)}
      ${k('Em experiência', Fu.emExp, 'acompanhar')}
      ${k('Desligados 90d', desl90, `${I.deslMes} no mês`)}
      ${k('Faltas 30d', c30('Falta'), `${c30('Atraso')} atraso(s)`)}
      ${k('Atestados 30d', c30('Atestado'), `${oc30.filter(o => o.tipo === 'Atestado').reduce((s, o) => s + (o.dias || 0), 0)} dia(s)`)}
      ${mm.length ? k('Nota monitorias', notaMon === null ? '—' : fmt(notaMon, 1) + '%', `${mm.length} em ${mt(um)}`) : ''}
    </div>
    ${atalhos.length ? `<div class="mn-atalhos">${atalhos.map(a => `<button type="button" class="pj-btn" data-ir="${a.aba}">${G.ic(a.ic, '')} ${esc(a.t)}</button>`).join('')}</div>` : ''}
  </section>
  <div id="monFormWrap"></div>
  <div class="pj-g12">
    ${perfil === 'Consulta' ? '' : card('mnPend', 12, 'flag', 'Pendências', 'Em ordem de prioridade · clique para ver os nomes e abrir a guia certa', pend)}
    ${planEq ? card('mnPlan', 6, 'chart', perfil === 'Supervisão' ? 'Planejamento da equipe' : 'Planejamento', `Relatório de desempenho de ${mt(planMes)} · comparado com o mês anterior`, planEq, !naSup && podeVer('desempenho') ? `<button type="button" class="btn btn-sec btn-mini" data-ir="desempenho">${G.ic('chart', '')}Abrir</button>` : '') : ''}
    ${qualEq ? card('mnQual', 6, 'headset', perfil === 'Supervisão' ? 'Monitorias da equipe' : 'Monitorias', `${mt(qualMes)} · nota, meta e feedback`, qualEq, !naSup && podeVer('monitorias') ? `<button type="button" class="btn btn-sec btn-mini" data-ir="monitorias">${G.ic('headset', '')}Abrir</button>` : '') : ''}
    ${card('mnEq', 12, 'users', perfil === 'Supervisão' ? 'Minha equipe' : 'Visão por supervisor', 'Equipe ativa no BD, desligamentos (90 dias), ocorrências (30 dias) e treinamentos (90 dias) · vermelho = mais ocorrências', equipes)}
    ${card('mnDesl', 6, 'down', 'Desligamentos por mês', 'Histórico guardado a cada importação do BD', I.saidas.length ? desl + '<p class="dica">Turnover do mês = desligados ÷ (ativos + desligados).</p>' : '<p class="dica">Aparece depois que o BD for importado.</p>')}
    ${card('mnExp', 6, 'headset', 'Período de experiência', 'Consultores enviados pelo treinamento', `<div class="pj-mini gp">${[['Em experiência', Fu.emExp], ['Efetivados', Fu.efetivados], ['Desligados na experiência', Fu.perdasExp], ['Retenção', Fu.efetivados + Fu.perdasExp ? pct(Fu.efetivados / (Fu.efetivados + Fu.perdasExp)) : '—']].map(([r, v]) => `<div class="pj-st"><small>${r}</small><b>${v}</b></div>`).join('')}</div>
      ${expL.length ? `<ul class="mn-exp">${expL.slice(0, 12).map(x => `<li><b>${esc(tit(x.nome))}</b><span class="${x.d < 0 ? 'r' : x.d <= 15 ? 'a' : ''}">${x.d < 0 ? 'venceu em ' + dataBR(x.fim) : 'termina em ' + dataBR(x.fim) + ' · ' + x.d + ' dia(s)'}</span></li>`).join('')}</ul>${podeVer('analise-sup') ? `<button type="button" class="btn btn-sec btn-mini" data-ir="analise-sup">${G.ic('arrow-right', '')}Abrir Análise supervisão</button>` : ''}` : '<p class="dica">Ninguém em período de experiência agora.</p>'}`)}
  </div>`;
  G.icones(raiz);
  document.getElementById('pnAtualizar').onclick = render;
  if (document.getElementById('pnMon')) document.getElementById('pnMon').onclick = () => A.lancarMonitoria();
  if (document.getElementById('pnFb')) document.getElementById('pnFb').onclick = () => A.lancarFeedback();
  document.getElementById('pnRel').onclick = () => A.relatorioMensal && A.relatorioMensal();
  raiz.querySelectorAll('[data-ir]').forEach(b => b.onclick = () => A.abrirAba(b.dataset.ir));
}
const tit = s => String(s || '').toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase()).replace(/\b(De|Da|Do|Dos|Das|E)\b/g, x => x.toLowerCase());
const z = v => v ? v : '<span class="zero">0</span>';
// atalhos de cada perfil (só aparecem se a guia estiver liberada)
const ATALHOS = [
  { t: 'Novo cadastro', d: 'Treinando da turma', ic: 'plus', aba: 'cadastro', perfis: ['Treinamento', 'Administrador'] },
  { t: 'Análise treinamento', d: 'Apontamentos e envio', ic: 'exam', aba: 'analise-trein', perfis: ['Treinamento', 'Administrador'] },
  { t: 'Minha equipe', d: 'Ficha de cada consultor', ic: 'users', aba: 'buscar', perfis: ['Supervisão'] },
  { t: 'Análise supervisão', d: 'Período de experiência', ic: 'headset', aba: 'analise-sup', perfis: ['Supervisão', 'Administrador'] },
  { t: 'Registrar treinamento', d: 'Reciclagem ou alinhamento', ic: 'rocket', aba: 'at-cadastro', perfis: ['Treinamento', 'Administrador'] },
  { t: 'Lançar ocorrência', d: 'Atestado, falta, feedback…', ic: 'flag', aba: 'buscar', perfis: ['Treinamento', 'Administrador'] },
  { t: 'Buscar consultor', d: 'Perfil e ocorrências', ic: 'search', aba: 'buscar', perfis: ['Gerência'] },
  { t: 'Dashboard formação', d: 'Indicadores das turmas', ic: 'chart', aba: 'dashboard', perfis: ['Gerência', 'Consulta'] },
  { t: 'Dashboard ativos', d: 'Reciclagens e alinhamentos', ic: 'chart', aba: 'at-dashboard', perfis: ['Gerência', 'Consulta'] },
  { t: 'Importar BD', d: 'Atualizar o quadro do mês', ic: 'database', aba: 'config', perfis: ['Administrador'] }
];
function contador(n) { const c = document.getElementById('contPend'); if (c) { c.textContent = n; c.hidden = !n; c.title = n + ' pendência(s) urgentes ou de atenção'; } }
window.PAINEL_RESUMO = () => { try { const d = dados(); return { pend: pendencias(d), ativos: d.ativosBD, quadro: d.quadro, oc: d.oc || [], regs: d.regs || [] }; } catch (e) { console.error(e); return null; } };
const contarPend = () => { try { contador(pendencias(dados()).filter(p => p.nivel !== 'baixa').reduce((s, p) => s + p.itens.length, 0)); } catch (e) { /* contador é opcional */ } };
const NOME_ABA = { 'analise-trein': 'Análise treinamento', 'analise-sup': 'Análise supervisão', 'at-registros': 'Registros', 'at-base': 'Base de dados', buscar: 'Buscar consultor', desempenho: 'Desempenho', monitorias: 'Monitorias' };

document.addEventListener('aba-aberta', e => { if (e.detail === 'painel') render(); });
window.addEventListener('dados-atualizados', () => { if (document.getElementById('aba-painel').classList.contains('ativo')) render(); else contarPend(); });
if (document.getElementById('aba-painel').classList.contains('ativo')) render();
else contarPend();
})();
