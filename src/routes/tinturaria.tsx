import { createFileRoute } from '@tanstack/react-router';
import { StagePage } from '@/components/production/stage-page';
import { routeHead } from '@/components/production/shell';
export const Route = createFileRoute('/tinturaria')({ head: () => routeHead('Tinturaria', 'Beneficiamento, parceiros, cores e retorno de malha acabada.'), component: () => <StagePage stage="Tinturaria" title="Tinturaria" subtitle="Do beneficiamento à liberação dos lotes acabados."/> });