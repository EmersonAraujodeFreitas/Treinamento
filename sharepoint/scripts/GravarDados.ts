/**
 * Painel CASA · Script do Excel "GravarDados"
 * Roda na planilha Dados.xlsx (a base que o app lê) e grava o que os scripts de leitura devolveram.
 * Cria sozinho as abas e Tabelas que faltarem. tipo = "bd" (LerBD) ou "desempenho" (LerRelatorio).
 */
type Celula = string | number | boolean;
interface Consultor { mat: string; nome: string; supervisor: string; supervisorPlanilha: string; gerente: string; grupo: string; ies: string; operacao: string; status: string; escala: string; turno: string; admissao: string; desligamento: string; foraDoQuadro: boolean; }
interface Gestor { nome: string; cargo: string; status: string; superior: string; grupo: string; ies: string; turno: string; }
interface Ind { r: string; g: string; s: string; t: string; d: number; o: number; }
interface LinhaDes { mat: string; id: string; nome: string; supervisor: string; ies: string; status: string; v: { [r: string]: number | string }; }
interface PacoteDes { arquivo: string; op: string; mes: string; aba: string; lidoEm: string; indicadores: Ind[]; linhas: LinhaDes[]; }
interface PacoteBD { arquivo: string; periodo: string; lidoEm: string; consultores: Consultor[]; gestao: Gestor[]; abas: string[]; }

const TABELAS: { [nome: string]: string[] } = {
  Consultores: ['Matricula', 'Nome', 'Supervisor', 'SupervisorNaPlanilha', 'Gerente', 'Grupo', 'IES', 'Operacao', 'Situacao', 'Escala', 'Turno', 'Admissao', 'Desligamento', 'ForaDoQuadro', 'MesDoBD'],
  Gestao: ['Nome', 'Cargo', 'Situacao', 'Superior', 'Grupo', 'IES', 'Turno', 'MesDoBD'],
  BDs: ['Arquivo', 'MesDoBD', 'LidoEm', 'Consultores', 'Ativos', 'Atual'],
  // relatório gerencial: uma linha por operação e mês (indicadores e total da operação) e uma por supervisor
  Indicadores: ['Chave', 'Operacao', 'Mes', 'MesTexto', 'Arquivo', 'LidoEm', 'Dados'],
  ResumoOperacao: ['Chave', 'Operacao', 'Mes', 'MesTexto', 'Consultores', 'ForaDoBD', 'Dados'],
  ResumoSupervisor: ['Chave', 'Operacao', 'Mes', 'MesTexto', 'Supervisor', 'Parte', 'Consultores', 'Dados', 'Equipe']
};

