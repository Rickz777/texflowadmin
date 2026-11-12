# Trama — especificação inicial do MVP

## Entrega e limites
Modelagem SQL, ERD, arquitetura, função de cálculo com testes e protótipo navegável.
Os parceiros, NFs, lotes e a série histórica da simulação são fictícios.
Lovable Cloud agora mantém perfis, estoques isolados e movimentações autenticadas.
Sem login, as alterações são simulações apenas em memória e se perdem ao recarregar.
Novas contas começam com estoque vazio; cada conta pode abrir sua própria malharia.
Remessas parciais de fio criam lotes filhos; retornos subsequentes encerram o lote inteiro.
Os retornos da tinturaria ficam pendentes e só integram o saldo após pesagem física.
As operações bloqueiam a origem, validam papel/etapa e gravam histórico de NFs na mesma transação.
O schema SQL abaixo permanece uma proposta histórica não aplicada; o schema operacional
está nas migrações do Cloud. Gestão compartilhada de usuários e retornos parciais por ordem
permanecem fora desta implementação.
O nome Trama é uma sugestão de marca, não foi fornecido pelo solicitante.

## Stack recomendada
- React 19 + TanStack Start / Router: rotas e execução full-stack já adotadas neste projeto.
- TypeScript: regras de domínio, validação e interface tipadas.
- Tailwind CSS v4 + shadcn/ui: sistema visual e controles acessíveis.
- Lovable Cloud: PostgreSQL, autenticação gerenciada e armazenamento de NFs.
- TanStack Query: cache e carregamento de consultas; Zod: validação de entradas.
- Vitest: regras de quebra, saldo e permissões; Playwright: fluxos completos.
- SQL versionado e cliente gerado do Cloud: evita adicionar Prisma e sua dependência de runtime.

## Diagrama de entidades
```mermaid
erDiagram
  ORGANIZATIONS ||--o{ USER_ROLES : possui
  USERS ||--o{ USER_ROLES : participa
  ORGANIZATIONS ||--o{ MATERIALS : cadastra
  MATERIALS ||--o{ YARN_STOCK : recebe
  YARN_STOCK ||--o{ WEAVING_ORDERS : envia
  WEAVING_ORDERS ||--o{ DYEING_ORDERS : retorna_e_remete
  DYEING_ORDERS ||--o{ DYEING_RETURNS : beneficia
  DYEING_RETURNS ||--o| FABRIC_STOCK_ROLLS : pesa_no_barracao
  ORGANIZATIONS ||--o{ MOVEMENT_AUDIT : registra
  USERS ||--o{ MOVEMENT_AUDIT : executa
```
`Users` referencia o usuário do provedor de autenticação, sem senhas próprias.
`UserRoles` separa privilégios do perfil. Todos os dados industriais carregam
`organization_id`; FKs compostas impedem relações entre empresas.

## NF e cadeia produtiva
1. Entrada de fio: material, peso, NF, fornecedor, data e lote.
2. Remessa para tecelagem: lote de origem, kg, NF, parceiro e data.
3. Retorno tecido / envio à tinturaria: NFs de retorno e remessa, rolos, kg crus,
   tipo de malha, tinturaria e data. A mesma NF pode ser informada nos dois campos
   quando ela documentar ambas as operações; não presumir equivalência.
4. Retorno da tinturaria: NF, rolos, kg, cor, artigo e data de liberação.
5. Recebimento físico: NF, tipo de malha, rolos, peso de balança e data.

Números de NF são texto para preservar zeros. Não são únicos globalmente: emissor,
série e chave de acesso de 44 dígitos podem ser adicionados para validação fiscal
posterior. Uma NF pode documentar vários artigos. O MVP não emite NF-e.

## Consistência e transações a implementar
- Saldo de fio = entrada menos remessas não canceladas. Nunca armazenar dois saldos.
- Cada remessa deve bloquear a linha de origem (`SELECT ... FOR UPDATE`), recalcular
  saldo e recusar peso maior que o disponível na mesma transação.
- Retornos parciais: agregar todos os retornos da ordem. Só calcular quebra definitiva
  após o encerramento; não atribuir o peso inicial inteiro a cada retorno parcial.
