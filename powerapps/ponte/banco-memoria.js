/* Banco em memória com as mesmas operações do SDK do Power Apps (para testes, sem Dataverse).
   Entende os filtros OData usados pela ponte: "col eq 'x'", "col ne true", and, or e parênteses. */
export function bancoMemoria(chavesPrimarias) {
  const tabelas = {}; let seq = 0;
  const tab = t => (tabelas[t] = tabelas[t] || new Map());
  const novoId = () => '00000000-0000-0000-0000-' + String(++seq).padStart(12, '0');
  function filtro(expr) {
    if (!expr) return () => true;
    const toks = []; const re = /\s*(\(|\)|and\b|or\b|([a-z_]+)\s+(eq|ne)\s+('(?:[^']|'')*'|true|false|-?\d+(?:\.\d+)?))/gyi; let m;
    while (re.lastIndex < expr.length && (m = re.exec(expr))) {
      if (m[2]) { const raw = m[4]; const v = raw[0] === "'" ? raw.slice(1, -1).replace(/''/g, "'") : raw === 'true' ? true : raw === 'false' ? false : +raw; toks.push({ col: m[2], op: m[3].toLowerCase(), v }); }
      else toks.push(m[1].toLowerCase());
    }
    let i = 0;
    const prim = () => { const t = toks[i++]; if (t === '(') { const f = ou(); i++; return f; } return r => { const x = r[t.col]; const ig = typeof t.v === 'string' ? String(x ?? '').toLowerCase() === t.v.toLowerCase() : (x ?? null) === t.v; return t.op === 'eq' ? ig : !ig; }; };
    const e = () => { let f = prim(); while (toks[i] === 'and') { i++; const g = prim(), h = f; f = r => h(r) && g(r); } return f; };
    const ou = () => { let f = e(); while (toks[i] === 'or') { i++; const g = e(), h = f; f = r => h(r) || g(r); } return f; };
    return ou();
  }
  return {
    tabelas,
    async createRecordAsync(t, rec) { const id = novoId(); const r = { ...rec, [chavesPrimarias[t]]: id }; tab(t).set(id, r); return { success: true, data: { ...r } }; },
    async updateRecordAsync(t, id, mud) { const r = tab(t).get(id); if (!r) return { success: false, error: new Error('não existe') }; Object.assign(r, mud); return { success: true, data: { ...r } }; },
    async deleteRecordAsync(t, id) { tab(t).delete(id); return { success: true }; },
    async retrieveMultipleRecordsAsync(t, o = {}) {
      const f = filtro(o.filter); const todos = [...tab(t).values()].filter(f);
      const ini = +(o.skipToken || 0), n = o.maxPageSize || 5000, pag = todos.slice(ini, ini + n);
      const sel = o.select ? r => Object.fromEntries(Object.entries(r).filter(([k]) => o.select.includes(k) || k.startsWith(o.select.find(s => k.startsWith(s + '@')) || '\u0000'))) : r => ({ ...r });
      return { success: true, data: pag.map(sel), skipToken: ini + n < todos.length ? String(ini + n) : undefined };
    }
  };
}
