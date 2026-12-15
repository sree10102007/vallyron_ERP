ALTER TABLE "file_assets" ADD COLUMN "access_module" varchar(50);--> statement-breakpoint
ALTER TABLE "file_assets" ADD COLUMN "access_resource_id" uuid;
