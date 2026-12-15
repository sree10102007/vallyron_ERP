-- Fail before backfill when historical allocation totals are not representable.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM payments p
    LEFT JOIN payment_allocations pa ON pa.payment_id = p.id
    GROUP BY p.id, p.amount_paise
    HAVING COALESCE(SUM(pa.amount_paise), 0) < 0
        OR COALESCE(SUM(pa.amount_paise), 0) > p.amount_paise
  ) THEN
    RAISE EXCEPTION 'Cannot backfill allocated_paise: payment allocations are outside the payment amount';
  END IF;
END $$;--> statement-breakpoint

ALTER TABLE "payments" ADD COLUMN "allocated_paise" integer;--> statement-breakpoint
UPDATE "payments" p
SET "allocated_paise" = COALESCE((
  SELECT SUM(pa."amount_paise")
  FROM "payment_allocations" pa
  WHERE pa."payment_id" = p."id"
), 0);--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "allocated_paise" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "allocated_paise" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_allocated_in_range_ck"
  CHECK ("allocated_paise" >= 0 AND "allocated_paise" <= "amount_paise");
