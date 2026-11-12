CREATE OR REPLACE FUNCTION public.receive_yarn_entries(p_items jsonb, p_partner text, p_nf text, p_date date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE w uuid; it jsonb; amount numeric; new_id uuid; fab text;
BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
SELECT workspace_id INTO w FROM public.user_roles WHERE user_id=auth.uid() AND role='admin' LIMIT 1;
IF w IS NULL THEN RAISE EXCEPTION 'Apenas administradores movimentam estoque'; END IF;
IF coalesce(trim(p_nf),'')='' THEN RAISE EXCEPTION 'Informe a nota fiscal'; END IF;
IF coalesce(trim(p_partner),'')='' THEN RAISE EXCEPTION 'Informe o fornecedor'; END IF;
IF jsonb_typeof(p_items)<>'array' OR jsonb_array_length(p_items)=0 OR jsonb_array_length(p_items)>50 THEN RAISE EXCEPTION 'Informe ao menos um fio'; END IF;
FOR it IN SELECT * FROM jsonb_array_elements(p_items) LOOP
  amount:=(it->>'weight')::numeric; fab:=it->>'fabric';
  IF amount IS NULL OR amount<=0 OR amount>99999999999.999 THEN RAISE EXCEPTION 'Informe um peso válido'; END IF;
  IF fab NOT IN ('Fio de Algodão','Fio de Elastano','Fio de Poliéster') THEN RAISE EXCEPTION 'Tipo de fio inválido'; END IF;
  INSERT INTO public.production_batches(workspace_id,code,fabric,partner,stage,status,input,balance,nf,movement_date)
  VALUES(w,'LT-'||substr(gen_random_uuid()::text,1,8),fab,trim(p_partner),'Fio','Saldo disponível',amount,amount,trim(p_nf),coalesce(p_date,CURRENT_DATE)) RETURNING id INTO new_id;
  INSERT INTO public.production_movements(workspace_id,batch_id,actor,action,nf,before_data,after_data)
  SELECT w,new_id,auth.uid(),'entry',trim(p_nf),NULL,to_jsonb(t) FROM public.production_batches t WHERE t.id=new_id;
END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.receive_yarn_entries(jsonb,text,text,date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.receive_yarn_entries(jsonb,text,text,date) TO authenticated;