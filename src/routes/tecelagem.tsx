import { createFileRoute } from '@tanstack/react-router';
import { StagePage } from '@/components/production/stage-page';
import { routeHead } from '@/components/production/shell';
export const Route = createFileRoute('/tecelagem')({ head: () => routeHead('Fios em Produção', 'Entrada de fio direto na tecelagem e acompanhamento da malha em produção.'), component: () => <StagePage stage="Tecelagem" title="Fios em Produção" subtitle="O fio entra direto na tecelagem; daqui o lote segue para a tinturaria."/> });
