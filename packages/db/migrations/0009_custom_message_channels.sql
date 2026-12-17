CREATE TABLE "message_channels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(60) NOT NULL,
	"name_key" varchar(120) NOT NULL,
	"description" varchar(200),
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "team_messages" ADD COLUMN "channel_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "message_channels_name_uq" ON "message_channels" USING btree ("name_key");--> statement-breakpoint
ALTER TABLE "team_messages" ADD CONSTRAINT "team_messages_channel_id_message_channels_id_fk" FOREIGN KEY ("channel_id") REFERENCES "public"."message_channels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "team_messages_custom_channel_idx" ON "team_messages" USING btree ("channel_id","created_at");