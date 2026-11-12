import { createFileRoute } from '@tanstack/react-router';
import { Download, FileCode2 } from 'lucide-react';
import { Shell, PageHeading, routeHead } from '@/components/production/shell';
import { Button } from '@/components/ui/button';
import schema from '../../docs/schema.sql?raw';
import architecture from '../../docs/arquitetura.md?raw';
import calculation from '../lib/production.ts?raw';
export const Route = createFileRoute('/arquitetura')({ head: () => routeHead('Documentação técnica', 'Diagrama de entidades, modelagem PostgreSQL, arquitetura e cálculo TypeScript do MVP têxtil.'), component: Architecture });
function download(content: string, name: string) { const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url); }
function Architecture() { return <Shell title="Documentação técnica"><PageHeading title="Arquitetura do MVP" subtitle="Modelagem da cadeia produtiva, regras de domínio e organização das telas."/><div className="flex flex-wrap gap-3 mb-8"><Button variant="outline" onClick={() => download(schema, 'trama-schema.sql')}><Download/>Schema SQL</Button><Button variant="outline" onClick={() => download(architecture, 'trama-arquitetura.md')}><Download/>Arquitetura e ERD</Button><Button variant="outline" onClick={() => download(calculation, 'production.ts')}><FileCode2/>Cálculo TypeScript</Button></div><div className="tech-content"><h2>Diagrama de entidades</h2><pre>{`Organizations ──< UserRoles >── Users
      │                          │
      ├──< Materials             └──< MovementAudit
      │        │
      │        └──< YarnStock
      │                │
      │                └──< WeavingOrders
      │                          │
      │                          └──< DyeingOrders
      │                                    │
      │                                    └──< DyeingReturns
      │                                              │
      └──< MovementAudit                             └── FabricStockRolls`}</pre><h2>Arquitetura recomendada</h2><p>React 19 e TanStack Start · TypeScript · Tailwind CSS v4 e shadcn/ui · PostgreSQL e autenticação via Lovable Cloud · TanStack Query · Zod · Vitest e Playwright.</p><h2>Isolamento e permissões</h2><p>Cada empresa possui seus próprios lotes. Chaves estrangeiras compostas preservam o isolamento. Os papéis ficam separados dos perfis: administradores movimentam o estoque; visualizadores apenas consultam. A auditoria é escrita pela operação, nunca pelo usuário diretamente.</p><h2>Retornos parciais e estoque</h2><p>Um lote de fio pode originar diversas remessas. Cada remessa pode retornar em partes para tinturaria e barracão. O saldo deve ser protegido por transações e a quebra definitiva só calculada ao encerrar a ordem, agregando todos os retornos.</p><h2>Schema PostgreSQL</h2><p className="text-muted-foreground mb-4">Proposta histórica não aplicada. O Cloud utiliza um schema operacional próprio com saldos, etapas e histórico transacionais.</p><details><summary className="cursor-pointer font-semibold">Consultar SQL completo</summary><pre className="mt-4">{schema}</pre></details><h2>Próxima etapa operacional</h2><p>Login, perfil e transferências transacionais estão implementados. A validação completa com conta autenticada aguarda o primeiro cadastro. Gestão compartilhada de usuários e retornos parciais de uma ordem ficam para a próxima etapa.</p><p className="mt-7 text-muted-foreground text-xs">Trama é um nome sugerido. Todos os dados apresentados são fictícios.</p></div></Shell>; }