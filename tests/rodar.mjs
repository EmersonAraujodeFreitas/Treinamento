/* =========================================================
   Painel de Controle · testes automáticos
   Sobe o servidor interno com um banco em memória (dados fictícios), confere a separação
   por perfil no servidor, o histórico/desfazer de importações, a retenção e abre todas as
   telas no navegador procurando erros e problemas de contraste.
   Uso (na pasta do repositório):  node tests/rodar.mjs        (precisa do pacote "playwright")
   Só a parte do servidor:          node tests/rodar.mjs --sem-tela
   ========================================================= */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORTA = 18000 + Math.floor(Math.random() * 1000), BASE = `http://localhost:${PORTA}`;
const SEM_TELA = process.argv.includes('--sem-tela');
let falhas = 0, oks = 0;
const ok = (cond, msg) => { if (cond) { oks++; console.log('  ✔', msg); } else { falhas++; console.log('  ✘', msg); } };

/* ---------- servidor de teste ---------- */
const cfgArq = path.join(os.tmpdir(), `painel-teste-${PORTA}.json`);
fs.writeFileSync(cfgArq, JSON.stringify({ porta: PORTA, banco: ':memory:', segredoSessao: 'teste-segredo-de-sessao-com-mais-de-40-caracteres', pimenta: 'teste-pimenta-com-mais-de-vinte-caracteres', adminSenhaInicial: 'Inicial2026x' }));
const srv = spawn(process.execPath, [path.join(RAIZ, 'servidor-interno', 'servidor.mjs')], { env: { ...process.env, CONFIG: cfgArq }, stdio: ['ignore', 'pipe', 'pipe'] });
let logSrv = ''; srv.stdout.on('data', d => { logSrv += d; }); srv.stderr.on('data', d => { logSrv += d; });
const fim = code => { try { srv.kill(); } catch (e) { /* ok */ } try { fs.unlinkSync(cfgArq); } catch (e) { /* ok */ } process.exit(code); };
for (let i = 0; i < 50; i++) { try { await fetch(BASE + '/saude'); break; } catch (e) { await new Promise(r => setTimeout(r, 200)); } }

