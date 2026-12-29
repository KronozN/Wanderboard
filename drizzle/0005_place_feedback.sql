CREATE TABLE "place_feedback" (
	"user_id" text NOT NULL,
	"place_id" text NOT NULL,
	"vibe" text NOT NULL,
	"liked" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "place_feedback_user_id_place_id_pk" PRIMARY KEY("user_id","place_id")
);
--> statement-breakpoint
ALTER TABLE "place_feedback" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "place_feedback" ADD CONSTRAINT "place_feedback_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;