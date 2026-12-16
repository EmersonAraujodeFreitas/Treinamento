// Testes da ponte do Power Apps (powerapps/ponte) com um banco em memória no lugar do Dataverse.
// Uso: node tests/ponte.mjs
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = mkdtempSync(join(tmpdir(), 'ponte-'));
const wf = join(tmp, 'worker.mjs');
writeFileSync(wf, readFileSync(join(raiz, 'worker/src/index.js'), 'utf8') + '\nexport { PERM_PADRAO, TODAS_ABAS, TODOS_BOTOES, acessoDe, semPessoais, mesclarDes, DATASETS_LISTA, VALORES };\n');
const W = await import(pathToFileURL(wf).href);
const { criarServidor, COL } = await import(pathToFileURL(join(raiz, 'powerapps/ponte/nucleo.js')).href);
const { regrasDe } = await import(pathToFileURL(join(raiz, 'powerapps/ponte/regras.js')).href);
const { bancoMemoria } = await import(pathToFileURL(join(raiz, 'powerapps/ponte/banco-memoria.js')).href);

let ok = 0, falha = 0;
const t = (c, n) => { if (c) { ok++; console.log('  ✔ ' + n); } else { falha++; console.log('  ✘ ' + n); } };
const T = { registro: 'casa_registros', valor: 'casa_valors', acesso: 'casa_acessos' };
const db = bancoMemoria({ casa_registros: COL.reg.id, casa_valors: COL.val.id, casa_acessos: COL.ace.id });
const pessoa = (email, nome, perfil, ativo = true) => db.createRecordAsync(T.acesso, { casa_email: email, casa_nome: nome, casa_perfil: 911000000 + ['Administrador', 'Gerência', 'Coordenação', 'Supervisão', 'Qualidade', 'Treinamento', 'Planejamento', 'Consultor'].indexOf(perfil), 'casa_perfil@OData.Community.Display.V1.FormattedValue': perfil, casa_ativo: ativo });
await pessoa('adm@unijorge.edu.br', 'Adm', 'Administrador');
await pessoa('coord@unijorge.edu.br', 'Coord', 'Coordenação');
await pessoa('ger@unijorge.edu.br', 'Ger', 'Gerência');
await pessoa('qual@unijorge.edu.br', 'Qual', 'Qualidade');
await pessoa('sup@unijorge.edu.br', 'Sup', 'Supervisão');
await pessoa('off@unijorge.edu.br', 'Off', 'Gerência', false);
const srv = email => criarServidor({ db, tabelas: T, regras: regrasDe(W), usuarioAtual: async () => ({ userPrincipalName: email }) });
const erro = async p => { try { await p; return null; } catch (e) { return e; } };

console.log('Entrada');
const adm = srv('ADM@unijorge.edu.br');
const L = await adm.chamar('POST', '/login', {});
t(L.usuario.perfil === 'Administrador' && L.permissoes.abas.includes('resumo'), 'administrador entra pela conta Microsoft (e-mail sem diferenciar maiúsculas)');
t((await erro(srv('ninguem@unijorge.edu.br').chamar('POST', '/login')))?.status === 403, 'e-mail fora da tabela Acesso não entra');
t(/desativado/.test((await erro(srv('off@unijorge.edu.br').chamar('POST', '/login')))?.message || ''), 'acesso desativado não entra');
t(/não foi liberado/.test((await erro(srv('sup@unijorge.edu.br').chamar('POST', '/login')))?.message || ''), 'Supervisão ainda bloqueada na etapa inicial');

console.log('Gravar e ler');
const grande = { modelos: { Rel: { consolidado: true, metricas: [{ rotulo: 'Aceite', tipo: 'somar' }] } }, dados: Array.from({ length: 60000 }, (_, i) => ({ fonte: 'Rel', mes: '2026-11', op: 'Admissão', mat: String(1000 + i), nome: 'Pessoa Ficticia ' + i, supervisor: 'Sup Alfa', v: [i % 90] })), grupos: { 'Rel|2026-11|Admissão': '2026-12-01T00:00:00Z' }, importacoes: [] };
const quadro = { itens: [{ nome: 'Maria Ficticia', mat: '1001', supervisor: 'Sup Alfa', cpf: '000', email: 'x@y.z' }], saidas: [] };
const r1 = await adm.chamar('POST', '/sincronizar', { listas: { monitorias: { salvar: [{ id: 'm1', nome: 'Maria Ficticia', nota: 90, atualizadoEm: '2026-12-10T10:00:00Z' }], apagar: [] }, acoes: { salvar: [{ id: 'a1', tipo: 'geral', titulo: 'x' }], apagar: [] } }, valores: { desempenho: grande, quadro } });
t(!r1.recusados.length && r1.versao === 1, 'administrador grava listas e bases (versão sobe)');
const partes = [...db.tabelas[T.valor].values()].filter(v => v.casa_nome === 'desempenho');
t(partes.length >= 3 && partes.every(p => p.casa_dados.length <= 1048576), `base grande dividida em ${partes.length} partes de até 1 MB`);
const E = await adm.chamar('GET', '/estado');
t(E.datasets.monitorias.length === 1 && E.datasets.desempenho.dados.length === 60000 && E.datasets.quadro.itens[0].cpf === '000', 'estado devolve listas e bases inteiras para o administrador');
const q = srv('qual@unijorge.edu.br'); const EQ = await q.chamar('GET', '/estado');
t(EQ.datasets.quadro.itens[0].cpf === undefined && EQ.datasets.quadro.itens[0].email === undefined, 'Qualidade recebe o BD sem dados pessoais');
t(EQ.datasets.formacao === null, 'Qualidade não recebe a formação');
await adm.chamar('POST', '/sincronizar', { listas: { monitorias: { salvar: [{ id: 'm1', nome: 'Maria Ficticia', nota: 50, atualizadoEm: '2026-12-01T10:00:00Z' }] } } });
t((await adm.chamar('GET', '/estado')).datasets.monitorias[0].nota === 90, 'versão mais antiga não sobrescreve a mais nova');
const menor = { ...grande, dados: grande.dados.slice(0, 10), grupos: { 'Rel|2026-11|Admissão': '2026-12-02T00:00:00Z' } };
await adm.chamar('POST', '/sincronizar', { valores: { desempenho: menor } });
const parts2 = [...db.tabelas[T.valor].values()].filter(v => v.casa_nome === 'desempenho');
t(parts2.length === 1 && (await adm.chamar('GET', '/estado')).datasets.desempenho.dados.length === 10, 'base que encolheu apaga as partes que sobraram');

