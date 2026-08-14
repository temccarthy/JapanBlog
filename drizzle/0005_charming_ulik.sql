CREATE TABLE "notification_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"comment_frequency" text DEFAULT 'instant' NOT NULL,
	"comment_digest_day" integer,
	"last_comment_digest_sent_at" timestamp with time zone,
	"reader_digest_day" integer DEFAULT 1 NOT NULL,
	"last_reader_digest_sent_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "subscription_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ip" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"frequency" text DEFAULT 'immediate' NOT NULL,
	"management_token" text NOT NULL,
	"confirmed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscriptions_email_unique" UNIQUE("email"),
	CONSTRAINT "subscriptions_management_token_unique" UNIQUE("management_token")
);
--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "skip_notification" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "notified_at" timestamp with time zone;