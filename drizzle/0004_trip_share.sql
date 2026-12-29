CREATE TABLE "trip_share" (
	"trip_id" uuid PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trip_share_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "trip_share" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "trip_share" ADD CONSTRAINT "trip_share_trip_id_trip_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trip"("id") ON DELETE cascade ON UPDATE no action;