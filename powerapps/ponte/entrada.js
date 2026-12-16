/* Entrada do app do Power Apps: liga o painel às tabelas do Dataverse.
   Vira assets/ponte-dataverse.js (montar.mjs), carregado antes de nuvem.js. */
import { getClient } from '@microsoft/power-apps/data';
import { getContext } from '@microsoft/power-apps/app';
import { dataSourcesInfo } from '../.power/schemas/appschemas/dataSourcesInfo';
import * as W from './.worker-gerado.js';
import { criarServidor } from './nucleo.js';
import { regrasDe } from './regras.js';

const nomes = Object.keys(dataSourcesInfo);
const acha = s => nomes.find(n => n.toLowerCase() === s) || nomes.find(n => n.toLowerCase().startsWith(s));
const tabelas = { registro: acha('casa_registro'), valor: acha('casa_valor'), acesso: acha('casa_acesso') };
const faltam = Object.entries(tabelas).filter(([, v]) => !v).map(([k]) => 'casa_' + k);
const db = getClient(dataSourcesInfo);
const srv = criarServidor({ db, tabelas, regras: regrasDe(W), usuarioAtual: async () => (await getContext()).user });
window.PONTE_DV = {
  tabelas,
  chamar: async (metodo, caminho, corpo) => {
    if (faltam.length) { const e = new Error(`O app foi publicado sem as tabelas ${faltam.join(', ')}. Rode "npx pa app add data-source --connector dataverse --table ${faltam[0]}" e publique de novo.`); e.status = 500; throw e; }
    return srv.chamar(metodo, caminho, corpo);
  }
};