function main(workbook: ExcelScript.Workbook, tipo: string, dados: string): string {
  if (tipo === 'desempenho') return gravarDesempenho(workbook, JSON.parse(dados) as PacoteDes);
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

/* ---------- relatório gerencial ---------- */
const norm = (t: Celula | null | undefined): string => String(t === null || t === undefined ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const achar = (ms: Ind[], g: string, s: string): Ind | undefined => ms.find(m => m.g === g && norm(m.s).indexOf(s) === 0 && m.t !== 'quartil');
// peso da média: TMA e pós-chamada pelas chamadas do mesmo tipo; ABS pela carga esperada; efetividade pelas chamadas outbound
function pesoDe(m: Ind, ms: Ind[]): Ind | undefined {
  if (m.g === 'TMA' || m.g === 'Pós-chamada') return achar(ms, 'Chamadas', norm(m.s));
  if (m.g === 'Ponto') return achar(ms, 'Carga horária', 'esperado');
  if (m.g === 'Chamadas' && /efetividade/.test(norm(m.s))) return achar(ms, 'Chamadas', 'outbound');
  return undefined;
}
const valorNum = (l: LinhaDes, m: Ind): number | null => { const v = l.v[m.r]; return typeof v === 'number' && isFinite(v) ? v : null; };
// total da operação/equipe: soma nas contagens, média ponderada nos tempos e percentuais; quartis viram [Q1, Q2, Q3, Q4]
function agregar(m: Ind, ls: LinhaDes[], ms: Ind[]): number | number[] | null {
  if (m.t === 'texto') return null;
  if (m.t === 'quartil') { const q = [0, 0, 0, 0]; ls.forEach(l => { const x = String(l.v[m.r] || '').match(/[1-4]/); if (x) q[+x[0] - 1]++; }); return q; }
  if (m.g === 'Retenção' && /^taxa/.test(norm(m.s))) { const r = achar(ms, 'Retenção', 'revertidos'), c = achar(ms, 'Retenção', 'cancelados');
    if (r && c) { const sm = (x: Ind) => ls.reduce((a, l) => a + (valorNum(l, x) || 0), 0); const R = sm(r), C = sm(c); return R + C ? +(((/revert/.test(norm(m.s)) ? R : C) / (R + C))).toFixed(5) : null; } }
  const xs = ls.filter(l => valorNum(l, m) !== null);
  if (!xs.length) return null;
  if (['somar', 'tempo', 'contar'].indexOf(m.t) >= 0) return +xs.reduce((a, l) => a + (valorNum(l, m) || 0), 0).toFixed(4);
  const p = pesoDe(m, ms);
  if (p) { let sw = 0, s = 0; xs.forEach(l => { const w = valorNum(l, p) || 0; if (w > 0) { sw += w; s += (valorNum(l, m) || 0) * w; } }); if (sw) return +(s / sw).toFixed(5); }
  return +(xs.reduce((a, l) => a + (valorNum(l, m) || 0), 0) / xs.length).toFixed(5);
}
function resumo(ls: LinhaDes[], ms: Ind[]): string { const o: { [r: string]: number | number[] } = {}; ms.forEach(m => { const v = agregar(m, ls, ms); if (v !== null) o[m.r] = v; }); return JSON.stringify(o); }
function gravarDesempenho(wb: ExcelScript.Workbook, p: PacoteDes): string {
  if (!p.op || !p.mes) throw new Error('Relatório sem operação ou mês.');
  const chave = `${p.op}|${p.mes}`, mesTxt = `${p.mes.slice(5, 7)}/${p.mes.slice(0, 4)}`;
  // cruza com o BD atual: matrícula ou nome; o supervisor do BD vale quando o relatório não traz
  const bd = valores(tabela(wb, 'Consultores'));
  const porMat = new Map<string, Celula[]>(), porNome = new Map<string, Celula[]>();
  bd.forEach(l => { if (l[0]) porMat.set(String(l[0]).trim(), l); porNome.set(norm(l[1]), l); });
  let fora = 0;
  p.linhas.forEach(l => { const c = (l.mat && porMat.get(l.mat)) || porNome.get(norm(l.nome)); if (c) { if (!l.mat) l.mat = String(c[0]); if (!l.supervisor) l.supervisor = String(c[2]); } else fora++; if (!l.supervisor) l.supervisor = '(sem supervisor)'; });
  const ms = p.indicadores;
  const ind = tabela(wb, 'Indicadores'), rop = tabela(wb, 'ResumoOperacao'), rsup = tabela(wb, 'ResumoSupervisor');
  substituir(ind, valores(ind).filter(l => l[0] !== chave).concat([[chave, p.op, p.mes, mesTxt, p.arquivo, p.lidoEm, JSON.stringify(ms)]]));
  substituir(rop, valores(rop).filter(l => l[0] !== chave).concat([[chave, p.op, p.mes, mesTxt, p.linhas.length, fora, resumo(p.linhas, ms)]]));
  const sups = new Map<string, LinhaDes[]>(); p.linhas.forEach(l => { if (!sups.has(l.supervisor)) sups.set(l.supervisor, []); (sups.get(l.supervisor) as LinhaDes[]).push(l); });
  const novas: Celula[][] = [];
  sups.forEach((ls, sup) => {
    const res = resumo(ls, ms);
    // equipe: cada consultor com os valores na ordem dos indicadores; divide em partes se passar do limite da célula
    const equipe = ls.map(l => ({ m: l.mat, n: l.nome, v: ms.map(m => l.v[m.r] === undefined ? null : l.v[m.r]) }));
    const partes: string[] = []; let atual: object[] = [];
    equipe.forEach(e => { const prox = atual.concat([e]); if (JSON.stringify(prox).length > 30000 && atual.length) { partes.push(JSON.stringify(atual)); atual = [e]; } else atual = prox; });
    partes.push(JSON.stringify(atual));
    partes.forEach((eq, i) => novas.push([`${chave}|${sup}`, p.op, p.mes, mesTxt, sup, i + 1, ls.length, i ? '' : res, eq]));
  });
  substituir(rsup, valores(rsup).filter(l => String(l[0]).indexOf(chave + '|') !== 0).concat(novas));
  return `${p.arquivo}: ${p.op} ${mesTxt} · ${p.linhas.length} consultores (${fora} fora do BD atual) · ${ms.length} indicadores · ${sups.size} supervisores · aba ${p.aba}`;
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
