/* usado por rodar.mjs: lista textos visíveis com contraste abaixo de 3:1 (e textos de gráfico abaixo de 2,5:1) */
(() => {
  const parse = c => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
  const mix = (t, b) => ({ r: t.r * t.a + b.r * (1 - t.a), g: t.g * t.a + b.g * (1 - t.a), b: t.b * t.a + b.b * (1 - t.a), a: 1 });
  const fundo = el => { const pilha = []; let e = el; while (e && e.nodeType === 1) { const cs = getComputedStyle(e); if (cs.backgroundImage && /gradient|url/.test(cs.backgroundImage)) return null; const c = parse(cs.backgroundColor); if (c && c.a > 0) { pilha.push(c); if (c.a >= 1) break; } e = e.parentElement; } let b = parse(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 }; for (let i = pilha.length - 1; i >= 0; i--) b = mix(pilha[i], b); return b; };
  const razao = (fg, bg) => { const f = fg.a < 1 ? mix(fg, bg) : fg, a = lum(f), b = lum(bg); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
  const out = {};
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) {
    if (!n.textContent.trim()) continue; const el = n.parentElement; if (!el || el.closest('svg,[hidden],dialog:not([open]),option,select')) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    const fg = parse(cs.color), bg = fundo(el); if (!fg || !bg) continue;
    const cr = razao(fg, bg); if (cr < 3) { const k = el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.split(' ').join('.') : '') + ' "' + n.textContent.trim().slice(0, 20) + '"'; out[k] = cr.toFixed(2); }
  }
  document.querySelectorAll('svg text').forEach(el => { if (!el.textContent.trim() || !el.getBoundingClientRect().width) return; const fg = parse(getComputedStyle(el).fill), sv = el.closest('svg'), bg = sv && fundo(sv.parentElement); if (!fg || !bg) return; const cr = razao(fg, bg); if (cr < 2.5) out['svg ' + (el.getAttribute('class') || '') + ' "' + el.textContent.trim().slice(0, 20) + '"'] = cr.toFixed(2); });
  return out;
})()
