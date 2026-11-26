import { createFileRoute, redirect } from '@tanstack/react-router';
export const Route = createFileRoute('/fios')({ beforeLoad: () => { throw redirect({ to: '/tecelagem' }); } });
