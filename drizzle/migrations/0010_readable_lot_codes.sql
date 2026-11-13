CREATE OR REPLACE FUNCTION public.set_readable_lot_code()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE base text; pre text; n int := 1; candidate text;
BEGIN
pre := CASE NEW.fabric
  WHEN 'Fio de Algodão' THEN 'AL' WHEN 'Algodão fio 26' THEN 'AL' WHEN 'Algodão fio 30' THEN 'AL'
  WHEN 'Fio de Elastano' THEN 'EL' WHEN 'Fio de Poliéster' THEN 'PO' WHEN 'Mistura de fios' THEN 'MX'
  WHEN 'Suedine' THEN 'SU' WHEN 'Moletom' THEN 'ML' WHEN 'Peruana' THEN 'PR' ELSE 'XX' END;
base := 'LT-' || to_char(coalesce(NEW.movement_date, CURRENT_DATE), 'YYYY-MM-DD') || '-' || pre;
PERFORM pg_advisory_xact_lock(hashtext(NEW.workspace_id::text || base));
candidate := base;
WHILE EXISTS (SELECT 1 FROM public.production_batches WHERE workspace_id = NEW.workspace_id AND code = candidate) LOOP
  n := n + 1; candidate := base || '-' || n;
END LOOP;
NEW.code := candidate;
RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.set_readable_lot_code() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS production_batches_readable_code ON public.production_batches;
CREATE TRIGGER production_batches_readable_code BEFORE INSERT ON public.production_batches FOR EACH ROW EXECUTE FUNCTION public.set_readable_lot_code();