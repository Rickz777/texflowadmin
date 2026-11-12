ALTER TABLE public.production_batches ADD COLUMN dispatched_rolls integer NOT NULL DEFAULT 0, ADD COLUMN dispatched_kg numeric(14,3) NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.guard_dispatched_batch() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
IF TG_OP='DELETE' THEN
  IF OLD.dispatched_rolls>0 THEN RAISE EXCEPTION 'Este lote já teve rolos baixados para corte e não pode ser excluído.'; END IF;
  RETURN OLD;
END IF;
IF OLD.dispatched_rolls>0 AND (NEW.stage<>OLD.stage OR NEW.final<>OLD.final OR NEW.rolls<>OLD.rolls) THEN
  RAISE EXCEPTION 'Este lote já teve rolos baixados para corte; peso, rolos e etapa não podem mudar.';
END IF;
RETURN NEW;
END $$;
CREATE TRIGGER guard_dispatched_batch BEFORE UPDATE OR DELETE ON public.production_batches FOR EACH ROW EXECUTE FUNCTION public.guard_dispatched_batch();

CREATE OR REPLACE FUNCTION public.dispatch_rolls_to_cut(p_batch_id uuid, p_rolls integer, p_cut text, p_date date)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE b public.production_batches; left_rolls int; left_kg numeric; amount numeric; before jsonb;
BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
SELECT * INTO b FROM public.production_batches WHERE id=p_batch_id FOR UPDATE;
IF b.id IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND workspace_id=b.workspace_id AND role='admin') THEN RAISE EXCEPTION 'Apenas administradores movimentam estoque'; END IF;
IF b.stage<>'Estoque final' OR b.status<>'Disponível no Estoque' THEN RAISE EXCEPTION 'Este lote não está disponível no estoque.'; END IF;
IF coalesce(trim(p_cut),'')='' OR length(p_cut)>200 THEN RAISE EXCEPTION 'Informe o corte de destino.'; END IF;
IF p_date IS NULL OR p_date<b.movement_date THEN RAISE EXCEPTION 'A data não pode anteceder a entrada no estoque.'; END IF;
left_rolls:=b.rolls-b.dispatched_rolls; left_kg:=b.final-b.dispatched_kg;
IF p_rolls IS NULL OR p_rolls<=0 OR p_rolls>left_rolls THEN RAISE EXCEPTION 'Restam apenas % rolos neste lote.', left_rolls; END IF;
amount:=CASE WHEN p_rolls=left_rolls THEN left_kg ELSE round(left_kg*p_rolls/left_rolls,3) END;
before:=to_jsonb(b);
UPDATE public.production_batches SET dispatched_rolls=dispatched_rolls+p_rolls, dispatched_kg=dispatched_kg+amount WHERE id=b.id;
INSERT INTO public.production_movements(workspace_id,batch_id,actor,action,nf,before_data,after_data)
VALUES(b.workspace_id,b.id,auth.uid(),'cut',trim(p_cut),before,jsonb_build_object('rolls',p_rolls,'weight',amount,'cut',trim(p_cut),'date',p_date));
RETURN amount;
END $$;
REVOKE ALL ON FUNCTION public.dispatch_rolls_to_cut(uuid,integer,text,date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dispatch_rolls_to_cut(uuid,integer,text,date) TO authenticated;