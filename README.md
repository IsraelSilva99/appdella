# AppDella

## Executar

Mantenha as credenciais e configurações em `.env.local`.

```bash
npm run migrate
npm run lint
npm run build
npm start
```

## Desenvolvimento e verificação

```bash
npm run dev
npm run lint
```

Os testes exigem banco isolado e configuração explícita. Consulte [tests/README.md](tests/README.md) antes de executar `npm run test:acceptance`.

`npm run bkp` executa o backup configurado em `backup.ts`.

Preserve `uploads`, os dados de autenticação em `whatsapp`, `database.sql`, as migrations e os arquivos de configuração. `dist` contém o frontend compilado e `node_modules` as dependências instaladas.

## Deploy v1.15.8

Em produção (`NODE_ENV=production`), o startup verifica as seis colunas de checkout exigidas pela versão e encerra com “Banco desatualizado. Execute npm run migrate.” se faltar alguma. Startup não altera schema. Execute a sequência acima explicitamente em cada deploy.

O runner registra cada migration concluída em `schema_migrations` e usa um lock para serializar deploys. No primeiro uso do registro, as migrations existentes e idempotentes são executadas uma vez. Falhas não são registradas; corrija a causa e execute novamente. MySQL faz commit implícito de DDL, portanto não há promessa de rollback de uma migration parcialmente executada.

## Backups

- `npm run bkp`: banco, uploads e source em ZIP com AES-256. Configure `BACKUP_PASSWORD` no ambiente: pelo menos 16 caracteres, com pelo menos 8 distintos; prefira uma senha aleatória de gerenciador de senhas. Guarde-a separadamente. Extraia com 7-Zip ou WinZip compatível com AES-256. Os nomes dos arquivos permanecem visíveis no ZIP.
- `npm run bkp:audit`: ZIP de código sem senha, para Codex, Strix e revisão. Inclui src, tests, public, font e os arquivos raiz de frontend/configuração. Exclui dumps, uploads, bancos, ambientes, logs e pastas de diagnóstico; não segue links simbólicos.
- `BACKUP_DIR` permite definir outro destino. Por padrão, os backups completo e de auditoria são gravados no Google Drive: primeiro `G:\Meu Drive\AppDella`, depois `C:\Users\Israel Silva\Meu Drive (israelsilvacontato@gmail.com)\AppDella`. Se o Drive não estiver disponível, o comando falha com uma mensagem clara; não salva silenciosamente em uma pasta local. O backup completo exige `mysqldump` no PATH. A senha MySQL fica em configuração temporária restrita, nunca nos argumentos do processo. Dump e configuração são removidos em `finally`, inclusive em falhas; ZIP incompleto também é removido.

## Escopo do reset

`POST /api/data/reset` exige `confirm: "RESETAR TUDO"`. Apaga clientes, encomendas e itens, pedidos online e itens, receitas e composição/disponibilidade, ingredientes, estoque e histórico de preços, produção, cardápios/seções/itens, cupons, transações/categorias financeiras, categorias de ingredientes, custos fixos/variáveis/mão de obra, notificações e conteúdo/interações da comunidade do usuário (incluindo dependências e respostas). As listas de compras desta versão são geradas a partir de receitas/estoque; não existe tabela persistida `shopping_list`.

Preserva conta/login, assinatura, privilégios administrativos, `store_settings` e `delivery_settings`. Retorna `counts` por tabela apenas após COMMIT. Qualquer DELETE obrigatório que falhe provoca ROLLBACK e HTTP 500. A exclusão de conta reutiliza a limpeza na mesma transação e também remove configurações e conta.

Configurações inválidas retornam HTTP 400 antes de persistir: valores monetários finitos não negativos, entrega/retirada booleanos com pelo menos um ativo, horários HH:MM, dias como “Segunda a Sexta” ou dias separados por vírgula (ex.: “Seg,Ter,Qua,Qui,Sex”), preparo inteiro não negativo em intervalo válido e métodos de pagamento booleanos.
