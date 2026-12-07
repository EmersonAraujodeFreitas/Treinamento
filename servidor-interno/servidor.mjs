/* =========================================================
   Painel de Controle · servidor interno (rede da empresa)
   Roda o mesmo código do Worker do Cloudflare com um banco
   SQLite em arquivo, e entrega o próprio site no mesmo endereço.
   Requer Node.js 22.13 ou mais novo (node:sqlite).
   Uso:  node servidor.mjs            (lê config.json desta pasta)
   ========================================================= */
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker/src/index.js';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.resolve(AQUI, '..');
const cfgArq = process.env.CONFIG || path.join(AQUI, 'config.json');
if (!fs.existsSync(cfgArq)) { console.error(`Crie o arquivo ${cfgArq} (copie de config.exemplo.json).`); process.exit(1); }
const cfg = JSON.parse(fs.readFileSync(cfgArq, 'utf8'));
for (const k of ['segredoSessao', 'pimenta']) if (!cfg[k] || String(cfg[k]).length < 20) { console.error(`config.json: "${k}" precisa ter pelo menos 20 caracteres.`); process.exit(1); }

/* ---- banco: SQLite em arquivo, com a mesma interface do D1 ---- */
const ARQ_BANCO = cfg.banco === ':memory:' ? ':memory:' : path.resolve(AQUI, cfg.banco || 'dados.sqlite');
const db = new DatabaseSync(ARQ_BANCO);
if (ARQ_BANCO !== ':memory:') db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
class Stmt {
  constructor(sql) { this.sql = sql; this.p = []; }
  bind(...p) { this.p = p.map(v => v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v); return this; }
  async first() { const r = db.prepare(this.sql).get(...this.p); return r ? { ...r } : null; }
  async all() { return { results: db.prepare(this.sql).all(...this.p).map(r => ({ ...r })) }; }
  async run() { const r = db.prepare(this.sql).run(...this.p); return { meta: { changes: r.changes } }; }
  _run() { return db.prepare(this.sql).run(...this.p); }
}
const DB = {
  prepare: sql => new Stmt(sql),
  batch: async st => { db.exec('BEGIN'); try { const r = st.map(s => s._run()); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } },
  exec: async sql => db.exec(sql)
};
const envBase = { DB, INTERNO: true, SEGREDO_SESSAO: cfg.segredoSessao, PIMENTA: cfg.pimenta, ADMIN_SENHA_INICIAL: cfg.adminSenhaInicial || '12345678' };

// senha do administrador esquecida: "resetarAdmin": "NovaSenha" no config.json, reinicie, entre e depois apague a linha
if (cfg.resetarAdmin) {
  console.log('Atenção: "resetarAdmin" no config.json. O administrador vai trocar a senha no próximo acesso. Apague essa linha depois.');
  envBase.RESETAR_ADMIN = String(cfg.resetarAdmin);
}

/* ---- site estático (mesma origem: sem bloqueio de conteúdo misto nem CORS) ---- */
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.pdf': 'application/pdf', '.webmanifest': 'application/manifest+json' };
const PROIBIDO = /(^|\/)(\.|worker\/|servidor-interno\/|tests\/|node_modules\/)/;
const ROTAS_API = new Set(['saude', 'login', 'senha', 'acesso-ficha', 'renovar', 'versao', 'estado', 'sincronizar', 'admin', 'ia-plano', 'migracao', 'importacao', 'importacoes', 'erro']);
function estatico(req, res) {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/' || p === '') p = '/index.html';
  if (p === '/assets/config.js') { res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' }); res.end('/* servidor interno: a API é este mesmo endereço */\nwindow.TREINAMENTO_API = location.origin;\n'); return; }
  const rel = path.normalize(p).replace(/^([/\\])+/, '');
  if (PROIBIDO.test(rel.replace(/\\/g, '/'))) { res.writeHead(404); res.end(); return; }
  const arq = path.join(SITE, rel);
  if (!arq.startsWith(SITE + path.sep) || !fs.existsSync(arq) || !fs.statSync(arq).isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Não encontrado'); return; }
  res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq).toLowerCase()] || 'application/octet-stream', 'Cache-Control': /\.html$/.test(arq) ? 'no-cache' : 'public, max-age=300', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY' });
  fs.createReadStream(arq).pipe(res);
}

