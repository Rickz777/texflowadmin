import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message.includes('invalid input') ? 'Verifique os dados informados.' : e.message); };
export const getTeamOverview = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const sb = context.supabase;
  fail((await sb.rpc('initialize_production_workspace')).error);
  const [platform, owner, roles] = await Promise.all([sb.rpc('is_platform_admin'), sb.rpc('platform_has_owner'), sb.from('user_roles').select('workspace_id,role').eq('user_id', context.userId)]);
  fail(platform.error); fail(owner.error); fail(roles.error);
  const isPlatformAdmin = !!platform.data;
  const adminOf = (roles.data ?? []).filter(r => r.role === 'admin').map(r => r.workspace_id);
  const ids = isPlatformAdmin ? null : adminOf;
  let wq = sb.from('production_workspaces').select('id,name,logo,logo_scale,logo_align,loss_limit').order('name');
  if (ids) wq = wq.in('id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']);
  const workspaces = await wq; fail(workspaces.error);
  const wsIds = (workspaces.data ?? []).map(w => w.id);
  const [members, invites] = await Promise.all([
    sb.from('user_roles').select('workspace_id,role,email,user_id').in('workspace_id', wsIds.length ? wsIds : ['00000000-0000-0000-0000-000000000000']),
    sb.from('workspace_invites').select('workspace_id,role,email').in('workspace_id', wsIds.length ? wsIds : ['00000000-0000-0000-0000-000000000000']),
  ]);
  fail(members.error); fail(invites.error);
  return { isPlatformAdmin, hasOwner: !!owner.data, me: context.userId, companies: (workspaces.data ?? []).map(w => ({ id: w.id, name: w.name, logo: w.logo ?? '', logoScale: Number(w.logo_scale ?? 1), logoAlign: (w.logo_align ?? 'center') as 'left'|'center'|'right', lossLimit: Number(w.loss_limit ?? 4), members: (members.data ?? []).filter(m => m.workspace_id === w.id).map(m => ({ email: m.email, role: m.role, pending: false, me: m.user_id === context.userId })).concat((invites.data ?? []).filter(i => i.workspace_id === w.id).map(i => ({ email: i.email, role: i.role, pending: true, me: false }))) })) };
});
export const claimPlatformOwner = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => { fail((await context.supabase.rpc('claim_platform_owner')).error); return { ok: true }; });
const email = z.string().trim().toLowerCase().email().max(254);
export const createCompany = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(i => z.object({ name: z.string().trim().min(2).max(120), adminEmail: email }).parse(i)).handler(async ({ data, context }) => { fail((await context.supabase.rpc('create_company', { p_name: data.name, p_admin_email: data.adminEmail })).error); return { ok: true }; });
export const inviteMember = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(i => z.object({ workspaceId: z.string().uuid(), email, role: z.enum(['admin','viewer']) }).parse(i)).handler(async ({ data, context }) => { fail((await context.supabase.rpc('invite_workspace_member', { p_workspace: data.workspaceId, p_email: data.email, p_role: data.role })).error); return { ok: true }; });
export const removeMember = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(i => z.object({ workspaceId: z.string().uuid(), email }).parse(i)).handler(async ({ data, context }) => { fail((await context.supabase.rpc('remove_workspace_member', { p_workspace: data.workspaceId, p_email: data.email })).error); return { ok: true }; });

export const setCompanyLogo = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(i => z.object({ workspaceId: z.string().uuid(), logo: z.string().max(400000).regex(/^(data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+)?$/), scale: z.number().min(0.5).max(2), align: z.enum(['left','center','right']) }).parse(i)).handler(async ({ data, context }) => { fail((await context.supabase.rpc('set_company_logo', { p_workspace: data.workspaceId, p_logo: data.logo, p_scale: data.scale, p_align: data.align })).error); return { ok: true }; });

export const setCompanyLossLimit = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(i => z.object({ workspaceId: z.string().uuid(), limit: z.number().positive().max(100) }).parse(i)).handler(async ({ data, context }) => { fail((await context.supabase.rpc('set_company_loss_limit', { p_workspace: data.workspaceId, p_limit: data.limit })).error); return { ok: true }; });
