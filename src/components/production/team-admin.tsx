import { useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Building2, Crown, Trash2, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { claimPlatformOwner, createCompany, getTeamOverview, inviteMember, removeMember } from '@/lib/team.functions';
import { useProduction } from './production-provider';
type Company = Awaited<ReturnType<typeof getTeamOverview>>['companies'][number];
const roleLabel = (r: string) => r === 'admin' ? 'Administrador' : 'Visualizador';
export function TeamAdmin() {
  const { user } = useProduction();
  const qc = useQueryClient();
  const load = useServerFn(getTeamOverview);
  const claim = useServerFn(claimPlatformOwner);
  const create = useServerFn(createCompany);
  const q = useQuery({ queryKey: ['team', user?.id], queryFn: () => load(), enabled: !!user });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<unknown>, ok: string) { setBusy(true); setMsg(''); try { await fn(); setMsg(ok); await qc.invalidateQueries({ queryKey: ['team'] }); await qc.invalidateQueries({ queryKey: ['production'] }); } catch (e) { setMsg(e instanceof Error ? e.message : 'Não foi possível concluir.'); } finally { setBusy(false); } }
  if (!user) return <section className="border-t border-border py-6"><p className="text-sm text-muted-foreground">Entre na sua conta para gerenciar empresas e equipes.</p><Button asChild className="mt-4"><Link to="/auth">Entrar</Link></Button></section>;
  if (q.isPending) return <p className="text-sm text-muted-foreground py-6">Carregando equipe…</p>;
  if (q.error || !q.data) return <p className="text-sm text-destructive py-6">Não foi possível carregar a equipe.</p>;
  const d = q.data;
  return <>
    {msg && <p role="status" className="text-sm font-medium mb-4">{msg}</p>}
    {!d.hasOwner && <section className="border-t border-border py-6"><h2 className="flex gap-2 items-center font-semibold text-sm"><Crown size={18}/>Responsável pela plataforma</h2><p className="text-xs text-muted-foreground mt-3">Ainda não há um responsável geral. Quem assumir agora poderá criar empresas e definir seus administradores. Só uma conta pode assumir.</p><Button className="mt-4" disabled={busy} onClick={() => void run(() => claim(), 'Você agora é o responsável pela plataforma.')}>Assumir como responsável</Button></section>}
    {d.isPlatformAdmin && <CreateCompany busy={busy} onCreate={(name, adminEmail) => run(() => create({ data: { name, adminEmail } }), 'Empresa criada. O administrador entra com esse e-mail.')}/>}
    <section className="border-t border-border py-6"><h2 className="flex gap-2 items-center font-semibold text-sm"><Building2 size={18}/>{d.isPlatformAdmin ? 'Empresas' : 'Minha equipe'}</h2>
      {d.companies.length === 0 ? <p className="text-xs text-muted-foreground mt-3">{d.isPlatformAdmin ? 'Nenhuma empresa cadastrada.' : 'Você ainda não administra nenhuma empresa. Peça ao administrador para cadastrar seu e-mail.'}</p> : d.companies.map(c => <CompanyCard key={c.id} company={c} busy={busy} run={run}/>)}
    </section>
  </>;
}
function CreateCompany({ busy, onCreate }: { busy: boolean; onCreate: (n: string, e: string) => Promise<void> }) {
  const [name, setName] = useState(''); const [email, setEmail] = useState('');
  async function submit(e: FormEvent) { e.preventDefault(); await onCreate(name, email); setName(''); setEmail(''); }
  return <section className="border-t border-border py-6"><h2 className="flex gap-2 items-center font-semibold text-sm"><Crown size={18}/>Nova empresa</h2><form onSubmit={submit} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] mt-4 items-end"><label className="field">Nome da empresa<Input required minLength={2} value={name} onChange={e => setName(e.target.value)}/></label><label className="field">E-mail do administrador<Input required type="email" value={email} onChange={e => setEmail(e.target.value)}/></label><Button disabled={busy}>Criar empresa</Button></form></section>;
}
function CompanyCard({ company, busy, run }: { company: Company; busy: boolean; run: (fn: () => Promise<unknown>, ok: string) => Promise<void> }) {
  const invite = useServerFn(inviteMember); const remove = useServerFn(removeMember);
  const [email, setEmail] = useState(''); const [role, setRole] = useState<'admin'|'viewer'>('viewer');
  async function submit(e: FormEvent) { e.preventDefault(); await run(() => invite({ data: { workspaceId: company.id, email, role } }), 'Membro adicionado.'); setEmail(''); }
  return <div className="mt-5 rounded-md border border-border p-4"><h3 className="font-semibold">{company.name}</h3>
    <ul className="mt-3 divide-y divide-border">{company.members.map(m => <li key={m.email} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><span className="break-all">{m.email || 'Sem e-mail'}{m.me && ' (você)'}</span><span className="flex items-center gap-2"><span className="text-xs text-muted-foreground">{roleLabel(m.role)}{m.pending && ' · aguardando primeiro acesso'}</span>{!m.me && <Button size="icon" variant="ghost" aria-label={`Remover ${m.email}`} disabled={busy} onClick={() => void run(() => remove({ data: { workspaceId: company.id, email: m.email } }), 'Acesso removido.')}><Trash2 size={16}/></Button>}</span></li>)}</ul>
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[1fr_auto_auto] mt-4 items-end"><label className="field">E-mail do membro<Input required type="email" value={email} onChange={e => setEmail(e.target.value)}/></label><label className="field">Perfil<select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={role} onChange={e => setRole(e.target.value as 'admin'|'viewer')}><option value="viewer">Visualizador</option><option value="admin">Administrador</option></select></label><Button disabled={busy}><UserPlus size={16}/>Adicionar</Button></form>
  </div>;
}
