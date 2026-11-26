CREATE OR REPLACE FUNCTION public.receive_yarn_into_weaving(p_items jsonb, p_supplier text, p_nf text, p_date date, p_partner text, p_fabric text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE w uuid; it jsonb; amount numeric; fab text; new_id uuid; total numeric := 0; mix jsonb := '[]'::jsonb; result_id uuid; c text;
BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
SELECT workspace_id INTO w FROM public.user_roles WHERE user_id=auth.uid() AND role='admin' LIMIT 1;
IF w IS NULL THEN RAISE EXCEPTION 'Apenas administradores movimentam estoque'; END IF;
IF coalesce(trim(p_nf),'')='' THEN RAISE EXCEPTION 'Informe a nota fiscal'; END IF;
IF coalesce(trim(p_supplier),'')='' THEN RAISE EXCEPTION 'Informe o fornecedor do fio'; END IF;
IF coalesce(trim(p_partner),'')='' THEN RAISE EXCEPTION 'Informe a tecelagem'; END IF;
IF p_fabric IS NULL OR length(trim(p_fabric)) NOT BETWEEN 2 AND 80 THEN RAISE EXCEPTION 'Informe o tecido (2 a 80 letras)'; END IF;
IF p_date IS NULL THEN RAISE EXCEPTION 'Informe a data'; END IF;
IF jsonb_typeof(p_items)<>'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'Adicione de 1 a 20 fios'; END IF;
FOR it IN SELECT * FROM jsonb_array_elements(p_items) LOOP
  amount:=(it->>'weight')::numeric; fab:=trim(it->>'fabric');
  IF amount IS NULL OR amount<=0 OR amount>99999999999.999 THEN RAISE EXCEPTION 'Informe um peso válido'; END IF;
  IF fab IS NULL OR length(fab)<2 OR length(fab)>80 THEN RAISE EXCEPTION 'Informe o nome do fio (2 a 80 letras)'; END IF;
  INSERT INTO public.production_batches(workspace_id,code,fabric,partner,stage,status,input,balance,nf,movement_date)
  VALUES(w,'LT-'||substr(gen_random_uuid()::text,1,8),fab,trim(p_supplier),'Fio','Entrada direta',amount,0,trim(p_nf),p_date) RETURNING id, code INTO new_id, c;
  INSERT INTO public.production_movements(workspace_id,batch_id,actor,action,nf,before_data,after_data)
  SELECT w,new_id,auth.uid(),'entry',trim(p_nf),NULL,to_jsonb(t) FROM public.production_batches t WHERE t.id=new_id;
  total:=total+amount;
  mix:=mix||jsonb_build_object('batchId',new_id,'code',c,'yarn',fab,'nf',trim(p_nf),'weight',amount);
END LOOP;
INSERT INTO public.production_batches(workspace_id,code,fabric,partner,stage,status,input,nf,movement_date,yarn_mix)
VALUES(w,'TC',trim(p_fabric),trim(p_partner),'Tecelagem','Em Produção',total,trim(p_nf),p_date,mix) RETURNING id INTO result_id;
INSERT INTO public.production_movements(workspace_id,batch_id,actor,action,nf,before_data,after_data)
SELECT w,result_id,auth.uid(),'weaving',t.nf,mix,to_jsonb(t) FROM public.production_batches t WHERE t.id=result_id;
RETURN result_id; END $$;
REVOKE ALL ON FUNCTION public.receive_yarn_into_weaving(jsonb,text,text,date,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.receive_yarn_into_weaving(jsonb,text,text,date,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.undo_production_batch(p_batch_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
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
      UPDATE public.production_batches SET balance=balance+(it->>'weight')::numeric WHERE id=(it->>'batchId')::uuid AND workspace_id=w AND stage='Fio' AND status<>'Entrada direta';
    END LOOP;
  ELSIF b.parent_id IS NOT NULL THEN
    UPDATE public.production_batches SET balance=balance+b.input WHERE id=b.parent_id AND workspace_id=w AND stage='Fio';
  END IF;
  DELETE FROM public.production_movements WHERE batch_id=b.id;
  DELETE FROM public.production_batches WHERE id=b.id;
  DELETE FROM public.production_movements WHERE batch_id IN (SELECT id FROM public.production_batches WHERE workspace_id=w AND stage='Fio' AND status='Entrada direta' AND id IN (SELECT (x->>'batchId')::uuid FROM jsonb_array_elements(b.yarn_mix) x));
  DELETE FROM public.production_batches WHERE workspace_id=w AND stage='Fio' AND status='Entrada direta' AND id IN (SELECT (x->>'batchId')::uuid FROM jsonb_array_elements(b.yarn_mix) x);
ELSE
  SELECT * INTO m FROM public.production_movements WHERE batch_id=b.id AND action IN ('dyeing','warehouse','weigh') AND before_data IS NOT NULL ORDER BY created_at DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Não há etapa anterior registrada para desfazer'; END IF;
  p:=m.before_data;
  UPDATE public.production_batches SET stage=p->>'stage',status=p->>'status',raw=(p->>'raw')::numeric,final=(p->>'final')::numeric,nf_weight=(p->>'nf_weight')::numeric,rolls=(p->>'rolls')::integer,fabric=p->>'fabric',partner=p->>'partner',color=p->>'color',nf=p->>'nf',movement_date=(p->>'movement_date')::date WHERE id=b.id;
  DELETE FROM public.production_movements WHERE batch_id=b.id AND (id=m.id OR (action='edit' AND created_at>m.created_at));
END IF;
END $function$;