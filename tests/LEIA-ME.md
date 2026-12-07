# Testes automáticos

Rodam o site inteiro com **dados fictícios** num banco em memória (nada é gravado em disco nem enviado para fora).

```
node tests/rodar.mjs            # servidor + telas (precisa do pacote playwright e do Chromium)
node tests/rodar.mjs --sem-tela # só as regras do servidor
```

O que é conferido:
- **Separação por perfil no servidor:** a Supervisão só recebe a própria equipe (BD, monitorias, treinandos enviados a ela sem dados pessoais, análises, checklist e motivos de desligamento) e não grava dados de outra equipe; o Consultor só recebe o próprio cadastro e as próprias monitorias e não acessa a administração; a Qualidade vê todas as equipes sem dados pessoais.
- **Importações:** cópia antes de importar, histórico e desfazer (e que outra pessoa não pode desfazer).
- **Saúde e retenção:** registro de erros sem números longos; a limpeza apaga só o que passou do prazo.
- **Telas:** abre todas as seções e guias nos temas claro e escuro sem erros de JavaScript e com contraste suficiente; cadastro único acha nomes com variações e as ligações feitas à mão passam a valer.

Rode antes de publicar uma versão nova. Sai com código 1 se algum item falhar.
