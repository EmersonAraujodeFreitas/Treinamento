# Painel de Controle no Power Apps

O painel é publicado como **app de código (code app)** no ambiente **Painel CASA | UVA e UJ**:
- o código e as telas são os mesmos do site;
- os dados ficam nas tabelas do **Dataverse** da solução **Painel CASA**;
- a entrada é pela **conta Microsoft** da Unijorge, sem senha própria.

Quem abre o app precisa de licença **Power Apps Premium** e de uma linha na tabela **Acesso**.

## Tabelas (solução Painel CASA, prefixo `casa_`)

| Tabela | Nome interno | Guarda |
|---|---|---|
| Registro | `casa_registro` | Listas do painel: monitorias, treinamentos, ocorrências, planos de ação etc. Uma linha por item, com o JSON em `casa_dados`. |
| Valor | `casa_valor` | Bases grandes: BD, relatório gerencial, metas etc. Cada base é dividida em partes de até 1 MB (`casa_parte` / `casa_totaldepartes`). |
| Acesso | `casa_acesso` | Quem entra: `casa_email`, `casa_nome`, `casa_perfil`, `casa_equipe`, `casa_ativo` |

**Nada é apagado de verdade:** ao excluir no painel, a linha do Registro fica com `casa_apagado = Sim`.

## Etapas

| Etapa | Comando | O que aparece |
|---|---|---|
| 1 (inicial) | `npm run push:inicial` | Gerente, Treinamento, Qualidade e Configuração (só o administrador) |
| Final | `npm run push` | O painel inteiro |

Os perfis **liberados na etapa inicial** são:
- Administrador
- Gerência
- Coordenação
- Qualidade
- Treinamento
- Planejamento (entra como Consulta)

**Supervisão e Consultor** entram numa etapa seguinte. Antes disso, a separação "cada um só vê a própria equipe" precisa ir para as regras do Dataverse.

## Publicar pelo GitHub Codespaces (sem instalar nada)

1. No GitHub do projeto: **Code** › **Codespaces** › **Create codespace on main**. A pasta `.devcontainer` já prepara tudo: Node.js 22 e `npm install`.
2. No terminal de baixo, que já abre na pasta `powerapps`, rode os comandos abaixo a partir do `npx pa auth login`.
3. O login da Microsoft guarda o acesso num "chaveiro" do Linux. No Codespace, antes do `npx pa auth login --device-code`, abra o chaveiro (sempre no mesmo terminal):
   ```
   dbus-run-session -- bash
   echo 'codespace' | gnome-keyring-daemon --unlock
   ```
4. Não apague o Codespace: o `power.config.json` e a pasta `.power` ficam guardados nele e não vão para o repositório.

## Publicar (no computador, uma vez)

Precisa do Node.js 22 ou mais novo. Baixe o projeto (Code › Download ZIP), extraia e abra a pasta `powerapps`. Na barra de endereço, digite `cmd` e tecle Enter. Depois rode:

```
npm install
npx pa auth login
npx pa app init --environment-id ID-DO-AMBIENTE --display-name "Painel de Controle CASA"
npx pa app add data-source --connector dataverse --table casa_registro
npx pa app add data-source --connector dataverse --table casa_valor
npx pa app add data-source --connector dataverse --table casa_acesso
npm run push:inicial
```

- **ID do ambiente:** em make.powerapps.com, com o ambiente **Painel CASA | UVA e UJ** selecionado, clique em ⚙ › **Detalhes da sessão**.
- O `pa app init` e os três `pa app add data-source` só são feitos uma vez. Eles criam o `power.config.json` e a pasta `.power`. **Guarde os dois:** ao baixar uma versão nova do projeto, copie-os para a pasta `powerapps` nova e rode só `npm install` e `npm run push:inicial`.
- O `montar.mjs` confere se as três tabelas estão ligadas ao app. Se faltar alguma, ele avisa qual comando rodar.

## Levar os dados do site para o app

1. **No site atual**, como Administrador: Configuração › **Cópia de segurança** › **Baixar cópia completa**. Escolha uma senha.
2. **No app**, como Administrador: Configuração › **Restaurar cópia** › escolha o arquivo › digite a senha › confirme com `RESTAURAR`.
3. As bases (BD, relatório gerencial, metas) e todos os registros vão para o Dataverse. Os usuários e senhas do site **não** vão: quem entra no app é definido pela tabela **Acesso**.

## Como foi testado

- `node tests/ponte.mjs`: 21 testes da ponte com um banco em memória no lugar do Dataverse. Cobrem:
  - entrada pela conta Microsoft;
  - bloqueio de quem não está na tabela Acesso ou está desativado;
  - bases grandes divididas em partes;
  - BD sem dados pessoais para a Qualidade;
  - regras do plano de ação;
  - exportar e restaurar a cópia do site.
- O app montado abriu no navegador com a ponte e o banco em memória: entrou direto como administrador, mostrou só as seções da etapa e gravou uma alteração no banco.

**Ainda não testado (depende do ambiente da Unijorge):** o `pa app push` real, a leitura e gravação no Dataverse de verdade e o tempo de carga com o volume real de dados.
