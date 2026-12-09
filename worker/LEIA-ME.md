# Servidor do site de Treinamento (Cloudflare Worker + D1)

O servidor confere usuário e senha, entrega a cada perfil **só** os dados que ele pode ver e recusa gravações sem permissão. Nenhum dado fica no GitHub.

## Atualizar o Worker (versão 2026-12-09-v25)

Worker → **Edit code** → apague tudo → cole o conteúdo novo de `src/index.js` → **Deploy**. Não precisa mexer no banco nem nos segredos. Confira em `/saude`: `versao_codigo` deve mostrar `2026-12-09-v25`.

### Cópia de segurança diária e limpeza automática (recomendado)

A versão v20 faz, uma vez por dia, a cópia de segurança de todo o banco. Nenhum dado é apagado: a retenção (Configuração → Retenção de dados) vem com todos os prazos em 0 (guardar para sempre).

1. **R2** (armazenamento de arquivos da Cloudflare): R2 → **Create bucket** → nome `painel-backups`.
2. No Worker → **Settings → Bindings → Add → R2 bucket**: nome da variável **`BACKUP`**, bucket `painel-backups`. Todas as cópias ficam guardadas (`backup-AAAA-MM-DD.json.gz`); para guardar só as N mais recentes, crie a variável `BACKUPS_GUARDAR` com o número.
3. No Worker → **Settings → Triggers → Cron Triggers → Add**: `0 6 * * *` (todo dia às 03:00 de Brasília).

Sem o R2, a cópia pode ser baixada à mão em Configuração → Cópia de segurança (arquivo protegido por senha). O D1 também guarda 30 dias de histórico próprio (Time Travel), que pode ser restaurado pelo painel da Cloudflare.

### Aviso se o servidor cair (opcional)

Cadastre o endereço `https://<seu-worker>.workers.dev/saude` num monitor gratuito (ex.: UptimeRobot, a cada 5 minutos, aviso por e-mail). Se o servidor parar de responder, você recebe o aviso antes dos usuários reclamarem.

### O que mudou na v25

- `ORIGENS` aceita curinga no começo do domínio (ex.: `https://*.powerplatformusercontent.com`) para o painel publicado como app do Power Apps (pasta `powerapps/`).
- A mensagem "Origem não permitida" mostra o endereço recusado.

### O que mudou na v24

- Plano de ação da coordenação: só a Gerência (ou o Administrador) exclui. A coordenação não apaga nem o próprio plano; o servidor recusa.
- IA do plano de ação mais rigorosa: começa de 0 e só soma pelo que está escrito de forma concreta. No site, a nota da IA nunca passa do teto da avaliação por regras.

### O que mudou na v23
- Posição no ranking mais robusta: quando o quartil não aponta a coluna de referência, usa o indicador do mesmo grupo; aceita números e horas em texto.

### O que mudou na v22
- Supervisão e Consultor recebem a posição no ranking da operação em cada indicador (sem receber os dados dos outros), usada nas conquistas (Top 3).

### O que mudou na v21
- O consultor recebe os próprios treinamentos (sem observações internas) e os eventos da agenda em que foi convocado (sem a lista dos outros).

### O que mudou na v20
- Separação por perfil mais rígida no servidor: a Supervisão só recebe os treinandos já enviados a ela (sem e-mail, telefone, nascimento e endereço), as análises e o checklist só desses treinandos e o motivo de desligamento só da própria equipe; a Qualidade e a Consulta veem o BD sem dados pessoais.
- Cadastro único de pessoas (`pessoas`): ligações feitas à mão entre o nome de um relatório e a matrícula do BD.
- Histórico de importações com cópia do que mudou e **desfazer** (rotas `/importacoes`, `/importacao/iniciar`, `/importacao/<id>/desfazer`).
- Registro de erros das telas (`/erro`), saúde do sistema, retenção opcional (desligada: nada é apagado) e restauração de cópia de segurança.

### IA para avaliar os planos de ação da coordenação (opcional)

