ALTER TABLE public.production_batches ADD COLUMN rib_rolls integer NOT NULL DEFAULT 0, ADD COLUMN rib_kg numeric(14,3) NOT NULL DEFAULT 0, ADD COLUMN rib_dispatched_rolls integer NOT NULL DEFAULT 0, ADD COLUMN rib_dispatched_kg numeric(14,3) NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.move_production_batch_rib(p_action text, p_batch_id uuid, p_data jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE id uuid; rr int := coalesce((p_data->>'ribRolls')::int,0); rk numeric := coalesce((p_data->>'ribKg')::numeric,0); fin numeric;
BEGIN
IF rr<0 OR rk<0 OR (rr>0)<>(rk>0) THEN RAISE EXCEPTION 'Informe rolos e kg da ribana.'; END IF;
IF (rr>0) AND p_action<>'warehouse' THEN RAISE EXCEPTION 'Ribana só é registrada no recebimento do barracão.'; END IF;
id := public.move_production_batch(p_action,p_batch_id,p_data);
IF rr>0 THEN
  SELECT final INTO fin FROM public.production_batches WHERE production_batches.id=p_batch_id;
  IF rk>=fin THEN RAISE EXCEPTION 'O peso da ribana deve ser menor que o peso total.'; END IF;
  UPDATE public.production_batches SET rib_rolls=rr, rib_kg=round(rk,3) WHERE production_batches.id=p_batch_id;
END IF;
RETURN id;
END $$;
REVOKE ALL ON FUNCTION public.move_production_batch_rib(text,uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.move_production_batch_rib(text,uuid,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.dispatch_rolls_with_rib(p_batch_id uuid, p_rolls integer, p_rib_rolls integer, p_cut text, p_date date)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE b public.production_batches; mr int; mk numeric; rr int; rk numeric; a numeric := 0; ra numeric := 0; before jsonb;
BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
SELECT * INTO b FROM public.production_batches WHERE id=p_batch_id FOR UPDATE;
IF b.id IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND workspace_id=b.workspace_id AND role='admin') THEN RAISE EXCEPTION 'Apenas administradores movimentam estoque'; END IF;
IF b.stage<>'Estoque final' OR b.status<>'Disponível no Estoque' THEN RAISE EXCEPTION 'Este lote não está disponível no estoque.'; END IF;
IF coalesce(trim(p_cut),'')='' OR length(p_cut)>200 THEN RAISE EXCEPTION 'Informe o corte de destino.'; END IF;
IF p_date IS NULL OR p_date<b.movement_date THEN RAISE EXCEPTION 'A data não pode anteceder a entrada no estoque.'; END IF;
p_rolls:=coalesce(p_rolls,0); p_rib_rolls:=coalesce(p_rib_rolls,0);
mr:=b.rolls-b.dispatched_rolls; rr:=b.rib_rolls-b.rib_dispatched_rolls;
rk:=b.rib_kg-b.rib_dispatched_kg; mk:=(b.final-b.dispatched_kg)-rk;
IF p_rolls<0 OR p_rib_rolls<0 OR p_rolls+p_rib_rolls=0 THEN RAISE EXCEPTION 'Informe a quantidade de rolos.'; END IF;
IF p_rolls>mr THEN RAISE EXCEPTION 'Restam apenas % rolos de malha neste lote.', mr; END IF;
IF p_rib_rolls>rr THEN RAISE EXCEPTION 'Restam apenas % rolos de ribana neste lote.', rr; END IF;
IF p_rolls>0 THEN a:=CASE WHEN p_rolls=mr THEN mk ELSE round(mk*p_rolls/mr,3) END; END IF;
IF p_rib_rolls>0 THEN ra:=CASE WHEN p_rib_rolls=rr THEN rk ELSE round(rk*p_rib_rolls/rr,3) END; END IF;
before:=to_jsonb(b);
UPDATE public.production_batches SET dispatched_rolls=dispatched_rolls+p_rolls, dispatched_kg=dispatched_kg+a+ra, rib_dispatched_rolls=rib_dispatched_rolls+p_rib_rolls, rib_dispatched_kg=rib_dispatched_kg+ra WHERE id=b.id;
INSERT INTO public.production_movements(workspace_id,batch_id,actor,action,nf,before_data,after_data)
VALUES(b.workspace_id,b.id,auth.uid(),'cut',trim(p_cut),before,jsonb_build_object('rolls',p_rolls,'ribRolls',p_rib_rolls,'weight',a+ra,'dispatched_kg',b.dispatched_kg+a+ra,'cut',trim(p_cut),'date',p_date));
RETURN a+ra;
END $$;
REVOKE ALL ON FUNCTION public.dispatch_rolls_with_rib(uuid,integer,integer,text,date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dispatch_rolls_with_rib(uuid,integer,integer,text,date) TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_dispatched_batch() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
IF TG_OP='DELETE' THEN
  IF OLD.dispatched_rolls>0 OR OLD.rib_dispatched_rolls>0 THEN RAISE EXCEPTION 'Este lote já teve rolos baixados para corte e não pode ser excluído.'; END IF;
  RETURN OLD;
END IF;
IF (OLD.dispatched_rolls>0 OR OLD.rib_dispatched_rolls>0) AND (NEW.stage<>OLD.stage OR NEW.final<>OLD.final OR NEW.rolls<>OLD.rolls OR NEW.rib_rolls<>OLD.rib_rolls OR NEW.rib_kg<>OLD.rib_kg) THEN
  RAISE EXCEPTION 'Este lote já teve rolos baixados para corte; peso, rolos e etapa não podem mudar.';
END IF;
RETURN NEW;
END $$;