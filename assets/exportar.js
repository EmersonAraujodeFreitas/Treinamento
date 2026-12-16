/* Exportar as bases para o Power Apps (Dataverse).
   Gera, no próprio navegador, uma planilha .xlsx com as abas Supervisores, Consultores,
   Indicadores e Resultado mensal. Nada passa por servidor e nenhum dado pessoal entra
   (CPF, RG, e-mail, telefone, endereço, nascimento etc. ficam de fora). */
(() => {
  'use strict';
  const A = window.APP;
  const ler = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };

  /* ---------- zip (sem compressão) ---------- */
  const TAB = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TAB[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(arquivos) {
    const enc = new TextEncoder(), partes = [], central = []; let pos = 0;
    const u16 = v => [v & 255, (v >>> 8) & 255], u32 = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
    arquivos.forEach(([nome, txt]) => {
      const n = enc.encode(nome), d = enc.encode(txt), c = crc32(d);
      const loc = new Uint8Array([...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(c), ...u32(d.length), ...u32(d.length), ...u16(n.length), ...u16(0)]);
      partes.push(loc, n, d);
      central.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(c), ...u32(d.length), ...u32(d.length), ...u16(n.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(pos)]), n);
      pos += loc.length + n.length + d.length;
    });
    const tamC = central.reduce((a, x) => a + x.length, 0);
    const fim = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(arquivos.length), ...u16(arquivos.length), ...u32(tamC), ...u32(pos), ...u16(0)]);
    return new Blob([...partes, ...central, fim], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  /* ---------- xlsx ---------- */
  const xml = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const col = i => { let s = ''; i++; while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
  // data 'aaaa-mm-dd' ou 'aaaa-mm' vira número de série do Excel (mostrado como dd/mm/aaaa)
  const serial = v => { const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(String(v || '')); if (!m) return null; return Math.round((Date.UTC(+m[1], +m[2] - 1, +(m[3] || 1)) - Date.UTC(1899, 11, 30)) / 864e5); };
  function folha(cab, linhas, comTabela) {
    // cada coluna: [título, tipo] com tipo 't' texto, 'n' número, 'd' data
    const lin = [`<row r="1">${cab.map(([t], j) => `<c r="${col(j)}1" t="inlineStr" s="1"><is><t>${xml(t)}</t></is></c>`).join('')}</row>`];
    linhas.forEach((l, i) => {
      const r = i + 2;
      lin.push(`<row r="${r}">${l.map((v, j) => {
        if (v === null || v === undefined || v === '') return '';
        const tp = cab[j][1], ref = col(j) + r;
        if (tp === 'n' && typeof v === 'number' && isFinite(v)) return `<c r="${ref}"><v>${v}</v></c>`;
        if (tp === 'd') { const s = serial(v); if (s !== null) return `<c r="${ref}" s="2"><v>${s}</v></c>`; }
        return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
      }).join('')}</row>`);
    });
    const larg = cab.map((c, j) => `<col min="${j + 1}" max="${j + 1}" width="${Math.min(45, Math.max(12, c[0].length + 4))}" customWidth="1"/>`).join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${larg}</cols><sheetData>${lin.join('')}</sheetData>${comTabela ? '<tableParts count="1"><tablePart r:id="rId1"/></tableParts>' : `<autoFilter ref="A1:${col(cab.length - 1)}${Math.max(1, linhas.length + 1)}"/>`}</worksheet>`;
  }
  // cada aba vira uma "Tabela" do Excel: é o que o Microsoft Lists / SharePoint pede para criar uma lista a partir do Excel
  const nomeTabela = n => 'T_' + String(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
  function tabela(a, i) {
    const ref = `A1:${col(a.cab.length - 1)}${Math.max(2, a.linhas.length + 1)}`, nm = nomeTabela(a.nome);
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="${i + 1}" name="${nm}" displayName="${nm}" ref="${ref}" headerRowCount="1"><autoFilter ref="${ref}"/><tableColumns count="${a.cab.length}">${a.cab.map(([t], j) => `<tableColumn id="${j + 1}" name="${xml(t)}"/>`).join('')}</tableColumns><tableStyleInfo name="TableStyleMedium2" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>`;
  }
  function xlsx(abas) {
    const ws = abas.flatMap((a, i) => [
      [`xl/worksheets/sheet${i + 1}.xml`, folha(a.cab, a.linhas, true)],
      [`xl/worksheets/_rels/sheet${i + 1}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/table" Target="../tables/table${i + 1}.xml"/></Relationships>`],
      [`xl/tables/table${i + 1}.xml`, tabela(a, i)]
    ]);
    return zip([
      ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${abas.map((a, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/tables/table${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/>`).join('')}</Types>`],
      ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${abas.map((a, i) => `<sheet name="${xml(a.nome)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${abas.map((a, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${abas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="164" applyNumberFormat="1"/></cellXfs></styleSheet>`],
      ...ws
    ]);
  }

  /* ---------- bases ---------- */
  const tit = s => window.COMUM ? COMUM.tit(s || '') : String(s || '');
  const norm = s => window.COMUM ? COMUM.norm(s || '') : String(s || '').toLowerCase();
  const situacao = s => { const x = norm(s); return /deslig/.test(x) ? 'Desligado' : /afast|licen/.test(x) ? 'Afastado' : /feri/.test(x) ? 'Férias' : s ? tit(s) : 'Ativo'; };
  const opTxt = s => { const x = norm(s); return /servi|perman|reten/.test(x) ? 'Serviços' : /admiss|capta/.test(x) ? 'Admissão' : tit(s); };
  const iesTxt = s => { const x = norm(s); return /^uj|unijorge/.test(x) ? 'Unijorge' : /uva/.test(x) ? 'UVA' : String(s || ''); };

  function bases() {
    const q = ler('inovacao_treinamento_quadro_v1') || {}, gestao = ler('inovacao_treinamento_gestao_v1') || [];
    const itens = (q.itens || []).concat((q.saidas || []).map(c => ({ ...c, status: c.status || 'Desligado' })));
    const vistos = new Set(), cons = [];
    itens.forEach(c => { if (!c || !c.nome) return; const k = c.mat || norm(c.nome); if (vistos.has(k)) return; vistos.add(k); cons.push(c); });
    const consultores = cons.map(c => [tit(c.nome), String(c.mat || c.matricula || ''), opTxt(c.operacao || c.grupo), iesTxt(c.ies || c.instituicao), tit(c.supervisor), situacao(c.status), c.admissao || '', c.desligamento || '', tit(c.cargo || '')]);
    // supervisores: quadro de gestão (BD ADM) + quem aparece como supervisor no BD
    const ges = (Array.isArray(gestao) ? gestao : gestao.itens || []).filter(g => g && /supervis/i.test(g.cargo || ''));
    const sup = new Map();
    ges.forEach(g => sup.set(norm(g.nome), { nome: tit(g.nome), ies: iesTxt(g.ies), coord: tit(g.superior || g.gerente || ''), sit: situacao(g.status) }));
    const opsSup = {}; cons.forEach(c => { if (!c.supervisor) return; const k = norm(c.supervisor); (opsSup[k] = opsSup[k] || {})[opTxt(c.operacao || c.grupo)] = ((opsSup[k] || {})[opTxt(c.operacao || c.grupo)] || 0) + 1; if (!sup.has(k)) sup.set(k, { nome: tit(c.supervisor), ies: iesTxt(c.ies), coord: '', sit: 'Ativo' }); });
    const supervisores = [...sup.entries()].map(([k, s]) => { const o = opsSup[k] || {}; const op = Object.keys(o).sort((a, b) => o[b] - o[a])[0] || ''; return [s.nome, op, s.ies, s.coord, s.sit]; }).sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'));
    const des = window.DES_EXPORTAR ? DES_EXPORTAR() : { indicadores: [], resultados: [] };
    const nomeMat = new Map(cons.map(c => [norm(c.nome), String(c.mat || '')]));
    // resumos prontos: o Power Apps não soma milhares de linhas de uma lista do SharePoint,
    // então a operação e cada supervisor já vão com o total/média do mês por indicador e o % da equipe em Q1
    const meta = new Map(des.indicadores.map(i => [i.fonte + '|' + i.nome, i]));
    const grupos = new Map();
    des.resultados.forEach(r => { if (typeof r.valor !== 'number' || !isFinite(r.valor)) return; const k = [r.operacao, r.mes, r.fonte, r.indicador].join('|'); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(r); });
    const mesTxt = m => { const x = /^(\d{4})-(\d{2})/.exec(m || ''); return x ? `${x[2]}/${x[1]}` : ''; };
    const resumo = [], porSup = [];
    for (const [k, rs] of grupos) {
      const [op, mes, fonte, ind] = k.split('|'), m = meta.get(fonte + '|' + ind) || {}, soma = m.soma === 'Soma';
      const agreg = vs => { const t = vs.reduce((a, r) => a + r.valor, 0); return soma ? t : t / vs.length; };
      const sent = m.sentido === 'Não' ? -1 : 1, ord = [...rs].sort((a, b) => (b.valor - a.valor) * sent), corte = Math.ceil(ord.length / 4), q1 = new Set(m.sentido === 'Neutro' ? [] : ord.slice(0, corte));
      resumo.push([op, mes, mesTxt(mes), ind, m.grupo || '', m.tipo || '', m.soma || '', m.sentido || '', m.ordem || null, +agreg(rs).toFixed(4), rs.length, fonte]);
      const sups = new Map(); rs.forEach(r => { const s = tit(r.supervisor) || '(sem supervisor)'; if (!sups.has(s)) sups.set(s, []); sups.get(s).push(r); });
      for (const [s, vs] of sups) porSup.push([op, mes, mesTxt(mes), s, ind, +agreg(vs).toFixed(4), vs.length, m.sentido === 'Neutro' ? null : +(vs.filter(r => q1.has(r)).length / vs.length * 100).toFixed(1), m.ordem || null, fonte]);
    }
    const ordena = (a, b, i) => String(a[i]).localeCompare(String(b[i]), 'pt-BR');
    resumo.sort((a, b) => ordena(b, a, 1) || ordena(a, b, 0) || (a[8] || 0) - (b[8] || 0));
    porSup.sort((a, b) => ordena(b, a, 1) || ordena(a, b, 0) || ordena(a, b, 3) || (a[8] || 0) - (b[8] || 0));
    return {
      q,
      abas: [
        { nome: 'Supervisores', cab: [['Nome', 't'], ['Operação', 't'], ['IES', 't'], ['Coordenador', 't'], ['Situação', 't']], linhas: supervisores },
        { nome: 'Consultores', cab: [['Nome', 't'], ['Matrícula', 't'], ['Operação', 't'], ['IES', 't'], ['Supervisor', 't'], ['Situação', 't'], ['Data de admissão', 'd'], ['Data de desligamento', 'd'], ['Cargo', 't']], linhas: consultores },
        { nome: 'Indicadores', cab: [['Nome', 't'], ['Grupo', 't'], ['Coluna no relatório', 't'], ['Operação', 't'], ['Tipo', 't'], ['Agregação', 't'], ['Maior é melhor', 't'], ['Ordem', 'n'], ['Fonte', 't']], linhas: des.indicadores.map(i => [i.nome, i.grupo, i.coluna, i.operacao, i.tipo, i.soma, i.sentido, i.ordem, i.fonte]) },
        { nome: 'Resultado mensal', cab: [['Matrícula', 't'], ['Consultor', 't'], ['Supervisor', 't'], ['Operação', 't'], ['Mês', 'd'], ['Indicador', 't'], ['Valor', 'n'], ['Valor em texto', 't'], ['Fonte', 't']], linhas: des.resultados.map(r => [r.mat || nomeMat.get(norm(r.nome)) || '', tit(r.nome), tit(r.supervisor), r.operacao, r.mes, r.indicador, r.valor, r.texto, r.fonte]) },
        { nome: 'Resumo mensal', cab: [['Operação', 't'], ['Mês', 'd'], ['Mês texto', 't'], ['Indicador', 't'], ['Grupo', 't'], ['Tipo', 't'], ['Agregação', 't'], ['Maior é melhor', 't'], ['Ordem', 'n'], ['Valor', 'n'], ['Consultores', 'n'], ['Fonte', 't']], linhas: resumo },
        { nome: 'Resumo por supervisor', cab: [['Operação', 't'], ['Mês', 'd'], ['Mês texto', 't'], ['Supervisor', 't'], ['Indicador', 't'], ['Valor', 'n'], ['Consultores', 'n'], ['Percentual em Q1', 'n'], ['Ordem', 'n'], ['Fonte', 't']], linhas: porSup }
      ]
    };
  }

  function exportar() {
    const msg = document.getElementById('cfgPaMsg');
    try {
      const { q, abas } = bases();
      if (!abas[1].linhas.length && !abas[3].linhas.length) { if (msg) msg.textContent = 'Não há BD nem relatório gerencial carregados neste navegador. Entre no painel e espere sincronizar.'; return; }
      const hoje = new Date().toISOString().slice(0, 10);
      const blob = xlsx(abas);
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `painel-casa-power-apps-${hoje}.xlsx`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      if (msg) msg.textContent = `Planilha gerada: ${abas.map(x => `${x.nome} (${x.linhas.length.toLocaleString('pt-BR')})`).join(' · ')}${q.arquivo ? ` · BD: ${q.arquivo}` : ''}. Sem CPF, RG, e-mail, telefone, endereço nem nascimento.`;
    } catch (e) { if (msg) msg.textContent = 'Não consegui gerar a planilha: ' + e.message; }
  }
  window.EXPORTAR_PA = { bases, xlsx, exportar };
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#cfgPaBaixar')) exportar(); });
  void A;
})();