Worker → **Settings → Bindings → Add → Workers AI** → nome da variável: `AI` → **Deploy**. Em `/saude`, `ia_ligada` passa a `true`. Sem essa ligação, o site avalia os planos por regras (prazo, meta, causa, ações, responsável e acompanhamento). Para trocar o modelo, crie a variável `MODELO_IA` (padrão `@cf/meta/llama-3.1-8b-instruct`).

## Implantação pelo painel da Cloudflare (sem instalar nada)

1. **Banco de dados**
   - Painel da Cloudflare → *Storage & Databases* → *D1 SQL Database* → **Create** → nome `treinamento`.
   - Abra o banco → aba **Console** → cole todo o conteúdo de `schema.sql` → **Execute**.
2. **Worker**
   - *Workers & Pages* → **Create** → *Create Worker* → nome `treinamento-inovacao-casa` → **Deploy**.
   - **Edit code** → apague o código de exemplo → cole todo o conteúdo de `src/index.js` → **Deploy**.
3. **Ligar o banco ao Worker**
   - No Worker → *Settings* → *Bindings* → **Add** → *D1 database* → Variable name `DB` → banco `treinamento` → **Save**.
4. **Segredos e variáveis** (Worker → *Settings* → *Variables and Secrets* → **Add**)
   - `SEGREDO_SESSAO` — tipo **Secret** — um texto aleatório com 40 caracteres ou mais.
   - `PIMENTA` — tipo **Secret** — outro texto aleatório com 40 caracteres ou mais.
   - `ORIGENS` — tipo **Text** — `https://emersonaraujodefreitas.github.io`
   - Depois de salvar, clique em **Deploy** de novo se o painel pedir.
5. **Ligar o site ao servidor**
   - Copie o endereço do Worker (ex.: `https://treinamento-inovacao-casa.SEU-USUARIO.workers.dev`).
   - Coloque em `assets/config.js` (`window.TREINAMENTO_API = '…'`) ou, na tela de entrada do site, em *Configurar servidor*.
6. **Primeiro acesso**: entre logo com `EMERSON` / `12345678`. O site obriga a criar uma senha nova na hora.

> Nunca troque `SEGREDO_SESSAO` ou `PIMENTA` depois de criar usuários: trocar a `PIMENTA` invalida todas as senhas e trocar o `SEGREDO_SESSAO` desconecta todo mundo.

## O que o servidor garante

- Senhas guardadas só como hash (PBKDF2 + segredo do servidor); nunca saem do servidor.
- Sessão assinada, conferida no banco a cada pedido. Desativar um usuário, trocar o perfil ou a senha derruba a sessão na hora.
- Cada perfil recebe apenas os conjuntos de dados das guias liberadas; o resto nem chega ao navegador.
- Gravação, edição e exclusão conferidas pela permissão do perfil.
- 5 senhas erradas bloqueiam o usuário por 15 minutos; 20 erros vindos do mesmo endereço de rede bloqueiam esse endereço por 30 minutos.
- A sessão fica presa ao aparelho: em outro computador, notebook ou celular é preciso entrar com usuário e senha (copiar o token não funciona).
- O login responde do mesmo jeito exista ou não o usuário (não dá para descobrir quem tem acesso).
- Senhas com 8 a 128 caracteres, letras e números, diferentes do usuário e fora da lista de senhas óbvias (conferido no servidor).
- Perfil **Consultor**: o servidor entrega só a linha da própria pessoa no BD, as monitorias e feedbacks dela e o desempenho dela. Não grava nada.
- Perfil **Supervisão**: só a própria equipe (inclusive feedbacks das monitorias da equipe); sem matrícula/login da gestão.
- Respostas com cabeçalhos de segurança (HSTS, nosniff, sem cache, sem iframe) e envios grandes demais recusados.
- Só o endereço do site (`ORIGENS`) pode usar a API pelo navegador.
- Registro de acessos e alterações (Administrativo → Registro de acessos).
- Ao clicar em **Sair**, os dados são apagados do computador.

Plano gratuito: até 100 mil pedidos por dia no Worker e 5 GB no D1.


### Servidor interno

Para levar o site e os dados para um computador da rede da empresa, veja `servidor-interno/LEIA-ME.md`. O worker v20 tem as rotas de migração (copiar, direcionar e apagar os dados daqui depois da mudança).
