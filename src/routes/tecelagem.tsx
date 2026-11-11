import { createFileRoute } from '@tanstack/react-router';
import { StagePage } from '@/components/production/stage-page';
import { routeHead } from '@/components/production/shell';
export const Route = createFileRoute('/tecelagem')({ head: () => routeHead('Tecelagem', 'Acompanhamento de remessas de fio e retorno da malha crua.'), component: () => <StagePage stage="Tecelagem" title="Tecelagem" subtitle="Acompanhe a transformação do fio em malha crua."/> });