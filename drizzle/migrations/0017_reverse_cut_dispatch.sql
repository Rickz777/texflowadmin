CREATE OR REPLACE FUNCTION public.reverse_cut_dispatch(p_movement_id uuid)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE m public.production_movements; b public.production_batches; pr int; prr int; ra numeric := 0; w numeric; bd jsonb; avail_rr int; avail_rk numeric;
BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
SELECT * INTO m FROM public.production_movements WHERE id=p_movement_id;
IF m.id IS NULL OR m.action<>'cut' THEN RAISE EXCEPTION 'Saída para corte não encontrada.'; END IF;
SELECT * INTO b FROM public.production_batches WHERE id=m.batch_id FOR UPDATE;
IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND workspace_id=b.workspace_id AND role='admin') THEN RAISE EXCEPTION 'Apenas administradores podem estornar'; END IF;
IF EXISTS (SELECT 1 FROM public.production_movements WHERE action='cut_undo' AND after_data->>'reverses'=m.id::text) THEN RAISE EXCEPTION 'Esta saída já foi estornada.'; END IF;
bd := m.before_data;
pr := coalesce((m.after_data->>'rolls')::int,0); prr := coalesce((m.after_data->>'ribRolls')::int,0);
w := round(coalesce((m.after_data->'dispatched_kg')::numeric,0) - coalesce((bd->>'dispatched_kg')::numeric,0),3);
IF prr>0 THEN
  avail_rr := coalesce((bd->>'rib_rolls')::int,0)-coalesce((bd->>'rib_dispatched_rolls')::int,0);
  avail_rk := coalesce((bd->>'rib_kg')::numeric,0)-coalesce((bd->>'rib_dispatched_kg')::numeric,0);
  ra := CASE WHEN prr=avail_rr THEN avail_rk ELSE round(avail_rk*prr/avail_rr,3) END;
END IF;
IF pr>b.dispatched_rolls OR prr>b.rib_dispatched_rolls OR w>b.dispatched_kg THEN RAISE EXCEPTION 'Não foi possível estornar: saldo inconsistente.'; END IF;
UPDATE public.production_batches SET dispatched_rolls=dispatched_rolls-pr, dispatched_kg=greatest(dispatched_kg-w,0), rib_dispatched_rolls=rib_dispatched_rolls-prr, rib_dispatched_kg=greatest(rib_dispatched_kg-ra,0) WHERE id=b.id;
INSERT INTO public.production_movements(workspace_id,batch_id,actor,action,nf,before_data,after_data)
VALUES(b.workspace_id,b.id,auth.uid(),'cut_undo',m.nf,to_jsonb(b),jsonb_build_object('reverses',m.id,'rolls',pr,'ribRolls',prr,'weight',w));
RETURN w;
END $$;
REVOKE ALL ON FUNCTION public.reverse_cut_dispatch(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reverse_cut_dispatch(uuid) TO authenticated;