- Usar NUMERIC(14,3) no banco, sem arredondar cálculos intermediários.
- Peso maior no retorno não deve ser silenciosamente descartado: umidade e acabamento
  podem alterar massa; sinalizar divergência e exigir justificativa quando aplicável.
- Validar ordem de datas, etapa anterior, volume retornado e recebimento duplicado.
- Contagem agregada de rolos por lote atende ao MVP; rastreamento individual com etiqueta
  exige entidade filha própria. Saídas comerciais de rolos não estão neste escopo.
- Trigger transacional registra ator autenticado, NF, valores anteriores/novos e motivo.
  Usuários não escrevem, editam ou apagam a auditoria diretamente.
- Correções e cancelamentos do admin devem preservar rastreabilidade, registrar motivo
  e impedir exclusões com dependentes ativos. O DDL é uma proposta; essas funções,
  triggers e testes ainda devem ser implementados antes de operação real.

## Acesso
- Admin: movimentações, cadastros, parâmetros, correções e cancelamentos auditados;
  gestão de usuários e recuperação de senha por convite/link seguro do provedor.
- Visualizador: somente SELECT de dados de sua empresa. Sem INSERT/UPDATE/DELETE.
- Papéis validados no servidor e protegidos por RLS, não por esconder botões.
- Primeiro admin provisionado por operação confiável. Nenhum usuário se promove.
- Gestão de usuários via função protegida: confirmar papel com cliente autenticado
  antes de usar cliente privilegiado. Impedir remover o último admin da empresa.
- SQL propõe tabelas, privilégios e RLS. Não aplica credenciais ou autenticação.

## Fórmulas
Quebra tecelagem (kg) = fio enviado − malha crua.
Quebra tecelagem (%) = quebra tecelagem ÷ fio enviado × 100.
Quebra beneficiamento (kg) = malha crua − balança final.
Quebra beneficiamento (%) = quebra beneficiamento ÷ malha crua × 100.
Quebra total (kg) = fio enviado − balança final.
Quebra total (%) = quebra total ÷ fio enviado × 100.
Rendimento (%) = balança final ÷ fio enviado × 100.
Alerta: perda estritamente maior que o limite configurável, referência 4%.
A função TypeScript `calculateLoss` está incluída como entrega separada.

## Rotas e wireframe
- `/`: visão geral, saldos, fluxo, produção, alertas e movimentações recentes.
- `/fios`: saldo por material e histórico de lotes; entrada e remessa na próxima etapa.
- `/tecelagem`: envios ativos e retorno de malha crua para tinturaria.
- `/tinturaria`: acompanhamento e retorno de lotes beneficiados.
- `/rolos`: saldo em kg e rolos, filtros por malha, lote/cor, detalhe e NF.
- `/relatorios`: simulador de quebra e rendimento com limite de alerta.
- `/admin`: especificação de usuários, papéis, parâmetros e auditoria.
- `/arquitetura`: ERD, SQL, arquitetura e função TypeScript para download.

```text
┌ Navegação ──────┬ Barra: empresa / etapa / alertas ──────────────┐
│ Visão geral    │ Título da tela                     Ação / CSV │
│ Estoque de fio │ Indicadores: saldo | produção | rolos | perda │
│ Tecelagem      │ Fio → Tecelagem → Tinturaria → Barracão        │
│ Tinturaria     │ Produção por mês                Alertas      │
│ Rolos          │ Busca / filtros                              │
│ Rendimento     │ Tabela de lotes / NFs / peso / status         │
│ Administração  │ Paginação / detalhes de rastreabilidade      │
└────────────────┴──────────────────────────────────────────────┘
```

## Evolução para MVP operacional
1. Ativar Cloud, aplicar schema revisado, funções de saldo e triggers de auditoria.
2. Implementar login, recuperação, multiempresa e administração segura.
3. Implementar entrada, remessa, retornos parciais e pesagem em transações.
4. Testar saldo concorrente, NFs obrigatórias, isolamento, permissões e perdas.
5. Validar fluxos autenticados reais antes de publicar para operação industrial.
