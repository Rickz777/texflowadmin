CREATE OR REPLACE FUNCTION public.edit_production_batch(p_batch_id uuid, p_data jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE w uuid; b public.production_batches; old_b jsonb; v_partner text; v_nf text; v_date date; v_rolls integer; v_weight numeric; v_final numeric; v_nfw numeric; v_fabric text;
BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
SELECT workspace_id INTO w FROM public.user_roles WHERE user_id=auth.uid() AND role='admin' LIMIT 1;
IF w IS NULL THEN RAISE EXCEPTION 'Apenas administradores alteram lotes'; END IF;
SELECT * INTO b FROM public.production_batches WHERE id=p_batch_id AND workspace_id=w FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Lote não encontrado'; END IF;
old_b:=to_jsonb(b);
v_partner:=coalesce(nullif(trim(p_data->>'partner'),''),b.partner);
v_nf:=coalesce(nullif(trim(p_data->>'nf'),''),b.nf);
v_date:=coalesce((p_data->>'date')::date,b.movement_date);
IF length(v_partner)>200 OR length(v_nf)>100 THEN RAISE EXCEPTION 'Texto muito longo'; END IF;
IF b.stage='Fio' THEN
  v_fabric:=coalesce(p_data->>'fabric',b.fabric);
  IF v_fabric NOT IN ('Fio de Algodão','Fio de Elastano','Fio de Poliéster') THEN RAISE EXCEPTION 'Tipo de fio inválido'; END IF;
  v_weight:=coalesce((p_data->>'weight')::numeric,b.input);
  IF v_weight<=0 OR v_weight>99999999999.999 THEN RAISE EXCEPTION 'Informe um peso válido'; END IF;
  IF v_weight<>b.input AND b.balance<>b.input THEN RAISE EXCEPTION 'Este fio já foi usado em uma remessa; o peso não pode ser alterado. Desfaça a remessa antes.'; END IF;
  IF v_fabric<>b.fabric AND b.balance<>b.input THEN RAISE EXCEPTION 'Este fio já foi usado em uma remessa; o tipo não pode ser alterado.'; END IF;
  UPDATE public.production_batches SET partner=v_partner,nf=v_nf,movement_date=v_date,fabric=v_fabric,input=v_weight,balance=CASE WHEN b.balance=b.input THEN v_weight ELSE b.balance END WHERE id=b.id;
ELSIF b.stage='Tecelagem' THEN
  UPDATE public.production_batches SET partner=v_partner,movement_date=v_date WHERE id=b.id;
ELSIF b.stage='Tinturaria' THEN
  v_rolls:=coalesce((p_data->>'rolls')::integer,b.rolls);
  IF v_rolls<=0 THEN RAISE EXCEPTION 'Informe um volume inteiro positivo'; END IF;
  UPDATE public.production_batches SET partner=v_partner,nf=v_nf,movement_date=v_date,rolls=v_rolls WHERE id=b.id;
ELSE
  v_rolls:=coalesce((p_data->>'rolls')::integer,b.rolls);
  v_final:=coalesce((p_data->>'finalWeight')::numeric,b.final);
  v_nfw:=coalesce((p_data->>'nfWeight')::numeric,b.nf_weight);
  IF v_rolls<=0 THEN RAISE EXCEPTION 'Informe um volume inteiro positivo'; END IF;
  IF v_final<=0 OR v_final>99999999999.999 OR v_nfw<0 OR v_nfw>99999999999.999 THEN RAISE EXCEPTION 'Informe um peso válido'; END IF;
  UPDATE public.production_batches SET nf=v_nf,movement_date=v_date,rolls=v_rolls,final=v_final,nf_weight=v_nfw WHERE id=b.id;
END IF;
INSERT INTO public.production_movements(workspace_id,batch_id,actor,action,nf,before_data,after_data)
SELECT w,b.id,auth.uid(),'edit',t.nf,old_b,to_jsonb(t) FROM public.production_batches t WHERE t.id=b.id;
END $$;
REVOKE ALL ON FUNCTION public.edit_production_batch(uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.edit_production_batch(uuid,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.undo_production_batch(p_batch_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE w uuid; b public.production_batches; it jsonb; m public.production_movements; p jsonb;
BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
SELECT workspace_id INTO w FROM public.user_roles WHERE user_id=auth.uid() AND role='admin' LIMIT 1;
IF w IS NULL THEN RAISE EXCEPTION 'Apenas administradores alteram lotes'; END IF;
SELECT * INTO b FROM public.production_batches WHERE id=p_batch_id AND workspace_id=w FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Lote não encontrado'; END IF;
IF b.stage='Fio' THEN
  IF b.balance<>b.input OR EXISTS (SELECT 1 FROM public.production_batches c WHERE c.workspace_id=w AND (c.parent_id=b.id OR c.yarn_mix @> jsonb_build_array(jsonb_build_object('batchId',b.id)))) THEN
    RAISE EXCEPTION 'Este fio já foi usado em uma remessa para a tecelagem. Desfaça a remessa antes de excluir.';
  END IF;
  DELETE FROM public.production_movements WHERE batch_id=b.id;
  DELETE FROM public.production_batches WHERE id=b.id;
ELSIF b.stage='Tecelagem' THEN
  IF jsonb_array_length(b.yarn_mix)>0 THEN
    FOR it IN SELECT * FROM jsonb_array_elements(b.yarn_mix) ORDER BY value->>'batchId' LOOP
      UPDATE public.production_batches SET balance=balance+(it->>'weight')::numeric WHERE id=(it->>'batchId')::uuid AND workspace_id=w AND stage='Fio';
    END LOOP;
  ELSIF b.parent_id IS NOT NULL THEN
    UPDATE public.production_batches SET balance=balance+b.input WHERE id=b.parent_id AND workspace_id=w AND stage='Fio';
  END IF;
  DELETE FROM public.production_movements WHERE batch_id=b.id;
  DELETE FROM public.production_batches WHERE id=b.id;
ELSE
  SELECT * INTO m FROM public.production_movements WHERE batch_id=b.id AND action IN ('dyeing','warehouse','weigh') AND before_data IS NOT NULL ORDER BY created_at DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Não há etapa anterior registrada para desfazer'; END IF;
  p:=m.before_data;
  UPDATE public.production_batches SET stage=p->>'stage',status=p->>'status',raw=(p->>'raw')::numeric,final=(p->>'final')::numeric,nf_weight=(p->>'nf_weight')::numeric,rolls=(p->>'rolls')::integer,fabric=p->>'fabric',partner=p->>'partner',color=p->>'color',nf=p->>'nf',movement_date=(p->>'movement_date')::date WHERE id=b.id;
  DELETE FROM public.production_movements WHERE batch_id=b.id AND (id=m.id OR (action='edit' AND created_at>m.created_at));
END IF;
END $$;
REVOKE ALL ON FUNCTION public.undo_production_batch(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.undo_production_batch(uuid) TO authenticated;