import { createFileRoute } from '@tanstack/react-router';
import { HistoryPage } from '@/components/production/history-page';
import { routeHead } from '@/components/production/shell';
export const Route = createFileRoute('/historico')({ head: () => routeHead('Histórico de movimentações', 'Linha do tempo de entradas, envios, ajustes e saídas de cada fio e lote.'), component: HistoryPage });
