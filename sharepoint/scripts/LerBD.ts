/**
 * Painel CASA · Script do Excel "LerBD"
 * Lê o BD da operação (o arquivo original, do jeito que chega) e devolve os consultores e a gestão em JSON.
 * Mesmas regras do painel (assets/ativos.js): abas "BD GERAL…", aba de desligamentos e aba de gestão (BD ADM).
 * Não lê CPF, RG, telefone, e-mail, endereço nem data de nascimento.
 */
interface Consultor { mat: string; nome: string; supervisor: string; supervisorPlanilha: string; gerente: string; grupo: string; ies: string; operacao: string; status: string; escala: string; turno: string; admissao: string; desligamento: string; foraDoQuadro: boolean; }
interface Gestor { nome: string; cargo: string; status: string; superior: string; grupo: string; ies: string; turno: string; }
type Celula = string | number | boolean;
interface Aba { nome: string; linhas: Celula[][]; }

function main(workbook: ExcelScript.Workbook, nomeArquivo: string): string {
  // lê só as abas que interessam (BD GERAL, desligados e a da gestão): abas grandes de pausas e logs deixariam o script lento
  const abas: Aba[] = [], diag: string[] = [];
  for (const ws of workbook.getWorksheets()) {
    const n = norm(ws.getName());
    if (/pausa|log|ferias|escala/.test(n) && !/^(bd|db) geral/.test(n)) { diag.push(`${ws.getName()}: pulada`); continue; }
    const r = ws.getUsedRange(true); if (!r) { diag.push(`${ws.getName()}: vazia`); continue; }
    const linhas = r.getRowCount(), cols = Math.min(r.getColumnCount(), 80);
    // confere o cabeçalho nas 15 primeiras linhas antes de ler a aba inteira
    const topo = r.getAbsoluteResizedRange(Math.min(15, linhas), cols).getValues();
    const temCab = topo.some(l => { const c = l.map(limpaCab); return c.some(ehNome) && (c.includes('matricula') || c.some(ehCargo) || c.includes('data de desligamento') || /adm|gestao|lideranca/.test(n)); });
    if (!temCab) { diag.push(`${ws.getName()}: sem cabeçalho NOME + MATRÍCULA/CARGO nas 15 primeiras linhas`); continue; }
    diag.push(`${ws.getName()}: lida (${linhas} linhas)`);
    abas.push({ nome: ws.getName(), linhas: r.getAbsoluteResizedRange(linhas, cols).getValues() });
  }
  const pessoas = lerPessoas(abas);
  if (!pessoas.size) throw new Error('Não encontrei as colunas MATRÍCULA, NOME e SUPERVISOR em nenhuma aba do BD.');
  const desl = lerDesligamentos(abas);
  const gestao = lerGestao(abas);
  pessoas.forEach((c, k) => { const d = desl.get(k); if (d) { c.status = 'Desligado'; c.desligamento = d || c.desligamento; } });
  const itens = Array.from(pessoas.values()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  ajustarSupervisores(itens, gestao);
  return JSON.stringify({ arquivo: nomeArquivo, periodo: periodoDoArquivo(nomeArquivo || ''), lidoEm: new Date().toISOString(), consultores: itens, gestao, abas: diag });
}

const norm = (t: Celula | null | undefined): string => String(t === null || t === undefined ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const limpaCab = (h: Celula): string => norm(String(h === null || h === undefined ? '' : h).replace(/\u00a0/g, ' ')).replace(/\s+/g, ' ').trim();
const titulo = (s: Celula | null): string => String(s === null || s === undefined ? '' : s).trim().replace(/\s+/g, ' ');
const iesDe = (v: Celula | null): string => { const t = norm(v); if (!t || t === '-') return ''; const uva = t.includes('uva'), uj = /\buja?\b|unijorge|jorge/.test(t); return uva && uj ? '' : uva ? 'UVA' : uj ? 'Unijorge' : ''; };
function dataExcel(v: Celula | null): string {
  if (typeof v === 'number' && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
  if (typeof v === 'string') { const m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10); }
  return '';
}
// nomes de coluna aceitos (o BD ADM às vezes usa "NOME COMPLETO", "FUNÇÃO", "SITUAÇÃO")
const ehNome = (c: string): boolean => c === 'nome' || c === 'nome completo' || c === 'colaborador' || c === 'nome do colaborador';
const ehCargo = (c: string): boolean => c === 'cargo' || c === 'funcao' || c === 'cargo/funcao' || c === 'cargo atual';
const vazio = (v: Celula | null | undefined): boolean => v === null || v === undefined || String(v).trim() === '' || String(v).trim() === '-';
function leitor(cab: string[], l: Celula[]) {
  return (...nomes: string[]): Celula | null => { for (const n of nomes) { const i = cab.indexOf(n); if (i >= 0 && !vazio(l[i])) return l[i]; } return null; };
}
function operacaoDe(grupo: string, nomeAba: string): string {
  const t = norm(grupo) + ' ' + nomeAba;
  return /admiss|captac/.test(t) ? 'Admissão' : /servic|perman|rematric/.test(t) ? 'Serviços' : '';
}

function lerPessoas(abas: Aba[]): Map<string, Consultor> {
  const pessoas = new Map<string, Consultor>();
  const bdConsultores = abas.filter(x => /^(bd|db) geral/.test(norm(x.nome)));
  const usar = bdConsultores.length ? bdConsultores : abas.filter(x => !/pausa|ferias|deslig|log|adm$/.test(norm(x.nome)));
  for (const aba of usar) {
    const iCab = aba.linhas.findIndex(l => l.some(v => limpaCab(v) === 'nome') && l.some(v => limpaCab(v) === 'supervisor') && l.some(v => limpaCab(v) === 'matricula'));
    if (iCab < 0) continue;
    const cab = aba.linhas[iCab].map(limpaCab);
    if (cab.includes('cargo') || /pausa/.test(norm(aba.nome))) continue;
    const ehDeslig = cab.includes('data de desligamento');
    if (!ehDeslig && !cab.includes('status')) continue;
    const nomeAba = norm(aba.nome);
    for (const l of aba.linhas.slice(iCab + 1)) {
      const pega = leitor(cab, l);
      const nome = titulo(pega('nome')); if (!nome || nome.split(' ').length < 2) continue;
      const mat = String(pega('matricula') === null ? '' : pega('matricula')).trim(), chave = mat || norm(nome), grupo = titulo(pega('grupo'));
      const novo: Consultor = {
        mat, nome, supervisor: titulo(pega('supervisor')).toUpperCase(), supervisorPlanilha: '', gerente: titulo(pega('gerente')), grupo, ies: iesDe(pega('operacao')),
        operacao: operacaoDe(grupo, nomeAba), status: ehDeslig || /deslig/.test(norm(pega('status'))) ? 'Desligado' : titulo(pega('status')) || 'Ativo',
        escala: String(pega('escala') === null ? '' : pega('escala')), turno: titulo(pega('turno')), admissao: dataExcel(pega('admissao')),
        desligamento: ehDeslig ? dataExcel(pega('data de desligamento')) : '', foraDoQuadro: false
      };
      const atual = pessoas.get(chave);
      if (atual) {
        (Object.keys(novo) as (keyof Consultor)[]).forEach(k => { const a = atual[k], n = novo[k]; if (!a && n && typeof a === typeof n) (atual as unknown as Record<string, string | boolean>)[k] = n; });
        if (ehDeslig) { atual.status = 'Desligado'; atual.desligamento = novo.desligamento; }
      } else pessoas.set(chave, novo);
    }
  }
  return pessoas;
}
function lerDesligamentos(abas: Aba[]): Map<string, string> {
  const desl = new Map<string, string>();
  for (const aba of abas.filter(x => /deslig/.test(norm(x.nome)))) {
    const iCab = aba.linhas.findIndex(l => l.some(v => limpaCab(v) === 'nome') && l.some(v => limpaCab(v) === 'data de desligamento'));
    if (iCab < 0) continue;
    const cab = aba.linhas[iCab].map(limpaCab);
    for (const l of aba.linhas.slice(iCab + 1)) {
      const pega = leitor(cab, l);
      const nome = titulo(pega('nome')); if (!nome || nome.split(' ').length < 2) continue;
      const mat = String(pega('matricula') === null ? '' : pega('matricula')).trim();
      desl.set(mat || norm(nome), dataExcel(pega('data de desligamento')));
    }
  }
  return desl;
}
function lerGestao(abas: Aba[]): Gestor[] {
  const out: Gestor[] = [];
  for (const aba of abas) {
    const n = norm(aba.nome), abaGestao = /adm|gestao|lideranca/.test(n) && !/^(bd|db) geral/.test(n);
    // aba de gestão: tem NOME e CARGO (ou FUNÇÃO); a aba "ADM" vale mesmo sem a coluna de cargo
    const iCab = aba.linhas.findIndex(l => { const c = l.map(limpaCab); return c.some(ehNome) && (c.some(ehCargo) || abaGestao); });
    if (iCab < 0) continue;
    const cab = aba.linhas[iCab].map(limpaCab);
    if (!cab.some(ehCargo) && !abaGestao) continue;
    const iNome = cab.findIndex(ehNome), iCargo = cab.findIndex(ehCargo);
    for (const l of aba.linhas.slice(iCab + 1)) {
      const pega = leitor(cab, l);
      const nome = titulo(l[iNome]).toUpperCase(); if (!nome || nome.split(' ').length < 2) continue;
      const st = pega('status', 'situacao');
      out.push({ nome, cargo: iCargo >= 0 ? titulo(l[iCargo]).toUpperCase() : '', status: /deslig/.test(norm(st)) ? 'Desligado' : titulo(st) || 'Ativo', superior: titulo(pega('supervisor', 'superior', 'gestor', 'coordenador')).toUpperCase(), grupo: titulo(pega('grupo')), ies: iesDe(pega('operacao')), turno: titulo(pega('turno')) });
    }
  }
  return out;
}
// "KELLY DOS SANTOS - TARDE" vira "KELLY DOS SANTOS" quando o nome-base é um supervisor do BD ADM
function ajustarSupervisores(itens: Consultor[], gestao: Gestor[]): void {
  const ofic = gestao.filter(g => /supervis/i.test(g.cargo) && !/deslig/i.test(g.status)).map(g => g.nome);
  if (!ofic.length) return;
  const porNorm = new Map<string, string>(ofic.map(n => [norm(n), n] as [string, string]));
  itens.forEach(c => {
    if (!c.supervisor) return;
    let n = porNorm.get(norm(c.supervisor));
    if (!n) { n = porNorm.get(norm(c.supervisor.replace(/\s+-\s+.*$/, ''))); if (n) { c.supervisorPlanilha = c.supervisor; c.supervisor = n; } }
    if (!n && c.status !== 'Desligado') c.foraDoQuadro = true;
  });
}
const MESES_PT = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
// mês do BD pelo nome do arquivo (ex.: BD GERAL DEZEMBRO UJ-UVA.xlsx → 2026-12); sem mês no nome, vale o mês atual
function periodoDoArquivo(nome: string): string {
  const t = ' ' + norm(nome).replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, ' ') + ' ';
  let mes = MESES_PT.findIndex(m => t.includes(' ' + m + ' '));
  if (mes < 0) mes = MESES_CURTO.findIndex(m => t.includes(' ' + m + ' '));
  const agora = new Date().toISOString().slice(0, 10), anoNome = (t.match(/ (20\d\d) /) || [])[1];
  if (mes < 0) return agora.slice(0, 7);
  let ano = anoNome || agora.slice(0, 4);
  if (!anoNome && `${ano}-${String(mes + 1).padStart(2, '0')}` > agora.slice(0, 7)) ano = String(+ano - 1);
  return `${ano}-${String(mes + 1).padStart(2, '0')}`;
}
