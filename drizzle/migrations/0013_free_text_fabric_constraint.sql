ALTER TABLE public.production_batches DROP CONSTRAINT IF EXISTS production_batches_fabric_check;
ALTER TABLE public.production_batches DROP CONSTRAINT IF EXISTS production_batches_yarn_stage_check;
ALTER TABLE public.production_batches ADD CONSTRAINT production_batches_fabric_check CHECK (length(trim(fabric)) BETWEEN 2 AND 120);