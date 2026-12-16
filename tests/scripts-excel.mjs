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
function planilha(abas, fmts = {}) {
  const tabelas = new Map(), folhas = new Map(Object.entries(abas));
  const faixa = nome => { const v = folhas.get(nome); const nc = Math.max(0, ...v.map(l => l.length)); return { getValues: () => v, getRowCount: () => v.length, getColumnCount: () => nc, getAbsoluteResizedRange: (nl, c) => ({ getValues: () => v.slice(0, nl).map(l => { const x = l.slice(0, c); while (x.length < c) x.push(''); return x; }), getNumberFormats: () => v.slice(0, nl).map((l, r) => Array.from({ length: c }, (_, j) => (fmts[nome] || {})[j] || 'General')) }) }; };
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
console.log('LerRelatorio + GravarDados (desempenho)');
const LerRel = await carregar('LerRelatorio.ts');
const rel = { 'Performance Agentes - ADM NOV': [
  ['RELATÓRIO GERENCIAL'],
  ['', '', '', '', '', '', 'VIEW GERAL', 'CHAMADAS ATENDIDAS', '', '', 'TEMPO MÉDIO DE ATENDIMENTO - TMA', 'ACEITE', '', 'FORPONTO', 'CARGA HORÁRIA', '', ''],
  ['MATRÍCULA', 'ID', 'CONSULTOR', 'SUPERVISOR', 'IES', 'STATUS', 'QUARTIL GERAL', 'TOTAL', 'OUTBOUND', 'EFETIVIDADE', 'OUTBOUND', 'TOTAL', 'QUARTIL', 'ABS', 'MÉDIA', 'TOTAL', 'ESPERADO'],
  ['1001', '11', 'Maria Ficticia Souza', 'ANA SUP TESTE', 'UVA', 'Ativo', 'Q1', 300, 200, 0.5, 0.004, 30, 'Q1', 0.02, 0.3, 6, 8],
  ['1003', '13', 'Pedro Ficticio Alves', '', 'UVA', 'Ativo', 'Q3', 100, 100, 0.3, 0.006, 10, 'Q3', 0.1, 0.3, 5, 8],
  ['9999', '99', 'Fulano Fora Bd', 'OUTRO SUP', 'UJ', 'Ativo', 'Q2', 50, 50, '40%', '00:09:00', 5, 'Q2', '5%', 0.3, 4, 8],
  ['TOTAL', '', '', '', '', '', '', 450, 350, 0.4, 0.005, 45, '', 0.05, 0.3, 15, 24]
] };
const fm = { 'Performance Agentes - ADM NOV': { 9: '0%', 10: '[h]:mm:ss', 13: '0%' } };
const R = JSON.parse(LerRel(planilha(rel, fm), 'Relatorio Admissao Novembro 2026.xlsx', '/Bases/Relatorio gerencial/Admissao'));
const rot = R.indicadores.map(i => i.r);
t(R.op === 'Admissão' && R.mes === '2026-11' && R.linhas.length === 3, 'acha a aba, a operação pela pasta e o mês pelo nome; ignora a linha TOTAL');
t(rot.includes('Chamadas · Total') && rot.includes('Aceite · Quartil') && rot.includes('Quartil geral') && R.indicadores.find(i => i.r === 'Chamadas · Efetividade').t === 'pct', `indicadores reconhecidos pelo modelo (${rot.length}: ${rot.slice(0, 5).join(', ')}…)`);
const ma = R.linhas.find(l => l.mat === '1001'), fu = R.linhas.find(l => l.mat === '9999');
t(ma.v['TMA · Outbound'] === 346 && fu.v['TMA · Outbound'] === 540 && fu.v['Chamadas · Efetividade'] === 0.4 && fu.v['Ponto · ABS'] === 0.05, 'tempos em segundos e percentuais convertidos (número, texto e "%")');
const msgD = Gravar(dados, 'desempenho', JSON.stringify(R));
const rs = dados.tabelas.get('ResumoSupervisor')._linhas(), ro = dados.tabelas.get('ResumoOperacao')._linhas();
const tot = JSON.parse(ro[0][6]);
t(ro.length === 1 && tot['Chamadas · Total'] === 450 && tot['Aceite · Quartil'].join() === '1,1,1,0' && Math.abs(tot['Chamadas · Efetividade'] - (0.5 * 200 + 0.3 * 100 + 0.4 * 50) / 350) < 1e-4, 'total da operação: soma, média ponderada e quartis');
t(rs.some(l => l[4] === 'BETA FORA QUADRO') && rs.some(l => l[4] === 'ANA SUP TESTE') && /1 fora do BD/.test(msgD), 'supervisor vem do BD quando o relatório não traz; conta quem está fora do BD');
Gravar(dados, 'desempenho', JSON.stringify(R));
t(dados.tabelas.get('ResumoOperacao')._linhas().length === 1 && dados.tabelas.get('ResumoSupervisor')._linhas().length === rs.length, 'reenviar o mesmo mês substitui, sem duplicar');
console.log(`\n${ok} ok · ${falha} falha(s)`); process.exit(falha ? 1 : 0);
