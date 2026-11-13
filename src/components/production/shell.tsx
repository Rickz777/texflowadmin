import { Link } from '@tanstack/react-router';
import { Activity, Bell, Boxes, ChevronRight, History, Menu, Droplets, Factory, LayoutDashboard, Layers3, Settings2, ShieldCheck } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { useProduction } from './production-provider';
import { Button } from '@/components/ui/button';
const navigation = [
  { to: '/', label: 'Visão geral', icon: LayoutDashboard },
  { to: '/fios', label: 'Estoque de fio', icon: Boxes },
  { to: '/tecelagem', label: 'Tecelagem', icon: Factory },
  { to: '/tinturaria', label: 'Tinturaria', icon: Droplets },
  { to: '/rolos', label: 'Estoque de rolos', icon: Layers3 },
  { to: '/relatorios', label: 'Quebra e rendimento', icon: Activity },
  { to: '/historico', label: 'Histórico', icon: History },
] as const;
function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const { user, company, logo, logoScale, logoAlign } = useProduction();
  return <div onClick={e => { if ((e.target as HTMLElement).closest('a')) onNavigate?.(); }} className="contents">      <Link to="/" className="brand"><span className="brand-mark"><Layers3 size={20}/></span><span className="min-w-0 truncate">TexFlow</span><span className="brand-badge">Admin</span></Link>      <p className="nav-label">Gestão da produção</p>      <nav aria-label="Navegação principal">{navigation.map(({ to, label, icon: Icon }) => <Link key={to} to={to} activeOptions={{ exact: true }} className="nav-link" activeProps={{ className: 'nav-link active' }}><Icon/>{label}</Link>)}</nav>      <p className="nav-label">Organização</p>      <nav aria-label="Organização"><Link to="/admin" className="nav-link" activeProps={{ className: 'nav-link active' }}><Settings2/>Administração</Link></nav>      <div className="sidebar-bottom"><div className={`workspace align-${logoAlign}`}><div className="flex min-w-0 items-center gap-2 font-semibold"><CompanyMark logo={logo} name={company} size={28} scale={logoScale}/><span className="min-w-0 truncate" title={company}>{company}</span></div><p className="mt-2 text-[10px] text-muted-foreground">{user ? 'Estoque da sua malharia' : 'Ambiente de simulação'}</p></div><div className="demo-note px-3"><ShieldCheck size={13}/> {user ? 'Acesso seguro' : 'Simulação · sem gravação'}</div></div></div>;
}
export function Shell({ title, children }: { title: string; children: ReactNode }) {
  const { user, name, company, logo, logoScale, loading, error, refresh } = useProduction();
  const [open, setOpen] = useState(false);
  return <div className="app-layout">
    <aside className="app-sidebar"><SidebarBody/></aside>
    <div className="min-w-0"><header className="topbar"><div className="breadcrumb min-w-0"><Sheet open={open} onOpenChange={setOpen}><SheetTrigger asChild><Button variant="outline" size="icon" className="mobile-menu-btn shrink-0" aria-label="Abrir menu"><Menu size={20}/></Button></SheetTrigger><SheetContent side="left" className="mobile-drawer w-72 p-5"><SheetTitle className="sr-only">Menu</SheetTitle><SidebarBody onNavigate={() => setOpen(false)}/></SheetContent></Sheet><CompanyMark logo={logo} name={company} size={24} scale={logoScale}/><span className="min-w-0 max-w-48 truncate" title={company}>{company}</span><ChevronRight size={12}/><span className="font-semibold text-foreground">{title}</span></div><div className="flex items-center gap-5"><span className="demo-note"><span className="h-1.5 w-1.5 rounded-full bg-success"/>{user ? 'Cloud conectado' : 'Simulação'}</span><Button variant="ghost" size="icon" asChild title="Alertas de produção"><Link to="/relatorios"><Bell size={18}/></Link></Button><span className="h-6 border-l border-border"/><div className="flex items-center gap-10"><div className="user-name text-xs"><strong className="block text-[11px] max-w-40 truncate">{name}</strong><span className="text-[10px] text-muted-foreground">{user ? 'Conta conectada' : 'Dados de exemplo'}</span></div><Button asChild variant="outline" size="sm"><Link to="/auth">{user ? 'Minha conta' : 'Entrar'}</Link></Button></div></div></header><main className="page-content">{loading && <p className="text-sm text-muted-foreground mb-4">Carregando estoque…</p>}{error && <div role="alert" className="mb-4 text-destructive">{error}<Button variant="link" onClick={refresh}>Tentar novamente</Button></div>}{children}</main></div>
  </div>;
}
export function PageHeading({ title, subtitle, children }: { title: string; subtitle: string; children?: ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1><p className="page-subtitle">{subtitle}</p></div><div className="flex flex-wrap items-center gap-2">{children}</div></div>;
}
export function routeHead(title: string, description: string) { return { meta: [{ title: `${title} | TexFlow Admin` }, { name: 'description', content: description }, { property: 'og:title', content: `${title} | TexFlow Admin` }, { property: 'og:description', content: description }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }; }
export function exportCsv(rows: Record<string, string | number>[], name: string) {
  const firstRow = rows[0];
  if (!firstRow) return;
  const keys = Object.keys(firstRow);
  const escape = (v: unknown) => `"${String(v).replaceAll('"', '""')}"`;
  const csv = '\uFEFF' + [keys.map(escape).join(';'), ...rows.map(row => keys.map(key => escape(row[key])).join(';'))].join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a'); link.href = url; link.download = name; link.click(); URL.revokeObjectURL(url);
}export function CompanyMark({ logo, name, size, scale = 1 }: { logo: string; name: string; size: number; scale?: number }) {
  const s = Math.round(size * Math.min(2, Math.max(0.5, scale)));
  return logo ? <img src={logo} alt={`Logotipo ${name}`} width={s} height={s} className="shrink-0 rounded object-contain bg-card" style={{ width: s, height: s }}/> : <Factory size={16} className="shrink-0"/>;
}
