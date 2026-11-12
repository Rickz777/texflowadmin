import { useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { AlignCenter, AlignLeft, AlignRight, Building2, ChevronRight, Crown, ImagePlus, Layers3, Trash2, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CompanyMark } from './shell';
import { claimPlatformOwner, createCompany, getTeamOverview, inviteMember, removeMember, setCompanyLogo, setCompanyLossLimit } from '@/lib/team.functions';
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
  const invite = useServerFn(inviteMember); const remove = useServerFn(removeMember); const saveLogo = useServerFn(setCompanyLogo); const saveLimit = useServerFn(setCompanyLossLimit);
  const [limit, setLimit] = useState(String(company.lossLimit).replace('.', ','));
  const [staged, setStaged] = useState('');
  const [stagedScale, setStagedScale] = useState<number | null>(null);
  const [stagedAlign, setStagedAlign] = useState<'left'|'center'|'right' | null>(null);
  const [logoMsg, setLogoMsg] = useState('');
  const preview = staged || company.logo;
  const previewScale = stagedScale ?? company.logoScale;
  const previewAlign = stagedAlign ?? company.logoAlign;
  const dirty = !!staged || stagedScale !== null || stagedAlign !== null;
  function clearStaged() { setStaged(''); setStagedScale(null); setStagedAlign(null); }
  async function submitLimit(e: FormEvent) { e.preventDefault(); const n = Number(limit.replace(',', '.')); await run(async () => { if (!Number.isFinite(n) || n <= 0 || n > 100) throw new Error('Informe uma tolerância entre 0,01% e 100%.'); await saveLimit({ data: { workspaceId: company.id, limit: n } }); }, 'Tolerância de quebra atualizada.'); }
  async function pickLogo(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) { setLogoMsg('Use uma imagem PNG, JPG, WEBP ou SVG.'); return; }
    if (file.size > 5_000_000) { setLogoMsg('A imagem deve ter até 5 MB.'); return; }
    try { setLogoMsg(''); setStaged(await shrinkLogo(file)); } catch { setLogoMsg('Não foi possível ler a imagem. Escolha outro arquivo.'); }
  }
  async function confirmLogo() { await run(async () => { await saveLogo({ data: { workspaceId: company.id, logo: preview, scale: previewScale, align: previewAlign } }); clearStaged(); }, 'Logotipo atualizado.'); }
  async function dropLogo() { clearStaged(); await run(() => saveLogo({ data: { workspaceId: company.id, logo: '', scale: 1, align: 'center' } }), 'Logotipo removido.'); }
  const [email, setEmail] = useState(''); const [role, setRole] = useState<'admin'|'viewer'>('viewer');
  async function submit(e: FormEvent) { e.preventDefault(); await run(() => invite({ data: { workspaceId: company.id, email, role } }), 'Membro adicionado.'); setEmail(''); }
  return <div className="mt-5 rounded-md border border-border p-4"><div className="flex flex-wrap items-center gap-3"><span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-md border border-border bg-muted">{company.logo ? <img src={company.logo} alt={`Logotipo ${company.name}`} className="h-full w-full object-contain"/> : <Building2 size={22} className="text-muted-foreground"/>}</span><h3 className="min-w-0 flex-1 truncate font-semibold">{company.name}</h3><span className="flex gap-2"><Button asChild size="sm" variant="outline" disabled={busy}><label className="cursor-pointer"><ImagePlus size={16}/>{company.logo ? 'Trocar logotipo' : 'Enviar logotipo'}<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={e => { void pickLogo(e.target.files?.[0]); e.target.value = ''; }}/></label></Button>{company.logo && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void dropLogo()}>Remover</Button>}</span></div>
    {logoMsg && <p role="alert" className="mt-3 text-xs font-medium text-destructive">{logoMsg}</p>}
    {preview && <LogoPreview logo={preview} name={company.name} staged={dirty} scale={previewScale} align={previewAlign} onScale={v => setStagedScale(v)} onAlign={v => setStagedAlign(v)}/>}
    {dirty && <div className="preview-actions"><Button size="sm" disabled={busy} onClick={() => void confirmLogo()}>Salvar logotipo</Button><Button size="sm" variant="outline" disabled={busy} onClick={clearStaged}>Cancelar</Button></div>}
    <form onSubmit={submitLimit} className="mt-4 flex flex-wrap items-end gap-3"><label className="field w-44">Tolerância de quebra (%)<Input required inputMode="decimal" value={limit} onChange={e => setLimit(e.target.value)}/></label><Button size="sm" variant="outline" disabled={busy}>Salvar tolerância</Button><p className="basis-full text-xs text-muted-foreground">Lotes com quebra acima desse valor aparecem em alerta.</p></form>
    <ul className="mt-3 divide-y divide-border">{company.members.map(m => <li key={m.email} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><span className="break-all">{m.email || 'Sem e-mail'}{m.me && ' (você)'}</span><span className="flex items-center gap-2"><span className="text-xs text-muted-foreground">{roleLabel(m.role)}{m.pending && ' · aguardando primeiro acesso'}</span>{!m.me && <Button size="icon" variant="ghost" aria-label={`Remover ${m.email}`} disabled={busy} onClick={() => void run(() => remove({ data: { workspaceId: company.id, email: m.email } }), 'Acesso removido.')}><Trash2 size={16}/></Button>}</span></li>)}</ul>
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[1fr_auto_auto] mt-4 items-end"><label className="field">E-mail do membro<Input required type="email" value={email} onChange={e => setEmail(e.target.value)}/></label><label className="field">Perfil<select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={role} onChange={e => setRole(e.target.value as 'admin'|'viewer')}><option value="viewer">Visualizador</option><option value="admin">Administrador</option></select></label><Button disabled={busy}><UserPlus size={16}/>Adicionar</Button></form>
  </div>;
}
function LogoPreview({ logo, name, staged, scale, align, onScale, onAlign }: { logo: string; name: string; staged: boolean; scale: number; align: 'left'|'center'|'right'; onScale: (v: number) => void; onAlign: (v: 'left'|'center'|'right') => void }) {
  const aligns = [{ v: 'left', label: 'Esquerda', icon: AlignLeft }, { v: 'center', label: 'Centro', icon: AlignCenter }, { v: 'right', label: 'Direita', icon: AlignRight }] as const;
  return <div className="logo-preview">
    <p className="logo-preview-title">{staged ? 'Prévia do logotipo — ajuste e confira antes de salvar' : 'Prévia do logotipo atual'}</p>
    <div className="logo-controls">
      <label className="field logo-scale-field">Tamanho do logotipo<span className="flex items-center gap-3"><input type="range" min={0.5} max={2} step={0.05} value={scale} onChange={e => onScale(Number(e.target.value))} className="flex-1" aria-label="Tamanho do logotipo"/><span className="w-12 text-right text-xs font-semibold tabular-nums">{Math.round(scale * 100)}%</span></span></label>
      <div className="field">Alinhamento na barra lateral<div className="flex gap-1" role="group" aria-label="Alinhamento do logotipo">{aligns.map(a => <Button key={a.v} type="button" size="sm" variant={align === a.v ? 'default' : 'outline'} aria-pressed={align === a.v} onClick={() => onAlign(a.v)}><a.icon size={15}/>{a.label}</Button>)}</div></div>
    </div>
    <div className="logo-preview-grid">
      <div className="preview-frame">
        <p className="preview-frame-label">Barra lateral</p>
        <div className="brand"><span className="brand-mark"><Layers3 size={20}/></span><span className="min-w-0 truncate">TexFlow</span><span className="brand-badge">Admin</span></div>
        <div className={`workspace align-${align}`}><div className="flex min-w-0 items-center gap-2 font-semibold"><CompanyMark logo={logo} name={name} size={28} scale={scale}/><span className="min-w-0 truncate" title={name}>{name}</span></div><p className="mt-2 text-[10px] text-muted-foreground">Estoque da sua malharia</p></div>
      </div>
      <div className="preview-frame">
        <p className="preview-frame-label">Topo da tela</p>
        <div className="breadcrumb min-w-0"><CompanyMark logo={logo} name={name} size={24} scale={scale}/><span className="min-w-0 max-w-48 truncate" title={name}>{name}</span><ChevronRight size={12}/><span className="font-semibold text-foreground">Visão geral</span></div>
      </div>
    </div>
    <p className="preview-note">Assim aparece para quem entrar nessa empresa.</p>
  </div>;
}

async function shrinkLogo(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('Não foi possível ler a imagem.')); i.src = url; });
    const scale = Math.min(1, 256 / Math.max(img.naturalWidth || 256, img.naturalHeight || 256));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round((img.naturalWidth || 256) * scale)); c.height = Math.max(1, Math.round((img.naturalHeight || 256) * scale));
    c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  } finally { URL.revokeObjectURL(url); }
}
