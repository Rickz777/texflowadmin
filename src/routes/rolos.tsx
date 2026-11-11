import { createFileRoute } from '@tanstack/react-router';
import { StagePage } from '@/components/production/stage-page';
import { routeHead } from '@/components/production/shell';
export const Route = createFileRoute('/rolos')({ head: () => routeHead('Estoque de rolos', 'Estoque final no barracão, saldo em kg, volume de rolos e perda aferida.'), component: () => <StagePage stage="Estoque final" title="Estoque de rolos" subtitle="Malha acabada, pesada e disponível no barracão."/> });