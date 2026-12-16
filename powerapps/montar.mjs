// Monta a pasta dist/ com o site pronto para "pa app push" (app de código do Power Apps).
// Copia index.html e assets/ da raiz do repositório e:
//  1) tira a proteção contra rodar dentro de outro site (tema.js): no Power Apps o site roda
//     dentro do apps.powerapps.com, e quem limita isso é o próprio Power Apps (frame-ancestors);
//  2) se as tabelas do Dataverse já foram ligadas ao app ("pa app add data-source"), junta a ponte
//     (ponte/) em assets/ponte-dataverse.js: o painel passa a ler e gravar no Dataverse e a entrar
//     com a conta Microsoft. Sem elas, o app continua usando o servidor atual;
//  3) acerta o power.config.json para publicar a pasta dist/.
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// etapa: quais seções vão no app. "node montar.mjs inicial" = etapa 1 (Gerente, Treinamento, Qualidade); sem nada = site inteiro
// Configuração entra em todas as etapas (só o administrador a vê): é por ela que a cópia do site é restaurada no app
const ETAPAS = { inicial: ['gerente', 'treinamento', 'qualidade', 'config'], gerente: ['gerente', 'config'], coordenador: ['gerente', 'coordenador', 'config'], tudo: [] };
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

// ponte com o Dataverse (só quando as tabelas foram ligadas ao app)
const fontes = join(aqui, '.power', 'schemas', 'appschemas', 'dataSourcesInfo.ts');
let api;
if (existsSync(fontes)) {
  const info = readFileSync(fontes, 'utf8'), faltam = ['casa_registro', 'casa_valor', 'casa_acesso'].filter(t => !info.toLowerCase().includes(t));
  if (faltam.length) { console.error(`Faltam tabelas no app: ${faltam.join(', ')}. Rode: npx pa app add data-source --connector dataverse --table ${faltam[0]}`); process.exit(1); }
  // regras de perfil do Worker, sem copiar código: o mesmo arquivo, com as funções exportadas
  writeFileSync(join(aqui, 'ponte', '.worker-gerado.js'), readFileSync(join(raiz, 'worker', 'src', 'index.js'), 'utf8') + '\nexport { PERM_PADRAO, TODAS_ABAS, TODOS_BOTOES, acessoDe, semPessoais, mesclarDes, DATASETS_LISTA, VALORES };\n');
  let esbuild; try { esbuild = await import(pathToFileURL(join(aqui, 'node_modules', 'esbuild', 'lib', 'main.js')).href); } catch (e) { console.error('Falta instalar: rode "npm install" nesta pasta.'); process.exit(1); }
  await (esbuild.default || esbuild).build({ entryPoints: [join(aqui, 'ponte', 'entrada.js')], bundle: true, format: 'iife', target: 'es2020', minify: true, legalComments: 'none', outfile: join(dist, 'assets', 'ponte-dataverse.js'), nodePaths: [join(aqui, 'node_modules')], logLevel: 'error' });
  let html = readFileSync(join(dist, 'index.html'), 'utf8');
  html = html.replace(/<script src="assets\/nuvem\.js/, m => `<script src="assets/ponte-dataverse.js"></script>\n${m}`);
  // a ponte fala com o Dataverse pelo Power Apps: libera conexões https (a política do próprio Power Apps continua valendo)
  html = html.replace(/connect-src [^;"]*/, "connect-src 'self' https:");
  writeFileSync(join(dist, 'index.html'), html);
  api = 'Dataverse (tabelas casa_registro, casa_valor, casa_acesso)';
} else {
  // endereço do servidor: o mesmo do site (assets/config.js); confira se a TI liberou esse endereço no connect-src
  api = ((/TREINAMENTO_API\s*=\s*'([^']+)'/.exec(readFileSync(join(dist, 'assets', 'config.js'), 'utf8')) || [])[1] || '(não definido)') + ' (as tabelas do Dataverse ainda não foram ligadas ao app)';
}

const cfg = join(aqui, 'power.config.json');
if (existsSync(cfg)) {
  const c = JSON.parse(readFileSync(cfg, 'utf8'));
  c.buildPath = './dist'; c.buildEntryPoint = 'index.html';
  writeFileSync(cfg, JSON.stringify(c, null, 2) + '\n');
} else console.warn('Ainda não existe power.config.json: rode "pa app init" nesta pasta antes do "pa app push".');

const n = readdirSync(join(dist, 'assets')).length;
console.log(`dist/ pronta (etapa: ${etapa}${ETAPAS[etapa].length ? ' → ' + ETAPAS[etapa].join(', ') : ' → site inteiro'}): index.html + ${n} arquivos em assets/. Servidor: ${api}`);
