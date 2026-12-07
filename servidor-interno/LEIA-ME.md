# Servidor interno (rede da empresa)

Roda o Painel de Controle **dentro da rede da empresa**: o site e o banco de dados ficam em um computador
da empresa, em vez do Cloudflare. É o mesmo código do servidor externo (pasta `worker`), com um banco
SQLite em arquivo (`dados.sqlite`).

## 1. Instalar

1. No computador que vai ser o servidor (ligado o tempo todo), instale o **Node.js 22.13 ou mais novo**
   (https://nodejs.org — versão LTS).
2. Copie a pasta inteira do site (repositório **Treinamento**) para esse computador, por exemplo `C:\PainelControle`.
3. Em `servidor-interno`, copie `config.exemplo.json` para `config.json` e preencha:
   - `porta`: porta do site (ex.: 8080).
   - `segredoSessao`: um texto aleatório com 40 caracteres ou mais.
   - `pimenta`: **o mesmo valor do segredo `PIMENTA` do worker no Cloudflare**. Assim as senhas de todos continuam valendo
     depois da migração. Sem o mesmo valor, cada usuário precisa receber uma senha nova (Configuração → Usuários → Nova senha).
   - `adminSenhaInicial`: senha do primeiro acesso do administrador (EMERSON) neste servidor.
   - `https`: opcional — caminhos do certificado (`cert`) e da chave (`chave`) da empresa para usar https.
4. Abra um terminal na pasta `servidor-interno` e rode: `node servidor.mjs`
5. Abra no navegador `http://NOME-DO-COMPUTADOR:8080` (ou o IP). Libere a porta no firewall do Windows se outros computadores não conseguirem abrir.

Para iniciar junto com o Windows, use o Agendador de Tarefas (ação: `node C:\PainelControle\servidor-interno\servidor.mjs`,
"Iniciar em": a pasta `servidor-interno`) ou um gerenciador de serviços como o NSSM.

## 2. Migrar do Cloudflare para o interno

1. No Cloudflare, no worker, acrescente o endereço interno na variável **ORIGENS** (separado por vírgula), ex.:
   `https://emersonaraujodefreitas.github.io,http://servidor:8080`. Isso deixa o site interno ler os dados do externo.
2. Entre no site **pelo endereço interno**, com o administrador e a `adminSenhaInicial` (o site pede para trocar a senha).
3. Configuração → **Servidor de dados**:
   1. **Copiar os dados para este servidor** — informe o usuário e a senha de administrador do externo. Copia usuários, bases,
      registros e o registro de acessos. Pode rodar de novo quantas vezes quiser (atualiza tudo).
   2. **Direcionar todos para este servidor** — quem abrir o endereço antigo (GitHub/Cloudflare) é levado automaticamente para o interno.
   3. **Apagar os dados do servidor externo** — só depois de conferir que tudo está no interno. Apaga tudo no Cloudflare, menos o seu
      usuário e o aviso de mudança. Não tem volta.
   - **Voltar a usar o externo** — desfaz o passo 2 (enquanto o passo 3 não foi feito, os dados de lá continuam intactos).

## 3. Cuidados

- **Cópia de segurança:** o servidor faz sozinho uma cópia por dia na pasta `backups` (todas ficam guardadas; `pastaBackup` muda a pasta e `backupsGuardados` limita a quantidade, se quiser). Aponte `pastaBackup` para uma pasta de rede ou copie essa pasta todo dia para fora do computador. Para restaurar: pare o servidor, troque `dados.sqlite` pela cópia escolhida (renomeie para `dados.sqlite`) e inicie de novo. Também dá para baixar uma cópia protegida por senha em Configuração → Cópia de segurança.
- **Retenção (LGPD):** nada é apagado. Os prazos em Configuração → Retenção de dados vêm em 0 (guardar para sempre).
- **Senha do administrador esquecida:** coloque `"resetarAdmin": "NovaSenha2026"` no `config.json`, reinicie, entre e troque a senha;
  depois apague essa linha e reinicie de novo.
- **IA dos planos de ação:** no servidor interno não há Workers AI; os planos são avaliados pelas regras.
- Atualizar o site: copie a versão nova da pasta do repositório por cima (mantendo `config.json` e `dados.sqlite`) e reinicie.
