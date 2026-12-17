ALTER TABLE "employee_attendance" ADD COLUMN "sessions" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
UPDATE "employee_attendance"
SET "sessions" = jsonb_build_array(jsonb_build_object(
  'startedAt', "check_in", 'endedAt', "check_out", 'summary', NULL
))
WHERE "check_in" IS NOT NULL AND "check_out" IS NOT NULL;
