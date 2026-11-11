import { createFileRoute } from '@tanstack/react-router';
import { StagePage } from '@/components/production/stage-page';
import { routeHead } from '@/components/production/shell';
export const Route = createFileRoute('/fios')({ head: () => routeHead('Estoque de fio', 'Matéria-prima, fornecedores, notas fiscais e saldo de fio por lote.'), component: () => <StagePage stage="Fio" title="Estoque de fio" subtitle="Matéria-prima recebida e disponível para iniciar a produção."/> });