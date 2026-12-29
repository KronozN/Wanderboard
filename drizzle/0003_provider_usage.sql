CREATE TABLE "provider_usage" (
	"service" text NOT NULL,
	"day" date NOT NULL,
	"used" integer NOT NULL,
	CONSTRAINT "provider_usage_service_day_pk" PRIMARY KEY("service","day")
);
--> statement-breakpoint
ALTER TABLE "provider_usage" ENABLE ROW LEVEL SECURITY;