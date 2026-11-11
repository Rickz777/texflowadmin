import { createFileRoute } from '@tanstack/react-router';
import { LossPage } from '@/components/production/loss-page';
import { routeHead } from '@/components/production/shell';
export const Route = createFileRoute('/relatorios')({ head: () => routeHead('Quebra e rendimento', 'Simule perdas na tecelagem e beneficiamento com alertas de rendimento.'), component: LossPage });