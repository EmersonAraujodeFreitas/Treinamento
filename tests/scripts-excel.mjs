// Testa os Scripts do Excel (sharepoint/scripts/*.ts) com uma imitação da API do Excel e um BD fictício.
// Uso: node tests/scripts-excel.mjs   (precisa do esbuild instalado em powerapps/node_modules)
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const esbuild = createRequire(import.meta.url)(join(raiz, 'powerapps/node_modules/esbuild'));
const carregar = async arq => { const js = esbuild.transformSync(readFileSync(join(raiz, 'sharepoint/scripts', arq), 'utf8'), { loader: 'ts' }).code + '\nexport { main };'; return (await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))).main; };
let ok = 0, falha = 0; const t = (c, n) => { if (c) { ok++; console.log('  ✔ ' + n); } else { falha++; console.log('  ✘ ' + n); } };

// imitação mínima da API do Excel
function planilha(abas) {
  const tabelas = new Map(), folhas = new Map(Object.entries(abas));
  const faixa = nome => { const v = folhas.get(nome); const nc = Math.max(0, ...v.map(l => l.length)); return { getValues: () => v, getRowCount: () => v.length, getColumnCount: () => nc, getAbsoluteResizedRange: (nl, c) => ({ getValues: () => v.slice(0, nl).map(l => { const x = l.slice(0, c); while (x.length < c) x.push(''); return x; }) }) }; };
  const folha = nome => ({ getName: () => nome, getUsedRange: () => folhas.get(nome).length ? faixa(nome) : undefined, getRangeByIndexes: (r, c, nl, nc) => ({ setValues: v => { folhas.set(nome, v); }, _cab: () => folhas.get(nome)[0] }) });
  return {
    tabelas,
    getWorksheets: () => [...folhas.keys()].map(folha),
    getWorksheet: n => folhas.has(n) ? folha(n) : undefined,
    addWorksheet: n => { folhas.set(n, []); return folha(n); },
    getTable: n => tabelas.get(n),
    addTable: (r) => { const cab = r._cab(); let linhas = []; const tb = { setName: n => tabelas.set(n, tb), getRowCount: () => linhas.length, getRangeBetweenHeaderAndTotal: () => ({ getValues: () => linhas }), deleteRowsAt: (i, n) => { linhas.splice(i, n); }, getHeaderRowRange: () => ({ getColumnCount: () => cab.length }), addRows: (i, v) => { linhas.push(...v); }, _linhas: () => linhas, _cab: cab }; return tb; }
  };
}
const ser = d => (Date.UTC(...d.split('-').map((x, i) => i === 1 ? x - 1 : +x)) - Date.UTC(1899, 11, 30)) / 864e5;
const bd = {
  'DB GERAL': [['BD CASA - DEZEMBRO - 2026'], [], ['MATRÍCULA', 'NOME', 'SUPERVISOR', 'GERENTE', 'GRUPO', 'OPERAÇÃO', 'STATUS', 'ESCALA', 'TURNO', 'ADMISSÃO', 'CPF', 'TELEFONE', 'DATA DE NASCIMENTO'],
    ['1001', 'Maria Ficticia Souza', 'ANA SUP TESTE - TARDE', 'Gerente X', 'Admissão', 'UVA', 'Ativo', '6x1', 'Tarde', ser('2025-03-10'), '000.000.000-00', '71999999999', ser('2000-01-01')],
    ['1002', 'Joao Ficticio Lima', 'ANA SUP TESTE', 'Gerente X', 'Serviços', 'UJ', 'Afastado', '', '', '05/06/2024', '', '', ''],
    ['1003', 'Pedro Ficticio Alves', 'BETA FORA QUADRO', 'Gerente X', 'Admissão', 'UVA', 'Ativo', '', '', '', '', '', ''],
    ['', 'Sozinho', 'X', '', '', '', 'Ativo']],
  'DESLIGADOS': [['MATRÍCULA', 'NOME', 'DATA DE DESLIGAMENTO'], ['1002', 'Joao Ficticio Lima', ser('2026-12-05')]],
  'PAUSAS': Array.from({ length: 50 }, () => ['x', 'y']),
  'ADM': [['Quadro de gestão'], ['NOME COMPLETO', 'FUNÇÃO', 'SITUAÇÃO', 'SUPERVISOR'], ['ANA SUP TESTE', 'SUPERVISOR', 'Ativo', 'COORD Y'], ['COORD Y', 'COORDENADOR', 'Ativo', '']]
};
const LerBD = await carregar('LerBD.ts'), Gravar = await carregar('GravarDados.ts');
console.log('LerBD');
const r = JSON.parse(LerBD(planilha(bd), 'BD GERAL DEZEMBRO 2026 UJ-UVA.xlsx'));
t(r.periodo === '2026-12' && r.consultores.length === 3, 'lê 3 consultores e o mês do nome do arquivo');
const m = r.consultores.find(c => c.mat === '1001'), j = r.consultores.find(c => c.mat === '1002'), p = r.consultores.find(c => c.mat === '1003');
t(m.supervisor === 'ANA SUP TESTE' && m.supervisorPlanilha === 'ANA SUP TESTE - TARDE' && m.admissao === '2025-03-10' && m.ies === 'UVA' && m.operacao === 'Admissão', 'supervisor com turno vira o oficial; data, IES e operação certas');
t(j.status === 'Desligado' && j.desligamento === '2026-12-05' && j.ies === 'Unijorge' && j.admissao === '2024-06-05', 'aba de desligados marca o desligamento');
t(p.foraDoQuadro === true, 'supervisor que não está no BD ADM fica marcado');
const txt = JSON.stringify(r);
t(!/000\.000|71999|2000-01-01|cpf|telefone|nascimento/i.test(txt), 'nenhum CPF, telefone ou nascimento sai do script');
console.log('GravarDados');
const dados = planilha({});
const msg = Gravar(dados, 'bd', JSON.stringify(r));
t(dados.tabelas.get('Consultores')._linhas().length === 3 && dados.tabelas.get('Gestao')._linhas().length === 2 && /agora é o BD atual/.test(msg), 'cria as Tabelas e grava o BD atual');
const antigo = { ...r, arquivo: 'BD GERAL NOVEMBRO 2026.xlsx', periodo: '2026-11', consultores: r.consultores.slice(0, 1) };
const msg2 = Gravar(dados, 'bd', JSON.stringify(antigo));
t(/histórico/.test(msg2) && dados.tabelas.get('Consultores')._linhas().length === 3 && dados.tabelas.get('BDs')._linhas().length === 2, 'BD de mês anterior não substitui o atual');
Gravar(dados, 'bd', JSON.stringify(r));
t(dados.tabelas.get('BDs')._linhas().length === 2 && dados.tabelas.get('BDs')._linhas().filter(l => l[5] === 'Sim').length === 1, 'reenviar o mesmo arquivo não duplica');
console.log(`\n${ok} ok · ${falha} falha(s)`); process.exit(falha ? 1 : 0);
