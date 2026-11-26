import { createContext, useContext, useEffect, useState, type Context as ReactContext, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { listProduction, saveProductionMovement, sendYarnMixToWeaving, receiveYarnEntries, receiveYarnIntoWeaving, editProductionBatch, undoProductionBatch, dispatchRollsToCut, reverseCutDispatch } from '@/lib/production.functions';
import { movementKg } from '@/lib/history';
import { demoBatches, lotCode, type Batch } from '@/lib/production';
import { dispatchRolls, editBatch, undoBatch, type EditData, sendYarnMix, transitionBatch, validateMovement, validateYarnMix, type YarnMixItem, type ProductionBatch, type MovementAction, type MovementData } from '@/lib/movements';
const initialDemo: ProductionBatch[] = demoBatches.map(b => ({ ...b, key: b.id, balance: b.stage === 'Fio' ? b.input : 0, nfWeight: 0, status: b.stage === 'Fio' ? 'Saldo disponível' : b.stage === 'Tecelagem' ? 'Em Produção' : b.stage === 'Tinturaria' ? 'Em Tingimento' : 'Disponível no Estoque', history: [] }));
type ProductionContext = { batches: ProductionBatch[]; user: User | null; name: string; company: string; logo: string; logoScale: number; logoAlign: 'left'|'center'|'right'; lossLimit: number; loading: boolean; error: string; canMove: boolean; sendMix: (items: YarnMixItem[], partner: string, date: string, fabric: string) => Promise<void>; receiveEntries: (items: { fabric: string; weight: number }[], partner: string, nf: string, date: string) => Promise<void>; receiveIntoWeaving: (items: { fabric: string; weight: number }[], supplier: string, nf: string, date: string, partner: string, fabric: string) => Promise<void>; edit: (batch: ProductionBatch, values: EditData) => Promise<void>; undo: (batch: ProductionBatch) => Promise<void>; dispatch: (batch: ProductionBatch, rolls: number, cut: string, date: string, ribRolls?: number) => Promise<void>; reverseCut: (movementId: string) => Promise<void>; save: (action: MovementAction, batch: ProductionBatch | null, values: MovementData) => Promise<void>; signOut: () => Promise<void>; refresh: () => void };
// Keep one context object across hot reloads; a re-created context leaves pages outside the mounted provider.
const contextStore = globalThis as typeof globalThis & { __productionContext?: ReactContext<ProductionContext | null> };
const Context = contextStore.__productionContext ??= createContext<ProductionContext | null>(null);
export function ProductionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [demo, setDemo] = useState(initialDemo);
  const [ready, setReady] = useState(false);
  const queryClient = useQueryClient();
  const fetchProduction = useServerFn(listProduction);
  const saveMovement = useServerFn(saveProductionMovement);
  const saveMix = useServerFn(sendYarnMixToWeaving);
  const saveEntries = useServerFn(receiveYarnEntries);
  const saveDirect = useServerFn(receiveYarnIntoWeaving);
  const saveEdit = useServerFn(editProductionBatch);
  const saveUndo = useServerFn(undoProductionBatch);
  async function edit(batch: ProductionBatch, values: EditData) {
    editBatch(batches, batch.key, values);
    if (user) { await saveEdit({ data: { batchId: batch.key, values: values as never } }); await queryClient.invalidateQueries({ queryKey: ['production'] }); }
    else setDemo(current => editBatch(current, batch.key, values));
  }
  const saveCut = useServerFn(dispatchRollsToCut);
  async function dispatch(batch: ProductionBatch, rolls: number, cut: string, date: string, ribRolls = 0) {
    dispatchRolls(batches, batch.key, rolls, cut, date, ribRolls);
    if (user) { await saveCut({ data: { batchId: batch.key, rolls, ribRolls, cut, date } }); await queryClient.invalidateQueries({ queryKey: ['production'] }); }
    else setDemo(current => dispatchRolls(current, batch.key, rolls, cut, date, ribRolls));
  }
  const saveReverse = useServerFn(reverseCutDispatch);
  async function reverseCut(movementId: string) {
    if (!user) throw new Error('O estorno só está disponível com acesso à empresa.');
    await saveReverse({ data: { movementId } }); await queryClient.invalidateQueries({ queryKey: ['production'] });
  }
  async function undo(batch: ProductionBatch) {
    if (user) { await saveUndo({ data: { batchId: batch.key } }); await queryClient.invalidateQueries({ queryKey: ['production'] }); }
    else { undoBatch(batches, batch.key); setDemo(current => undoBatch(current, batch.key)); }
  }
  useEffect(() => {
    let alive = true;
    const updateUser = () => { void supabase.auth.getUser().then(({ data }) => { if (alive) { setUser(data.user); setReady(true); } }); };
    updateUser();
    const { data } = supabase.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT') { setUser(null); queryClient.clear(); }
      if (event === 'SIGNED_IN' || event === 'USER_UPDATED') { updateUser(); void queryClient.invalidateQueries({ queryKey: ['production'] }); }
    });
    return () => { alive = false; data.subscription.unsubscribe(); };
  }, [queryClient]);
  const query = useQuery({ queryKey: ['production', user?.id], queryFn: () => fetchProduction(), enabled: ready && !!user, staleTime: 0 });
  const batches: ProductionBatch[] = user ? (query.data?.batches ?? []).map(b => ({ ...b, key: b.id, id: b.code, fabric: b.fabric, stage: b.stage as Batch['stage'], nfWeight: b.nf_weight, dispatchedRolls: b.dispatched_rolls, dispatchedKg: Number(b.dispatched_kg), ribRolls: b.rib_rolls, ribKg: Number(b.rib_kg), ribDispatchedRolls: b.rib_dispatched_rolls, ribDispatchedKg: Number(b.rib_dispatched_kg), date: b.movement_date.split('-').reverse().join('/'), mix: (Array.isArray(b.yarn_mix) ? b.yarn_mix as { batchId: string; weight: number }[] : []).map(i => ({ key: i.batchId, weight: Number(i.weight) })), history: (query.data?.movements ?? []).filter(m => m.batch_id === b.id).map(m => ({ id: m.id, reverses: (m.after_data as Record<string, unknown> | null)?.['reverses'] as string | undefined, action: m.action, nf: m.nf, rolls: Number((m.after_data as Record<string, unknown> | null)?.['rolls'] ?? 0) || undefined, ribRolls: Number((m.after_data as Record<string, unknown> | null)?.['ribRolls'] ?? 0) || undefined, date: m.created_at.slice(0,10), at: m.created_at, kg: movementKg(m.action, m.before_data as Record<string, unknown> | null, m.after_data as Record<string, unknown>) })) })) : demo;
  async function save(action: MovementAction, batch: ProductionBatch | null, values: MovementData) {
    validateMovement(action, batch, values);
    if (user) {
      await saveMovement({ data: { action, batchId: batch?.key ?? null, values } });
      await queryClient.invalidateQueries({ queryKey: ['production'] });
    } else {
      const id = crypto.randomUUID();
      setDemo(current => {
        if (action === 'entry') return [{ key: id, id: lotCode(values.fabric ?? 'Fio de Algodão', values.date, current.map(c => c.id)), fabric: values.fabric ?? 'Fio de Algodão', partner: values.partner ?? '', stage: 'Fio', status: 'Saldo disponível', input: values.weight, balance: values.weight, raw: 0, final: 0, nfWeight: 0, rolls: 0, color: 'Não informado', nf: values.nf, date: values.date.split('-').reverse().join('/'), history: [{ action, nf: values.nf, date: values.date }] }, ...current];
        const source = current.find(b => b.key === batch?.key);
        if (!source) throw new Error('Lote não encontrado.');
        validateMovement(action, source, values);
        if (action === 'weaving') return [{ ...source, key: id, id: `${source.id}-${id.slice(0,4)}`, input: values.weight, balance: 0, raw: 0, final: 0, nfWeight: 0, rolls: 0, partner: values.partner ?? '', stage: 'Tecelagem', status: 'Em Produção', nf: values.nf, date: values.date.split('-').reverse().join('/'), history: [...source.history, { action, nf: values.nf, date: values.date }] }, ...current.map(b => b.key === source.key ? { ...b, balance: Math.round((b.balance-values.weight)*1000)/1000 } : b)];
        return current.map(b => b.key === source.key ? transitionBatch(b, action, values) : b);
      });
    }
  }
  async function sendMix(items: YarnMixItem[], partner: string, date: string, fabric: string) {
    validateYarnMix(batches, items, partner, date);
    if (user) { await saveMix({ data: { items, partner, date, fabric } }); await queryClient.invalidateQueries({ queryKey: ['production'] }); }
    else setDemo(current => sendYarnMix(current, items, partner, date, crypto.randomUUID(), fabric));
  }
  async function receiveEntries(items: { fabric: string; weight: number }[], partner: string, nf: string, date: string) {
    if (!items.length) throw new Error('Adicione ao menos um fio.');
    for (const i of items) validateMovement('entry', null, { weight: i.weight, partner, nf, date, fabric: i.fabric });
    if (user) { await saveEntries({ data: { items, partner, nf, date } }); await queryClient.invalidateQueries({ queryKey: ['production'] }); }
    else setDemo(current => { const used = current.map(c => c.id); return [...items.map(i => { const id = crypto.randomUUID(); const code = lotCode(i.fabric, date, used); used.push(code); return { key: id, id: code, fabric: i.fabric, partner: partner.trim(), stage: 'Fio' as const, status: 'Saldo disponível', input: i.weight, balance: i.weight, raw: 0, final: 0, nfWeight: 0, rolls: 0, color: 'Não informado', nf: nf.trim(), date: date.split('-').reverse().join('/'), history: [{ action: 'entry' as const, nf, date }] } as ProductionBatch; }), ...current]; });
  }
  async function receiveIntoWeaving(items: { fabric: string; weight: number }[], supplier: string, nf: string, date: string, partner: string, fabric: string) {
    if (!items.length) throw new Error('Adicione ao menos um fio.');
    if (!supplier.trim()) throw new Error('Informe o fornecedor do fio.');
    if (!partner.trim()) throw new Error('Informe a tecelagem.');
    if (fabric.trim().length < 2) throw new Error('Informe o tecido.');
    for (const i of items) validateMovement('entry', null, { weight: i.weight, partner: supplier, nf, date, fabric: i.fabric });
    if (user) { await saveDirect({ data: { items, supplier, nf, date, partner, fabric } }); await queryClient.invalidateQueries({ queryKey: ['production'] }); }
    else setDemo(current => { const used = current.map(c => c.id); const yarns = items.map(i => { const id = crypto.randomUUID(); const code = lotCode(i.fabric, date, used); used.push(code); return { key: id, id: code, fabric: i.fabric, partner: supplier.trim(), stage: 'Fio' as const, status: 'Entrada direta', input: i.weight, balance: i.weight, raw: 0, final: 0, nfWeight: 0, rolls: 0, color: 'Não informado', nf: nf.trim(), date: date.split('-').reverse().join('/'), history: [{ action: 'entry' as const, nf, date }] } as ProductionBatch; }); return sendYarnMix([...yarns, ...current], yarns.map(y => ({ key: y.key, weight: y.input })), partner, date, crypto.randomUUID(), fabric); });
  }
  async function signOut() { await queryClient.cancelQueries(); queryClient.clear(); await supabase.auth.signOut(); setUser(null); setDemo(initialDemo); }
  return <Context.Provider value={{ batches, user, company: user ? (query.data?.companyName || 'Sem empresa vinculada') : 'Malharia modelo', logo: user ? (query.data?.companyLogo ?? '') : '', logoScale: user ? (query.data?.companyLogoScale ?? 1) : 1, logoAlign: user ? (query.data?.companyLogoAlign ?? 'center') : 'center', lossLimit: user ? (query.data?.lossLimit ?? 4) : 4, name: query.data?.profile?.display_name || user?.user_metadata?.['display_name'] || user?.email || 'Malharia modelo', loading: !ready || (!!user && query.isPending), error: query.error ? 'Não foi possível carregar o estoque.' : '', canMove: !user || !!query.data?.roles.some(r => r.role === 'admin'), save, edit, undo, dispatch, reverseCut, sendMix, receiveEntries, receiveIntoWeaving, signOut, refresh: () => { void query.refetch(); } }}>{children}</Context.Provider>;
}
export function useProduction() { const value = useContext(Context); if (!value) throw new Error('ProductionProvider ausente'); return value; }