# Painel de Controle no Power Apps (por etapas)

O site vira um **app de código (code app)** do Power Apps no ambiente **unijorge**.
O código é o mesmo do site. Os dados continuam no servidor atual (Cloudflare Worker), e o login continua o do painel.
Quem abre o app precisa de licença **Power Apps Premium**.

## Etapas

| Etapa | Comando | O que aparece no app |
|---|---|---|
| 1 | `npm run push:inicial` | **Gerente, Treinamento e Qualidade** (as fichas dos consultores abrem ao clicar) |
| 2 | `node montar.mjs coordenador && pa app push` | Gerente + Coordenador |
| Final | `npm run push` | O site inteiro (conforme o perfil de cada usuário) |

Cada etapa publica uma versão nova do **mesmo app**. Quem já tem o app recebe a atualização sem precisar fazer nada.

## O que a TI precisa liberar antes (uma vez)

1. **Ligar os apps de código no ambiente unijorge.**
   No Power Platform admin center, vá em **Ambientes** › unijorge › **Configurações** › **Produto** › **Recursos** e ligue **Enable code apps**.
2. **Liberar o servidor do painel na política de conteúdo (CSP).**
   Em **Ambientes** › unijorge › **Configurações** › **Produto** › **Privacidade + Segurança** › **Política de segurança de conteúdo**, aba **App**: no `connect-src`, inclua
   `https://treinamento-inovacao-casa.emerson-freitas.workers.dev`.
   Opcional, para a fonte do título: inclua `https://fonts.googleapis.com` em `style-src` e `https://fonts.gstatic.com` em `font-src`.
3. **Licenças:** Power Apps Premium para os usuários da gestão que vão abrir o app.
4. **Permissão de criador (Maker)** no ambiente para quem for publicar.

## Publicar a etapa 1 (quem tem a permissão de criador)

Precisa de Node.js 22 ou mais novo e do Git.

```bash
git clone https://github.com/EmersonAraujodeFreitas/Treinamento.git
cd Treinamento/powerapps
npm install
npx pa auth login
npx pa app init --environment-id <ID do ambiente unijorge> --display-name "Painel de Controle CASA"
npm run push:inicial
```

- O `pa app init` só é feito uma vez e cria o `power.config.json`. O `montar.mjs` acerta nele a pasta de publicação (`./dist`).
- O ID do ambiente fica no Power Platform admin center, em **Ambientes** › unijorge (campo "ID do ambiente").
- No fim, o `pa app push` mostra o endereço do app. Compartilhe o app com a gestão em make.powerapps.com › **Aplicativos** › Painel de Controle CASA › **Compartilhar**.

## Liberar o app no servidor do painel (Cloudflare, uma vez)

O Worker só responde para endereços autorizados. No Cloudflare, abra o Worker › **Settings** › **Variables** e acrescente na variável `ORIGENS`, separado por vírgula:

```
https://*.powerplatformusercontent.com
```

O Worker precisa estar na versão `2026-12-09-v25` ou mais nova, que aceita o `*`.
Se o app mostrar "Origem não permitida: …", a mensagem traz o endereço exato: inclua esse endereço em `ORIGENS`.

## Como foi testado aqui

- `node montar.mjs gerente` monta a pasta `dist/`.
- O site abre dentro de uma moldura de outro endereço, como no Power Apps, sem erros, e mostra o login.
- Com a etapa `gerente`, o menu mostra só a visão Gerente (teste automático em `tests/rodar.mjs`).

**Ainda não testado (depende do ambiente da Unijorge):** o envio com `pa app push`, a abertura dentro do apps.powerapps.com e o download de arquivos (cópia de segurança, planilhas) de dentro do app.
