ALTER TABLE "tasks" ALTER COLUMN "kind" SET DATA TYPE varchar(60);--> statement-breakpoint
ALTER TABLE "tasks" ALTER COLUMN "kind" SET DEFAULT 'work';