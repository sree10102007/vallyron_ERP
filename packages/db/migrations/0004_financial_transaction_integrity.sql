-- Fail closed: do not alter historical financial values to make them fit new constraints.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM invoices
    WHERE total_paise < 0 OR paid_paise < 0 OR paid_paise > total_paise
  ) THEN
    RAISE EXCEPTION 'Cannot add invoice amount constraints: existing invoice balances are invalid';
  END IF;

  IF EXISTS (SELECT 1 FROM payments WHERE amount_paise <= 0) THEN
    RAISE EXCEPTION 'Cannot add payment amount constraint: existing payment amount is invalid';
  END IF;

  IF EXISTS (SELECT 1 FROM payment_allocations WHERE amount_paise <= 0) THEN
    RAISE EXCEPTION 'Cannot add payment allocation constraint: existing allocation amount is invalid';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM payments p
    LEFT JOIN payment_allocations pa ON pa.payment_id = p.id
    GROUP BY p.id, p.amount_paise
    HAVING COALESCE(SUM(pa.amount_paise), 0) > p.amount_paise
  ) THEN
    RAISE EXCEPTION 'Existing payment allocations exceed their payment amount';
  END IF;
END $$;--> statement-breakpoint

ALTER TABLE "invoices" ADD CONSTRAINT "invoices_total_non_negative_ck" CHECK ("total_paise" >= 0);--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_paid_in_range_ck" CHECK ("paid_paise" >= 0 AND "paid_paise" <= "total_paise");--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_positive_ck" CHECK ("amount_paise" > 0);--> statement-breakpoint
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_amount_positive_ck" CHECK ("amount_paise" > 0);