/* ---------- cliente da API ---------- */
const DISP = 'a'.repeat(32);
async function api(tok, metodo, caminho, corpo) {
  const r = await fetch(BASE + caminho, { method: metodo, headers: { 'Content-Type': 'application/json', 'X-Dispositivo': DISP, ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
  const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.erro || 'HTTP ' + r.status); e.status = r.status; throw e; } return j;
}
async function entrar(usuario, senha, nova) {
  let j = await api(null, 'POST', '/login', { usuario, senha });
  if (j.usuario.trocarSenha) j = await api(j.token, 'POST', '/senha', { atual: senha, nova });
  return j.token;
}

try {
  console.log('Servidor de teste em', BASE);
  const saude = await api(null, 'GET', '/saude');
  ok(saude.ok && saude.interno, 'servidor interno responde /saude');

  /* ---------- dados fictícios ---------- */
  const adm = await entrar('EMERSON', 'Inicial2026x', 'Admin2026xyz');
  const pessoa = (mat, nome, sup, extra = {}) => ({ mat: String(mat), nome, supervisor: sup, operacao: 'Captação', status: 'Ativo', nascimento: '1990-01-01', bairro: 'Centro', cidade: 'Salvador', email: nome.split(' ')[0].toLowerCase() + '@exemplo.com', ...extra });
  const quadro = {
    itens: [pessoa(1001, 'MARIA FICTICIA SOUZA', 'SUPERVISOR ALFA'), pessoa(1002, 'JOAO TESTE LIMA', 'SUPERVISOR ALFA'), pessoa(1003, 'ANA EXEMPLO ROCHA', 'SUPERVISOR BETA'), pessoa(1004, 'CARLOS MODELO DIAS', 'SUPERVISOR BETA')],
    saidas: [{ chave: 's1', mat: '1005', nome: 'PEDRO ANTIGO ALVES', supervisor: 'SUPERVISOR ALFA', status: 'Desligado', desligamento: '2020-01-10' }, { chave: 's2', mat: '1006', nome: 'LUCIA SAIDA NUNES', supervisor: 'SUPERVISOR BETA', status: 'Desligado', desligamento: '2026-10-01' }],
    gestao: [{ nome: 'SUPERVISOR ALFA', cargo: 'SUPERVISOR' }, { nome: 'SUPERVISOR BETA', cargo: 'SUPERVISOR' }]
  };
  const t0 = new Date().toISOString();
  const mon = (id, mat, nome, sup, data) => ({ id, nome, matricula: mat, supervisor: sup, data, nota: 90, criadoEm: t0, atualizadoEm: t0 });
  const form = (id, nome, etapa) => ({ id, nome, etapa, turma: 'T1', email: 'x@exemplo.com', telefone: '(71) 90000-0000', nascimento: '2000-01-01', dataInicio: '2026-09-01', dataFim: '2026-09-20', status: etapa === 'treinamento' ? 'Em treinamento' : 'Aprovado', atualizadoEm: t0 });
  await api(adm, 'POST', '/sincronizar', {
    valores: { quadro, motivos: { s1: 'Pedido', s2: 'Abandono' }, pessoas: { apelidos: {} } },
    listas: {
      monitorias: { salvar: [mon('m1', '1001', 'MARIA FICTICIA SOUZA', 'SUPERVISOR ALFA', '2026-11-05'), mon('m2', '1003', 'ANA EXEMPLO ROCHA', 'SUPERVISOR BETA', '2026-11-06'), mon('m-velha', '1002', 'JOAO TESTE LIMA', 'SUPERVISOR ALFA', '2019-01-10')] },
      formacao: { salvar: [form('f1', 'MARIA FICTICIA SOUZA', 'supervisao'), form('f2', 'ANA EXEMPLO ROCHA', 'supervisao'), form('f3', 'NOVO TREINANDO SILVA', 'treinamento'), form('f4', 'RECEM ENVIADO COSTA', 'supervisao')] },
      analises: { salvar: [{ id: 'a1', tipo: 'supervisao', treinandoId: 'f1', atualizadoEm: t0 }, { id: 'a2', tipo: 'supervisao', treinandoId: 'f2', atualizadoEm: t0 }] },
      admissao: { salvar: [{ id: 'f1', treinandoId: 'f1', nome: 'MARIA FICTICIA SOUZA', itens: {}, atualizadoEm: t0 }, { id: 'f2', treinandoId: 'f2', nome: 'ANA EXEMPLO ROCHA', itens: {}, atualizadoEm: t0 }] }
    }
  });
  for (const [u, nome, perfil] of [['SUP.ALFA', 'Supervisor Alfa', 'Supervisão'], ['1001', 'Maria Ficticia Souza', 'Consultor'], ['QUAL.TESTE', 'Qualidade Teste', 'Qualidade'], ['COORD.TESTE', 'Coord Teste', 'Coordenação'], ['GER.TESTE', 'Ger Teste', 'Gerência']])
    await api(adm, 'POST', '/admin/usuarios', { usuario: u, nome, perfil, senha: 'Provisoria2026' });

  /* ---------- separação por perfil (no servidor) ---------- */
  console.log('\nSeparação por perfil');
  const sup = await entrar('SUP.ALFA', 'Provisoria2026', 'Supervisor2026x');
  const es = (await api(sup, 'GET', '/estado')).datasets;
  ok(es.quadro.itens.length === 2 && es.quadro.itens.every(c => c.supervisor === 'SUPERVISOR ALFA'), 'supervisão recebe só a própria equipe no BD');
  ok((es.monitorias || []).every(m => m.supervisor === 'SUPERVISOR ALFA'), 'supervisão recebe só monitorias da equipe');
  const ids = (es.formacao || []).map(f => f.id).sort().join(',');
  ok(ids === 'f1,f4', `supervisão recebe só treinandos enviados e que não são de outra equipe (${ids})`);
  ok((es.formacao || []).every(f => !f.email && !f.telefone && !f.nascimento), 'supervisão não recebe e-mail, telefone nem nascimento dos treinandos');
  ok((es.analises || []).map(a => a.id).join(',') === 'a1', 'supervisão recebe só as análises dos seus treinandos');
  ok((es.admissao || []).map(a => a.id).join(',') === 'f1', 'supervisão recebe só o checklist dos seus treinandos');
  ok(Object.keys(es.motivos || {}).join(',') === 's1', 'supervisão recebe só o motivo de desligamento da própria equipe');
  const recusa = await api(sup, 'POST', '/sincronizar', { listas: { monitorias: { salvar: [mon('m9', '1003', 'ANA EXEMPLO ROCHA', 'SUPERVISOR BETA', '2026-11-07')] } } });
  ok((recusa.recusados || []).some(r => r.id === 'm9'), 'supervisão não grava monitoria de outra equipe');

  const con = await entrar('1001', 'Provisoria2026', 'Consultor2026x');
  const ec = (await api(con, 'GET', '/estado')).datasets;
  ok(ec.quadro.itens.length === 1 && ec.quadro.itens[0].mat === '1001', 'consultor recebe só o próprio cadastro');
  ok((ec.monitorias || []).length === 1 && ec.monitorias[0].id === 'm1', 'consultor recebe só as próprias monitorias');
  ok(ec.formacao === null && ec.gestao === null && ec.motivos === null, 'consultor não recebe formação, gestão nem desligamentos');
  let negado = false; try { await api(con, 'GET', '/admin/usuarios'); } catch (e) { negado = e.status === 403; }
  ok(negado, 'consultor não acessa a administração');

  const qual = await entrar('QUAL.TESTE', 'Provisoria2026', 'Qualidade2026x');
  const eq = (await api(qual, 'GET', '/estado')).datasets;
  ok(eq.quadro.itens.length === 4 && eq.quadro.itens.every(c => !c.nascimento && !c.email && !c.bairro), 'qualidade vê todas as equipes, sem dados pessoais');
  ok(eq.formacao === null, 'qualidade não recebe a formação');

  // plano de ação da coordenação: só a gerência exclui
  const coord = await entrar('COORD.TESTE', 'Provisoria2026', 'Coordenacao2026x'), ger = await entrar('GER.TESTE', 'Provisoria2026', 'Gerencia2026xx');
  await api(coord, 'POST', '/sincronizar', { listas: { acoes: { salvar: [{ id: 'pc1', tipo: 'coord', indicador: 'Aceite', meta: '8', criadoEm: t0, atualizadoEm: t0 }] } } });
  const rc = await api(coord, 'POST', '/sincronizar', { listas: { acoes: { apagar: ['pc1'] } } });
  ok((rc.recusados || []).some(r => r.id === 'pc1') && ((await api(ger, 'GET', '/estado')).datasets.acoes || []).some(a => a.id === 'pc1'), 'coordenação não exclui plano de ação');
  const rg = await api(ger, 'POST', '/sincronizar', { listas: { acoes: { apagar: ['pc1'] } } });
  ok(!(rg.recusados || []).length && !((await api(ger, 'GET', '/estado')).datasets.acoes || []).some(a => a.id === 'pc1'), 'gerência exclui plano de ação');

  /* ---------- posição no ranking (Top 5) calculada no servidor ---------- */
  console.log('\nRanking');
  const md = { fonte: 'Rel', consolidado: true, metricas: [{ rotulo: 'Aceite · Total', grupo: 'Aceite', sub: 'Total', tipo: 'somar' }, { rotulo: 'Aceite · Quartil', grupo: 'Aceite', sub: 'Quartil', tipo: 'quartil', ref: 'Total' }, { rotulo: 'Quartil geral', grupo: 'Geral', sub: 'Quartil geral', tipo: 'quartil' }] };
  const lin = (mat, nome, sup, ac) => ({ fonte: 'Rel', mes: '2026-11', op: 'Admissão', mat, nome, supervisor: sup, v: [ac, 'Q1', 'Q1'] });
  await api(adm, 'POST', '/sincronizar', { valores: { desempenho: { modelos: { Rel: md }, dados: [lin('1001', 'MARIA FICTICIA SOUZA', 'SUPERVISOR ALFA', 50), lin('1002', 'JOAO TESTE LIMA', 'SUPERVISOR ALFA', 80), lin('1003', 'ANA EXEMPLO ROCHA', 'SUPERVISOR BETA', 30), lin('1004', 'CARLOS MODELO DIAS', 'SUPERVISOR BETA', 90)], grupos: { 'Rel|2026-11|Admissão': new Date().toISOString() }, metas: {}, importacoes: [] } } });
  const dc = (await api(con, 'GET', '/estado')).datasets.desempenho;
  ok(dc.dados.length === 1 && JSON.stringify(dc.dados[0].pos['Aceite · Quartil']) === '[3,4]' && JSON.stringify(dc.dados[0].pos['Quartil geral']) === '[3,4]', `consultor recebe só a própria linha com a posição, inclusive no geral (3º de 4) (${JSON.stringify(dc.dados[0] && dc.dados[0].pos)})`);
  const dsp = (await api(sup, 'GET', '/estado')).datasets.desempenho;
  ok(dsp.dados.length === 2 && dsp.dados.find(x => x.mat === '1002').pos['Aceite · Quartil'][0] === 2, 'supervisão recebe a posição na operação inteira, não só na equipe');

  /* ---------- importação: histórico e desfazer ---------- */
  console.log('\nImportações');
  const ini = await api(adm, 'POST', '/importacao/iniciar', { tipo: 'monitorias', arquivo: 'teste.xlsx', ids: ['m1', 'm-nova'], meses: ['2026-11'], linhas: 1 });
  ok(!!ini.id, 'servidor guarda a cópia antes da importação');
  await api(adm, 'POST', '/sincronizar', { listas: { monitorias: { salvar: [{ ...mon('m-nova', '1002', 'JOAO TESTE LIMA', 'SUPERVISOR ALFA', '2026-11-08'), atualizadoEm: new Date(Date.now() + 1000).toISOString() }], apagar: ['m1'] } } });
  let ea = (await api(adm, 'GET', '/estado')).datasets.monitorias.map(m => m.id);
  ok(ea.includes('m-nova') && !ea.includes('m1'), 'importação gravada');
  const hist = await api(adm, 'GET', '/importacoes');
  ok(hist.importacoes[0].podeDesfazer, 'histórico mostra a importação e permite desfazer');
  await api(adm, 'POST', `/importacao/${ini.id}/desfazer`, {});
  ea = (await api(adm, 'GET', '/estado')).datasets.monitorias.map(m => m.id);
  ok(ea.includes('m1') && !ea.includes('m-nova'), 'desfazer volta os dados ao que eram');
  let negDesf = false; try { await api(qual, 'POST', `/importacao/${ini.id}/desfazer`, {}); } catch (e) { negDesf = e.status >= 400; }
  ok(negDesf, 'outra pessoa não desfaz importação de quem importou');

  /* ---------- erros, saúde e retenção ---------- */
  console.log('\nSaúde e retenção');
  await api(sup, 'POST', '/erro', { tipo: 'tela', msg: 'teste de erro 12345678901', onde: 'teste.js:1' });
  const sd = await api(adm, 'GET', '/admin/saude');
  ok(sd.errosTela24h >= 1 && sd.erros.some(e => /\*\*\*/.test(e.detalhe)), 'erro da tela registrado sem números longos');
  await api(adm, 'PUT', '/admin/retencao', { monitoriasMeses: 24, desempenhoMeses: 24, desligadosMeses: 24, logDias: 365, formacaoContatoMeses: 0 });
  const rt = await api(adm, 'POST', '/admin/retencao/aplicar', {});
  ok(rt.res.monitorias === 1 && rt.res.desligados === 1, `retenção apaga o que passou do prazo (${JSON.stringify(rt.res)})`);
  const ed = (await api(adm, 'GET', '/estado')).datasets;
  ok(!ed.monitorias.some(m => m.id === 'm-velha') && ed.quadro.saidas.length === 1 && !('s1' in ed.motivos), 'monitoria antiga, desligado antigo e o motivo dele saíram');

  /* ---------- telas no navegador ---------- */
  if (!SEM_TELA) {
    console.log('\nTelas');
    let pw; try { pw = await import('playwright'); } catch (e) { try { pw = (await import('node:module')).createRequire(import.meta.url)('playwright'); } catch (e2) { pw = null; } }
    if (!pw) console.log('  (pacote playwright não encontrado: telas não testadas)');
    else {
      const b = await pw.chromium.launch(), pg = await (await b.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
      const erros = []; pg.on('pageerror', e => erros.push(String(e.message || e) + ' @ ' + String(e.stack || '').split('\n').slice(1, 3).join(' ').replace(/\s+/g, ' ').slice(0, 200)));
      await pg.goto(BASE + '/'); await pg.fill('#loginUsuario', 'EMERSON'); await pg.fill('#loginSenha', 'Admin2026xyz'); await pg.keyboard.press('Enter');
      await pg.waitForSelector('#menuSecoes [data-secao]', { timeout: 20000 });
      const secoes = await pg.$$eval('#menuSecoes [data-secao]', xs => xs.map(x => x.dataset.secao));
      const contraste = fs.readFileSync(path.join(RAIZ, 'tests', 'contraste.js'), 'utf8');
      const ruins = new Map();
      for (const tema of ['claro', 'escuro']) {
        await pg.evaluate(t => { document.documentElement.dataset.tema = t; }, tema);
        for (const sec of secoes) {
          await pg.click(`#menuSecoes [data-secao="${sec}"]`); await pg.waitForTimeout(700);
          const n = await pg.$$eval('#topoAbas button', xs => xs.filter(x => x.offsetParent).length);
          for (let i = 0; i < Math.max(1, n); i++) {
            if (n) { await pg.evaluate(i2 => { const bs = [...document.querySelectorAll('#topoAbas button')].filter(x => x.offsetParent); if (bs[i2]) bs[i2].click(); }, i); await pg.waitForTimeout(500); }
            const r = await pg.evaluate(contraste); Object.entries(r).forEach(([k, v]) => ruins.set(tema + ' · ' + sec + ' · ' + k, v));
          }
        }
      }
      ok(!erros.length, `nenhum erro de JavaScript ao abrir ${secoes.length} seções nos dois temas${erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''}`);
      ok(!ruins.size, `contraste de texto suficiente${ruins.size ? ': ' + [...ruins.keys()].slice(0, 5).join(' | ') : ''}`);
      const pq = await pg.evaluate(() => (DES_PESSOA({ mat: '1001', nome: 'MARIA FICTICIA SOUZA' }).meses[0] || { quartis: [] }).quartis.map(q => q.rot + ':' + q.pos + '/' + q.tot).join(','));
      ok(pq === 'Aceite:3/4,Geral:3/4', `posição calculada na tela da gestão igual à do servidor (${pq})`);
      // cadastro único: variações de nome achadas pela matrícula do BD
      const ach = await pg.evaluate(() => ['Maria Souza', 'MARIA FICTÍCIA DE SOUZA', 'MARIA FICTICA SOUZA', '1003', 'joao lima', 'Fulano Inexistente'].map(t => { const c = PESSOAS.achar(t); return c ? c.mat : null; }));
      ok(JSON.stringify(ach) === JSON.stringify(['1001', '1001', '1001', '1003', '1002', null]), `nomes com variações encontram a pessoa certa (${JSON.stringify(ach)})`);
      await pg.click('#menuSecoes [data-secao="config"]'); await pg.evaluate(() => APP.abrirAba('config')); await pg.waitForTimeout(1500);
      // conferência: um nome que não existe no BD é ligado à mão e passa a ser encontrado
      await pg.evaluate(() => { const k = 'inovacao_treinamento_monitorias_v1', l = JSON.parse(localStorage.getItem(k) || '[]'); l.push({ id: 'm-local', nome: 'ZEZINHO APELIDO', data: '2026-11-09', nota: 80 }); localStorage.setItem(k, JSON.stringify(l)); });
      await pg.click('#cfgPesConferir'); await pg.waitForTimeout(300);
      ok(await pg.$$eval('#cfgPesRes .ps-lin', xs => xs.length) === 1, 'conferência lista o nome que não está no BD');
      await pg.selectOption('#cfgPesRes select', '1004'); await pg.click('#cfgPesSalvar'); await pg.waitForTimeout(300);
      ok(await pg.evaluate(() => (PESSOAS.achar('Zezinho Apelido') || {}).mat === '1004'), 'ligação feita à mão passa a valer');
      ok(await pg.$eval('#cfgSaude', e => e.textContent.includes('Acessos')), 'Configuração mostra a saúde do sistema');
      ok(await pg.$eval('#cfgImportacoes', e => e.textContent.includes('teste.xlsx')), 'Configuração mostra o histórico de importações');
      // voltar: guias, ficha e janelas são etapas; o voltar do navegador e o botão do site desfazem a última
      const aba = () => pg.evaluate(() => (document.querySelector('.painel.ativo') || { id: '' }).id.replace('aba-', ''));
      await pg.evaluate(() => APP.abrirAba('monitorias')); await pg.evaluate(() => APP.abrirAba('desempenho'));
      await pg.goBack(); await pg.waitForTimeout(300);
      ok(await aba() === 'monitorias', 'voltar do navegador volta para a guia anterior');
      await pg.click('#btnVoltar'); await pg.waitForTimeout(300);
      ok(await aba() === 'config', 'botão Voltar do site volta mais uma etapa');
      await pg.evaluate(() => APP.abrirAba('buscar')); await pg.evaluate(() => document.querySelector('dialog').showModal()); await pg.goBack(); await pg.waitForTimeout(300);
      ok(await pg.evaluate(() => !document.querySelector('dialog[open]')) && await aba() === 'buscar', 'voltar com uma janela aberta só fecha a janela');
      // exportação para o Power Apps: planilha xlsx sem dados pessoais
      const ex = await pg.evaluate(async () => { const { abas } = EXPORTAR_PA.bases(); const b = EXPORTAR_PA.xlsx(abas); const u = new Uint8Array(await b.arrayBuffer()); const txt = new TextDecoder().decode(u); return { n: abas.map(a => a.linhas.length), pk: u[0] === 80 && u[1] === 75, email: /@[a-z0-9-]+\.[a-z]/i.test(txt), b64: btoa(String.fromCharCode(...u.slice(0, 200000))), tam: u.length }; });
      ok(ex.pk && !ex.email && ex.n[1] > 0, `exportação Power Apps: xlsx gerado sem e-mail (${ex.n.join('/')} linhas)`);
      if (process.env.SALVAR_XLSX) (await import('node:fs')).writeFileSync(process.env.SALVAR_XLSX, Buffer.from(ex.b64, 'base64'));
      // app do Power Apps por etapas: com PA_ETAPA só a seção liberada aparece
      const et = await pg.evaluate(() => { window.PA_ETAPA = ['gerente']; APP.montarMenu(); APP.abrirInicio(); const r = [[...document.querySelectorAll('#menuSecoes .sec')].map(b => b.dataset.secao).join(','), document.querySelector('.painel.ativo').id]; delete window.PA_ETAPA; APP.montarMenu(); return r; });
      ok(et[0] === 'gerente' && et[1] === 'aba-resumo', 'etapa gerente do Power Apps: menu só com a visão gerencial');
      await pg.click('#marcaInicio'); await pg.waitForTimeout(300);
      ok(await pg.$eval('#menuSecoes .sec.ativa', e => e.dataset.secao) === await pg.$eval('#menuSecoes .sec:not([data-secao="buscar"])', e => e.dataset.secao), 'clicar na logo abre a página inicial do perfil');
      await b.close();
    }
  }
} catch (e) { falhas++; console.log('  ✘ erro inesperado:', e.message); console.log(logSrv.slice(-2000)); }

console.log(`\n${oks} ok · ${falhas} falha(s)`);
fim(falhas ? 1 : 0);
