CREATE TABLE "trip_alert" (
	"trip_id" uuid PRIMARY KEY NOT NULL,
	"checked_at" timestamp with time zone,
	"notified" text[] DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "trip_alert" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "trip_alert" ADD CONSTRAINT "trip_alert_trip_id_trip_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trip"("id") ON DELETE cascade ON UPDATE no action;