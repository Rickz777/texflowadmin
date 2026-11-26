import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
export const listProduction = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await context.supabase.rpc('initialize_production_workspace');
  const [batches, movements, profile, roles, workspaces] = await Promise.all([
    context.supabase.from('production_batches').select('*').order('created_at', { ascending: false }).limit(1000),
    context.supabase.from('production_movements').select('id,batch_id,action,nf,created_at,before_data,after_data').order('created_at').limit(1000),
    context.supabase.from('profiles').select('display_name,avatar_url').eq('id', context.userId).maybeSingle(),
    context.supabase.from('user_roles').select('role,workspace_id').eq('user_id',context.userId),
    context.supabase.from('production_workspaces').select('id,name,logo,logo_scale,logo_align,loss_limit'),
  ]);
  if (batches.error || movements.error || profile.error || roles.error) throw new Error('Não foi possível consultar o estoque. Tente novamente.');
  return { batches: batches.data ?? [], movements: movements.data ?? [], profile: profile.data, roles: roles.data ?? [], ...(() => { const r = roles.data?.slice().sort((a,b) => Number(b.role==='admin')-Number(a.role==='admin'))[0]; const w = workspaces.data?.find(x => x.id === r?.workspace_id); return { companyName: w?.name ?? '', companyLogo: w?.logo ?? '', companyLogoScale: Number(w?.logo_scale ?? 1), companyLogoAlign: (w?.logo_align ?? 'center') as 'left'|'center'|'right', lossLimit: Number(w?.loss_limit ?? 4) }; })() };
});
const movementSchema = z.object({ action: z.enum(['entry','weaving','dyeing','warehouse','weigh']), batchId: z.string().uuid().nullable(), values: z.object({ weight: z.number().positive().max(99999999999.999), finalWeight: z.number().positive().max(99999999999.999).optional(), rolls: z.number().int().positive().optional(), ribRolls: z.number().int().min(0).max(100000).optional(), ribKg: z.number().min(0).max(99999999999.999).optional(), nf: z.string().trim().min(1).max(100), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), partner: z.string().trim().max(200).optional(), fabric: z.preprocess(v => typeof v === 'string' && !v.trim() ? undefined : v, z.string().trim().min(2).max(80).optional()) }) });
export const saveProductionMovement = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => movementSchema.parse(input)).handler(async ({ data, context }) => {
  const { error: initError } = await context.supabase.rpc('initialize_production_workspace');
  if (initError) throw new Error('Não foi possível preparar seu estoque.');
  const { data: id, error } = await context.supabase.rpc('move_production_batch_rib',{p_action:data.action,p_batch_id:data.batchId ?? '00000000-0000-0000-0000-000000000000',p_data:data.values});
  if (error) throw new Error(error.message.includes('invalid input syntax') ? 'Verifique os valores informados.' : error.message);
  return { id };
});
const mixSchema = z.object({ items: z.array(z.object({ key: z.string().uuid(), weight: z.number().positive().max(99999999999.999) })).min(1).max(20), partner: z.string().trim().min(1).max(200), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), fabric: z.string().trim().min(2).max(80) });
export const sendYarnMixToWeaving = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => mixSchema.parse(input)).handler(async ({ data, context }) => {
  const { data: id, error } = await context.supabase.rpc('send_yarn_mix_to_weaving', { p_items: data.items.map(i => ({ batchId: i.key, weight: i.weight })), p_partner: data.partner, p_date: data.date, p_fabric: data.fabric });
  if (error) throw new Error(error.message.includes('invalid input syntax') ? 'Verifique os valores informados.' : error.message);
  return { id };
});

const entriesSchema = z.object({ items: z.array(z.object({ fabric: z.string().trim().min(2).max(80), weight: z.number().positive().max(99999999999.999) })).min(1).max(50), partner: z.string().trim().min(1).max(200), nf: z.string().trim().min(1).max(100), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
export const receiveYarnEntries = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => entriesSchema.parse(input)).handler(async ({ data, context }) => {
  const { error: initError } = await context.supabase.rpc('initialize_production_workspace');
  if (initError) throw new Error('Não foi possível preparar seu estoque.');
  const { error } = await context.supabase.rpc('receive_yarn_entries', { p_items: data.items, p_partner: data.partner, p_nf: data.nf, p_date: data.date });
  if (error) throw new Error(error.message.includes('invalid input syntax') ? 'Verifique os valores informados.' : error.message);
  return { ok: true };
});

const directSchema = entriesSchema.extend({ items: entriesSchema.shape.items.max(20), supplier: z.string().trim().min(1).max(200), fabric: z.string().trim().min(2).max(80) });
export const receiveYarnIntoWeaving = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => directSchema.parse(input)).handler(async ({ data, context }) => {
  const { error: initError } = await context.supabase.rpc('initialize_production_workspace');
  if (initError) throw new Error('Não foi possível preparar seu estoque.');
  const { error } = await context.supabase.rpc('receive_yarn_into_weaving', { p_items: data.items, p_supplier: data.supplier, p_nf: data.nf, p_date: data.date, p_partner: data.partner, p_fabric: data.fabric });
  if (error) throw new Error(error.message.includes('invalid input syntax') ? 'Verifique os valores informados.' : error.message);
  return { ok: true };
});

const editSchema = z.object({ batchId: z.string().uuid(), values: z.object({ partner: z.string().trim().min(1).max(200).optional(), nf: z.string().trim().min(1).max(100).optional(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), fabric: z.string().trim().min(2).max(80).optional(), weight: z.number().positive().max(99999999999.999).optional(), rolls: z.number().int().positive().optional(), finalWeight: z.number().positive().max(99999999999.999).optional(), nfWeight: z.number().min(0).max(99999999999.999).optional() }) });
export const editProductionBatch = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => editSchema.parse(input)).handler(async ({ data, context }) => {
  const { error } = await context.supabase.rpc('edit_production_batch', { p_batch_id: data.batchId, p_data: data.values });
  if (error) throw new Error(error.message.includes('invalid input syntax') ? 'Verifique os valores informados.' : error.message);
  return { ok: true };
});
export const undoProductionBatch = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => z.object({ batchId: z.string().uuid() }).parse(input)).handler(async ({ data, context }) => {
  const { error } = await context.supabase.rpc('undo_production_batch', { p_batch_id: data.batchId });
  if (error) throw new Error(error.message);
  return { ok: true };
});

export const reverseCutDispatch = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => z.object({ movementId: z.string().uuid() }).parse(input)).handler(async ({ data, context }) => {
  const { data: weight, error } = await context.supabase.rpc('reverse_cut_dispatch', { p_movement_id: data.movementId });
  if (error) throw new Error(error.message);
  return { weight: Number(weight) };
});

const cutSchema = z.object({ batchId: z.string().uuid(), rolls: z.number().int().min(0).max(100000), ribRolls: z.number().int().min(0).max(100000).default(0), cut: z.string().trim().min(1).max(200), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
export const dispatchRollsToCut = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => cutSchema.parse(input)).handler(async ({ data, context }) => {
  const { data: weight, error } = await context.supabase.rpc('dispatch_rolls_with_rib', { p_batch_id: data.batchId, p_rolls: data.rolls, p_rib_rolls: data.ribRolls, p_cut: data.cut, p_date: data.date });
  if (error) throw new Error(error.message);
  return { weight: Number(weight) };
});
