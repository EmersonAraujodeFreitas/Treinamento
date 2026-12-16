// Monta a pasta dist/ com o site pronto para "pa app push" (app de código do Power Apps).
// Copia index.html e assets/ da raiz do repositório e faz só dois ajustes:
//  1) tira a proteção contra rodar dentro de outro site (tema.js): no Power Apps o site roda
//     dentro do apps.powerapps.com, e quem limita isso é o próprio Power Apps (frame-ancestors);
//  2) acerta o power.config.json para publicar a pasta dist/.
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// etapa: quais seções vão no app. "node montar.mjs inicial" = etapa 1 (Gerente, Treinamento, Qualidade); sem nada = site inteiro
const ETAPAS = { inicial: ['gerente', 'treinamento', 'qualidade'], gerente: ['gerente'], coordenador: ['gerente', 'coordenador'], tudo: [] };
const etapa = process.argv[2] || 'tudo';
if (!ETAPAS[etapa]) { console.error(`Etapa desconhecida: ${etapa}. Use uma de: ${Object.keys(ETAPAS).join(', ')}`); process.exit(1); }
const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, '..');
const dist = join(aqui, 'dist');

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
cpSync(join(raiz, 'index.html'), join(dist, 'index.html'));
// assets/ inteiro, menos arquivos de teste ou temporários
cpSync(join(raiz, 'assets'), join(dist, 'assets'), { recursive: true, filter: f => !/\.(map|log)$/.test(f) });

const tema = join(dist, 'assets', 'tema.js');
const antes = readFileSync(tema, 'utf8');
const depois = antes.replace(/^if \(window\.top !== window\.self\)[^\n]*\n/m, '/* no Power Apps o site roda dentro do apps.powerapps.com: a proteção contra outro site fica a cargo do Power Apps */\n');
if (depois === antes) { console.error('Não achei a linha de proteção em tema.js: confira antes de publicar.'); process.exit(1); }
writeFileSync(tema, depois);

if (ETAPAS[etapa].length) {
  const cf = join(dist, 'assets', 'config.js');
  writeFileSync(cf, readFileSync(cf, 'utf8') + `\n/* app do Power Apps, etapa "${etapa}": seções liberadas */\nwindow.PA_ETAPA = ${JSON.stringify(ETAPAS[etapa])};\n`);
}

// endereço do servidor: o mesmo do site (assets/config.js); confira se a TI liberou esse endereço no connect-src
const api = (/TREINAMENTO_API\s*=\s*'([^']+)'/.exec(readFileSync(join(dist, 'assets', 'config.js'), 'utf8')) || [])[1] || '(não definido)';

const cfg = join(aqui, 'power.config.json');
if (existsSync(cfg)) {
  const c = JSON.parse(readFileSync(cfg, 'utf8'));
  c.buildPath = './dist'; c.buildEntryPoint = 'index.html';
  writeFileSync(cfg, JSON.stringify(c, null, 2) + '\n');
} else console.warn('Ainda não existe power.config.json: rode "pa app init" nesta pasta antes do "pa app push".');

const n = readdirSync(join(dist, 'assets')).length;
console.log(`dist/ pronta (etapa: ${etapa}${ETAPAS[etapa].length ? ' → ' + ETAPAS[etapa].join(', ') : ' → site inteiro'}): index.html + ${n} arquivos em assets/. Servidor: ${api}`);