async function tratar(req, res, proto) {
  const host = req.headers.host || 'localhost', origem = `${proto}://${host}`;
  const rota = new URL(req.url, origem).pathname.replace(/^\/+/, '').split('/')[0];
  if ((req.method === 'GET' || req.method === 'HEAD') && !ROTAS_API.has(rota)) return estatico(req, res);
  const partes = []; let tam = 0;
  for await (const c of req) { tam += c.length; if (tam > 50e6) { res.writeHead(413); res.end(); return; } partes.push(c); }
  const env = { ...envBase, ORIGENS: [origem, ...(cfg.origensExtras || [])].join(',') };
  const r = new Request(origem + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(partes) });
  try {
    const out = await worker.fetch(r, env), h = {}; out.headers.forEach((v, k) => { h[k] = v; });
    res.writeHead(out.status, h); res.end(Buffer.from(await out.arrayBuffer()));
  } catch (e) { console.error(e); res.writeHead(500, { 'Content-Type': 'application/json' }); res.end('{"erro":"Erro no servidor."}'); }
}

/* ---- cópia de segurança diária do banco + retenção (LGPD) ----
   Uma cópia por dia em "backups/" (ou cfg.pastaBackup); todas ficam guardadas (cfg.backupsGuardados limita, se quiser).
   Copie também essa pasta para outro computador ou para a nuvem da empresa. */
const PASTA_BKP = path.resolve(AQUI, cfg.pastaBackup || 'backups'), GUARDAR = +cfg.backupsGuardados > 0 ? Math.max(3, +cfg.backupsGuardados) : 0; // 0 = guarda todas
async function rotinaDiaria(forcar) {
  if (ARQ_BANCO === ':memory:') return;
  try {
    fs.mkdirSync(PASTA_BKP, { recursive: true });
    const hoje = new Date().toISOString().slice(0, 10), alvo = path.join(PASTA_BKP, `dados-${hoje}.sqlite`);
    if (!forcar && fs.existsSync(alvo)) return;
    if (fs.existsSync(alvo)) fs.unlinkSync(alvo);
    db.exec(`VACUUM INTO '${alvo.replace(/'/g, "''")}'`);
    if (GUARDAR) { const velhos = fs.readdirSync(PASTA_BKP).filter(f => /^dados-\d{4}-\d{2}-\d{2}\.sqlite$/.test(f)).sort().slice(0, -GUARDAR); velhos.forEach(f => fs.unlinkSync(path.join(PASTA_BKP, f))); }
    const linhas = {}; for (const t of ['usuarios', 'registros', 'valores', 'log']) { try { linhas[t] = db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n; } catch (e) { linhas[t] = 0; } }
    const info = JSON.stringify({ em: new Date().toISOString(), onde: 'Servidor interno · ' + PASTA_BKP, arquivo: path.basename(alvo), linhas, tamanho: fs.statSync(alvo).size });
    db.prepare("INSERT INTO valores (chave, dados, atualizado_em, por) VALUES ('ultimo_backup', ?, ?, 'sistema') ON CONFLICT(chave) DO UPDATE SET dados = excluded.dados, atualizado_em = excluded.atualizado_em").run(info, new Date().toISOString());
    console.log('Cópia de segurança:', alvo);
    await worker.scheduled({}, { ...envBase, ORIGENS: '' }, null); // retenção (o R2 não existe aqui)
  } catch (e) { console.error('Falha na cópia de segurança:', e.message); }
}
setTimeout(() => rotinaDiaria(false), 5000);
setInterval(() => rotinaDiaria(false), 36e5); // confere a cada hora; faz uma por dia

const porta = +cfg.porta || 8080;
if (cfg.https && cfg.https.cert && cfg.https.chave) {
  https.createServer({ cert: fs.readFileSync(path.resolve(AQUI, cfg.https.cert)), key: fs.readFileSync(path.resolve(AQUI, cfg.https.chave)) }, (q, s) => tratar(q, s, 'https')).listen(porta, () => console.log(`Painel de Controle (interno) em https://localhost:${porta}`));
} else {
  http.createServer((q, s) => tratar(q, s, 'http')).listen(porta, () => console.log(`Painel de Controle (interno) em http://localhost:${porta}`));
}
