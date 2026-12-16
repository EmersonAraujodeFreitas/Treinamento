/**
 * Painel CASA · Script do Excel "GravarDados"
 * Roda na planilha Dados.xlsx (a base que o app lê) e grava o que os scripts de leitura devolveram.
 * Cria sozinho as abas e Tabelas que faltarem. tipo = "bd" (por enquanto).
 */
type Celula = string | number | boolean;
interface Consultor { mat: string; nome: string; supervisor: string; supervisorPlanilha: string; gerente: string; grupo: string; ies: string; operacao: string; status: string; escala: string; turno: string; admissao: string; desligamento: string; foraDoQuadro: boolean; }
interface Gestor { nome: string; cargo: string; status: string; superior: string; grupo: string; ies: string; turno: string; }
interface PacoteBD { arquivo: string; periodo: string; lidoEm: string; consultores: Consultor[]; gestao: Gestor[]; abas: string[]; }

const TABELAS: { [nome: string]: string[] } = {
  Consultores: ['Matricula', 'Nome', 'Supervisor', 'SupervisorNaPlanilha', 'Gerente', 'Grupo', 'IES', 'Operacao', 'Situacao', 'Escala', 'Turno', 'Admissao', 'Desligamento', 'ForaDoQuadro', 'MesDoBD'],
  Gestao: ['Nome', 'Cargo', 'Situacao', 'Superior', 'Grupo', 'IES', 'Turno', 'MesDoBD'],
  BDs: ['Arquivo', 'MesDoBD', 'LidoEm', 'Consultores', 'Ativos', 'Atual']
};

function main(workbook: ExcelScript.Workbook, tipo: string, dados: string): string {
  if (tipo !== 'bd') throw new Error(`Tipo desconhecido: ${tipo}`);
  const p = JSON.parse(dados) as PacoteBD;
  const bds = tabela(workbook, 'BDs');
  const linhasBD = valores(bds);
  // o app mostra o BD mais recente (pelo mês do nome do arquivo); um BD antigo só entra no histórico
  const maisNovo = linhasBD.reduce((m, l) => String(l[1]) > m ? String(l[1]) : m, '');
  const ehAtual = !maisNovo || p.periodo >= maisNovo;
  const ativos = p.consultores.filter(c => c.status !== 'Desligado').length;
  const outras = linhasBD.filter(l => String(l[0]).toLowerCase() !== p.arquivo.toLowerCase()).map(l => ehAtual ? [l[0], l[1], l[2], l[3], l[4], 'Não'] : l);
  substituir(bds, outras.concat([[p.arquivo, p.periodo, p.lidoEm, p.consultores.length, ativos, ehAtual ? 'Sim' : 'Não']]));
  if (ehAtual) {
    substituir(tabela(workbook, 'Consultores'), p.consultores.map(c => [c.mat, c.nome, c.supervisor, c.supervisorPlanilha, c.gerente, c.grupo, c.ies, c.operacao, c.status, c.escala, c.turno, c.admissao, c.desligamento, c.foraDoQuadro ? 'Sim' : 'Não', p.periodo]));
    substituir(tabela(workbook, 'Gestao'), p.gestao.map(g => [g.nome, g.cargo, g.status, g.superior, g.grupo, g.ies, g.turno, p.periodo]));
  }
  return `${p.arquivo}: ${p.consultores.length} consultores (${ativos} ativos), ${p.gestao.length} na gestão, mês ${p.periodo}${ehAtual ? ' · agora é o BD atual' : ' · BD antigo: só entrou no histórico'} · por operação: ${resumoOp(p.consultores)} · abas: ${(p.abas || []).join(' | ')}`;
}

function resumoOp(cs: Consultor[]): string {
  const m = new Map<string, number>();
  cs.filter(c => c.status !== 'Desligado').forEach(c => { const k = c.operacao || 'sem operação'; m.set(k, (m.get(k) || 0) + 1); });
  return Array.from(m.entries()).map(e => `${e[0]} ${e[1]}`).join(', ');
}
// acha a Tabela (ou cria a aba e a Tabela com os cabeçalhos)
function tabela(wb: ExcelScript.Workbook, nome: string): ExcelScript.Table {
  const t = wb.getTable(nome);
  if (t) return t;
  const ws = wb.getWorksheet(nome) || wb.addWorksheet(nome);
  const cab = TABELAS[nome];
  const r = ws.getRangeByIndexes(0, 0, 1, cab.length);
  r.setValues([cab]);
  const nova = wb.addTable(r, true);
  nova.setName(nome);
  return nova;
}
function valores(t: ExcelScript.Table): Celula[][] {
  if (!t.getRowCount()) return [];
  return t.getRangeBetweenHeaderAndTotal().getValues().filter(l => l.some(v => v !== ''));
}
function substituir(t: ExcelScript.Table, linhas: Celula[][]): void {
  const n = t.getRowCount();
  if (n) t.deleteRowsAt(0, n);
  const tam = t.getHeaderRowRange().getColumnCount();
  const certas = linhas.map(l => { const x = l.slice(0, tam); while (x.length < tam) x.push(''); return x.map(v => v === null || v === undefined ? '' : v); });
  for (let i = 0; i < certas.length; i += 500) t.addRows(-1, certas.slice(i, i + 500));
}
