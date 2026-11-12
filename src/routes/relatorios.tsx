import { createFileRoute } from '@tanstack/react-router';
import { LossPage } from '@/components/production/loss-page';
import { routeHead } from '@/components/production/shell';
export const Route = createFileRoute('/relatorios')({ head: () => routeHead('Quebra e rendimento', 'Compare o fio enviado à tecelagem com o peso aferido no barracão e veja a quebra final.'), component: LossPage });