import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from '@/components/production/dashboard';
import { routeHead } from '@/components/production/shell';
export const Route = createFileRoute("/")({
  head: () => routeHead('Visão geral', 'Controle e rastreabilidade da cadeia produtiva têxtil, do fio ao estoque final de rolos.'),
  component: Dashboard,
});
