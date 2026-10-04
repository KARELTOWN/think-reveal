CREATE TABLE "blocked_senders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"sender_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "messages" ALTER COLUMN "sender_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "blocked_senders" ADD CONSTRAINT "blocked_senders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "blocked_senders_user_sender_idx" ON "blocked_senders" USING btree ("user_id","sender_hash");--> statement-breakpoint
-- Les anciennes empreintes (SHA-256 avec la clé de session) ne correspondent plus au nouveau HMAC : on les supprime.
UPDATE "messages" SET "sender_hash" = NULL;