console.log('Plano de ação');
const co = srv('coord@unijorge.edu.br'), ge = srv('ger@unijorge.edu.br');
const rc = await co.chamar('POST', '/sincronizar', { listas: { acoes: { salvar: [{ id: 'p1', tipo: 'coord', indicador: 'Aceite', meta: '8', decisao: 'Aprovado', atualizadoEm: '2026-12-10T11:00:00Z' }] } } });
const p1 = (await adm.chamar('GET', '/estado')).datasets.acoes.find(a => a.id === 'p1');
t(!rc.recusados.length && p1.autor === 'coord@unijorge.edu.br' && p1.decisao === '', 'coordenação grava o próprio plano, sem decidir');
const rcd = await co.chamar('POST', '/sincronizar', { listas: { acoes: { apagar: ['p1'] } } });
t(rcd.recusados.some(x => x.id === 'p1'), 'coordenação não exclui plano');
const rcm = await co.chamar('POST', '/sincronizar', { listas: { monitorias: { salvar: [{ id: 'm9', nota: 1 }] } } });
t(rcm.recusados.some(x => x.id === 'm9'), 'coordenação não grava monitoria');
const rg = await ge.chamar('POST', '/sincronizar', { listas: { acoes: { apagar: ['p1'] } } });
t(!rg.recusados.length && !(await adm.chamar('GET', '/estado')).datasets.acoes.some(a => a.id === 'p1'), 'gerência exclui plano (fica marcado como apagado)');
t([...db.tabelas[T.registro].values()].some(r => r.casa_identificador === 'p1' && r.casa_apagado === true), 'nada é apagado de verdade');

console.log('Cópia de segurança');
const exp = { registros: [], valores: [] };
for (const tb of ['registros', 'valores']) { let d = 0; for (;;) { const r = await adm.chamar('GET', `/migracao/exportar?tabela=${tb}&depois=${d}&limite=2`); exp[tb].push(...r.linhas); if (r.proximo === null) break; d = r.proximo; } }
t(exp.registros.length >= 3 && exp.valores.some(v => v.chave === 'quadro'), 'exporta no formato da cópia do site');
// cópia vinda do Cloudflare: base grande em pedaços "chave::n" que chegam em páginas diferentes
const txt = JSON.stringify(grande), n = 3, tam = Math.ceil(txt.length / n);
const bkpVal = [{ chave: 'desempenho', dados: JSON.stringify({ __partes: n }) }, ...Array.from({ length: n }, (_, i) => ({ chave: 'desempenho::' + (i + 1), dados: txt.slice(i * tam, (i + 1) * tam) })), { chave: 'meta', dados: '{"x":1}' }];
const bkpReg = [{ dataset: 'monitorias', id: 'b1', tipo: null, dados: '{"id":"b1","nota":77}', atualizado_em: '2026-11-01', apagado: 0, por: 'EMERSON' }];
await adm.chamar('POST', '/migracao/importar', { tabela: 'valores', linhas: bkpVal.slice(0, 2), limpar: true });
await adm.chamar('POST', '/migracao/importar', { tabela: 'valores', linhas: bkpVal.slice(2), limpar: false });
await adm.chamar('POST', '/migracao/importar', { tabela: 'registros', linhas: bkpReg, limpar: true });
const E2 = await adm.chamar('GET', '/estado');
t(E2.datasets.desempenho.dados.length === 60000 && E2.datasets.meta.x === 1 && E2.datasets.monitorias.length === 1 && E2.datasets.monitorias[0].nota === 77, 'restaura a cópia do site (bases em pedaços em páginas diferentes)');
t((await erro(co.chamar('POST', '/migracao/importar', { tabela: 'registros', linhas: [] })))?.status === 403, 'só o administrador restaura');
const C = await adm.chamar('GET', '/migracao/contagem');
t(C.contagem.registros === 1 && C.contagem.usuarios === 6, 'contagem das tabelas');
t((await erro(adm.chamar('GET', '/admin/saude')))?.status === 501, 'rotas que ainda não existem no app avisam (501)');

rmSync(tmp, { recursive: true, force: true });
console.log(`\n${ok} ok · ${falha} falha(s)`);
process.exit(falha ? 1 : 0);
