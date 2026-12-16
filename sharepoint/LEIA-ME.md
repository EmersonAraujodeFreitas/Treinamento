# Painel CASA no SharePoint (Power Automate + Scripts do Excel + Power Apps)

Tudo dentro do Microsoft 365 da Unijorge, sem licença extra:
- **Arquivos originais** no site https://unijorge.sharepoint.com/sites/PainelCASA, biblioteca **Bases**: `BD`, `Relatorio gerencial/Admissao`, `Relatorio gerencial/Servicos`, `Monitorias`, `Auditoria IA`.
- **Scripts do Excel** (pasta `scripts/`):
  - os de leitura (`LerBD`, …) leem o arquivo original com as mesmas regras do painel e devolvem os dados sem informações pessoais;
  - o `GravarDados` grava esses dados na planilha **Bases/Dados/Dados.xlsx**, em Tabelas que o app lê.
- **Power Automate:** um fluxo por pasta. Quando chega um arquivo novo, ele roda o script de leitura e depois o `GravarDados`. São 3 passos por fluxo, sem laços, e cabe no limite diário da licença comum.
- **Power Apps (app de tela):** lê as Tabelas da Dados.xlsx pelo conector Excel Online (Business), que é padrão.

## Tabelas da Dados.xlsx

| Tabela | Conteúdo |
|---|---|
| Consultores | O BD atual: Matrícula, Nome, Supervisor, Gerente, Grupo, IES, Operação, Situação, Escala, Turno, Admissão, Desligamento, ForaDoQuadro e MesDoBD |
| Gestao | A gestão do BD atual (BD ADM): Nome, Cargo, Situação e Superior |
| BDs | Cada BD lido e qual é o atual |

O BD atual é o de **mês mais recente** (o mês vem do nome do arquivo). Um BD de mês anterior entra só no histórico. Reenviar o mesmo arquivo substitui, sem duplicar.

## Testes

`node tests/scripts-excel.mjs`: roda os scripts com uma imitação da API do Excel e um BD fictício.

## Relatório gerencial (LerRelatorio)

Pastas `Bases/Relatorio gerencial/Admissao` e `.../Servicos`: um arquivo por mês, com o mês no nome (ex.: `Relatorio Admissao Novembro 2026.xlsx`).

O fluxo roda o `LerRelatorio` (parâmetros: nome do arquivo e pasta) e depois o `GravarDados` com tipo `desempenho`. Na Dados.xlsx ficam três Tabelas:

| Tabela | Linhas | Conteúdo |
|---|---|---|
| Indicadores | Uma por operação e mês | Lista dos indicadores do relatório em JSON: rótulo, grupo, tipo, sentido e ordem |
| ResumoOperacao | Uma por operação e mês | Total da operação em JSON: soma nas contagens, média ponderada em tempos e percentuais, e [Q1, Q2, Q3, Q4] nos quartis |
| ResumoSupervisor | Uma por operação, mês e supervisor | O mesmo resumo da equipe e, na coluna Equipe, cada consultor com os valores na ordem dos indicadores |

O app de tela lê esses JSON com `ParseJSON`. Por isso cada Tabela fica com poucas linhas, dentro do limite de 2.000 linhas do conector do Excel.
