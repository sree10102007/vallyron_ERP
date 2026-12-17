CREATE TABLE "payroll_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"period" date NOT NULL,
	"paid_on" date NOT NULL,
	"amount_paise" integer NOT NULL,
	"method" varchar(24) NOT NULL,
	"reference" varchar(120),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);
--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD COLUMN "last_seen_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "github_username" varchar(39);--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "linkedin_url" varchar(300);--> statement-breakpoint
ALTER TABLE "payroll_payments" ADD CONSTRAINT "payroll_payments_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payroll_payments_paid_on_idx" ON "payroll_payments" USING btree ("paid_on");