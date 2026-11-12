import { createFileRoute } from '@tanstack/react-router';
import { AuthPanel } from '@/components/production/auth-panel';
import { routeHead } from '@/components/production/shell';
export const Route = createFileRoute('/auth')({ head: () => routeHead('Minha conta','Acesso seguro, cadastro e perfil da sua malharia.'), component: AuthPanel });