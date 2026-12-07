/* =========================================================
   Painel de Controle · funções comuns a todos os módulos
   (meses, nomes, números, cores de nota). Carregado antes dos outros.
   ========================================================= */
(function () {
'use strict';
/* guarda o resultado de funções de texto chamadas milhares de vezes (nomes repetidos em cada monitoria) */
const memo = fn => { let m = new Map(); return t => { const k = t === null || t === undefined ? '' : String(t); let v = m.get(k); if (v === undefined) { if (m.size > 30000) m = new Map(); v = fn(k); m.set(k, v); } return v; }; };
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_CURTOS = MESES.map(m => m.slice(0, 3));
/* "2026-11" → estilo: 'longo' novembro/2026 · 'curto' nov/2026 · 'abrev' nov/26 · 'extenso' novembro de 2026 */
function mes(m, estilo = 'longo') {
  if (!m) return '';
  const a = String(m).slice(0, 4), i = +String(m).slice(5, 7) - 1; if (!(i >= 0 && i < 12)) return String(m);
  if (estilo === 'curto') return `${MESES_CURTOS[i]}/${a}`;
  if (estilo === 'abrev') return `${MESES_CURTOS[i]}/${a.slice(2)}`;
  if (estilo === 'extenso') return `${MESES[i]} de ${a}`;
  return `${MESES[i]}/${a}`;
}
const norm = memo(t => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim());
/* MARIA DA SILVA → Maria da Silva (siglas de operação ficam em maiúsculas) */
const tit = memo(s => String(s || '').toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase()).replace(/\b(De|Da|Do|Dos|Das|E)\b/g, x => x.toLowerCase()).replace(/\b(Uj|Uva|Ead|Gp|Gs|Gsp|Ies)\b/g, x => x.toUpperCase()));
const FMTS = {}; const fmt = (n, d = 1) => n === null || n === undefined || !isFinite(n) ? '—' : (FMTS[d] || (FMTS[d] = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }))).format(Number(n));
const fp = (v, d = 1) => v === null || v === undefined || !isFinite(v) ? '—' : fmt(v, d) + '%';
const media = xs => { const v = (xs || []).filter(x => x !== null && x !== undefined && x !== '' && isFinite(x)).map(Number); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
/* cor da nota de qualidade (mesma régua no site todo) */
const corNota = n => n === null || n === undefined || !isFinite(n) ? '#8a96a8' : n >= 95 ? '#1b8a5a' : n >= 85 ? '#2a78d6' : n >= 70 ? '#b26b00' : '#c0362f';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dataBR = d => { if (!d) return ''; const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(d); };
window.COMUM = { memo, MESES, MESES_CURTOS, mes, norm, tit, fmt, fp, media, corNota, esc, dataBR };
})();
