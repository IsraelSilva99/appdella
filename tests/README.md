# Testes de aceitação

Execute `npm run test:acceptance`. A suíte usa as credenciais de `.env.local` para criar um banco exclusivo `appdella_acceptance_<timestamp>_test`, importa somente as definições CREATE TABLE do snapshot `database.sql` e executa as migrations reais. Nunca importa os registros do snapshot, nem executa reset contra o banco da aplicação. O banco criado é removido em finally.

A credencial precisa de permissão de CREATE/DROP DATABASE e TRIGGER no banco de teste. Falta de infraestrutura resulta em FAIL e saída diferente de zero, sem ignorar testes. Para usar outro servidor, forneça uma cópia local da configuração destinada a testes.

Os 12 casos verificam schema antigo/migrations e registro, indisponibilidade/checkout, validações HTTP, email comercial, rollback por trigger de falha, limpeza de fixtures com dependências e preservação de outro usuário/conta/configurações, paginação e erro em produção. CAPTCHA é simulado localmente; não se enviam solicitações a serviços externos. O servidor HTTP de teste usa porta efêmera em 127.0.0.1 e não inicia o servidor principal nem o bot Telegram.


## Regressões v1.15.9

Os 12 casos anteriores foram preservados. A suíte agora inclui 20 casos: oito novos para configurações Mercado Pago, links avulsos e isolamento de clientes, além dos dois casos de schema ajustados. Antes de testar schema antigo, aplica todas as migrations e remove deliberadamente `online_orders.payment_status` somente no banco exclusivo de teste. Remove o registro da migration 1.15.6 somente nesse banco para executar novamente a migration apropriada e verificar a recuperação e o registro.

Mercado Pago usa respostas simuladas de `/users/me`; nenhum token é enviado ao serviço externo. Os testes verificam GET sem segredo, preservação com token ausente/nulo/vazio/espaços, rejeição sem alteração e troca válida criptografada. O reset inclui links A/B, counts, preservação de processed_payments e rollback por falha deliberada no DELETE dos links.
