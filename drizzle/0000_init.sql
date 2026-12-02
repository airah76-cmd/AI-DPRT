CREATE TYPE "public"."action_status" AS ENUM('Not started', 'In progress', 'Done');--> statement-breakpoint
CREATE TYPE "public"."audit_entity" AS ENUM('plan', 'review', 'criterion_score', 'action');--> statement-breakpoint
CREATE TYPE "public"."quote_check" AS ENUM('found', 'page-mismatch', 'none');--> statement-breakpoint
CREATE TYPE "public"."review_kind" AS ENUM('ai', 'manual');--> statement-breakpoint
CREATE TYPE "public"."score_status" AS ENUM('pending', 'accepted', 'edited');--> statement-breakpoint
CREATE TABLE "actions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"review_id" uuid NOT NULL,
	"criteria_addressed" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"description" text NOT NULL,
	"owner" text NOT NULL,
	"deadline" date,
	"resources" text DEFAULT '' NOT NULL,
	"indicator" text DEFAULT '' NOT NULL,
	"status" "action_status" DEFAULT 'Not started' NOT NULL,
	"confirmed" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"discarded" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity" "audit_entity" NOT NULL,
	"entity_id" uuid NOT NULL,
	"field" text NOT NULL,
	"old_value" text,
	"new_value" text,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "criterion_scores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"review_id" uuid NOT NULL,
	"criterion_id" text NOT NULL,
	"ai_score" smallint,
	"ai_quote" text DEFAULT '' NOT NULL,
	"ai_location" text DEFAULT '' NOT NULL,
	"ai_note" text DEFAULT '' NOT NULL,
	"linked_agency" text,
	"quote_check" "quote_check" DEFAULT 'none' NOT NULL,
	"quote_check_note" text DEFAULT '' NOT NULL,
	"ai_flags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"final_score" smallint,
	"final_is_na" boolean DEFAULT false NOT NULL,
	"final_note" text DEFAULT '' NOT NULL,
	"status" "score_status" DEFAULT 'pending' NOT NULL,
	CONSTRAINT "criterion_scores_ai_score_range" CHECK ("criterion_scores"."ai_score" IS NULL OR "criterion_scores"."ai_score" BETWEEN 0 AND 4),
	CONSTRAINT "criterion_scores_final_score_range" CHECK ("criterion_scores"."final_score" IS NULL OR "criterion_scores"."final_score" BETWEEN 0 AND 4),
	CONSTRAINT "criterion_scores_final_na_no_score" CHECK (NOT "criterion_scores"."final_is_na" OR "criterion_scores"."final_score" IS NULL)
);
--> statement-breakpoint
CREATE TABLE "plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pbt_name" text NOT NULL,
	"title" text NOT NULL,
	"year" integer NOT NULL,
	"plan_text" text NOT NULL,
	"missing_documents" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"policy_reference" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid NOT NULL,
	"kind" "review_kind" NOT NULL,
	"rubric_version" text NOT NULL,
	"prompt_version" text,
	"model_name" text,
	"overall_score" numeric(5, 2),
	"rating" text,
	"documents_reviewed" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"ai_missing_documents" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"ai_policy_reference" text,
	"policy_reference_location" text,
	"policy_confirmed" boolean DEFAULT false NOT NULL,
	"raw_ai_response" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "actions" ADD CONSTRAINT "actions_review_id_reviews_id_fk" FOREIGN KEY ("review_id") REFERENCES "public"."reviews"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "criterion_scores" ADD CONSTRAINT "criterion_scores_review_id_reviews_id_fk" FOREIGN KEY ("review_id") REFERENCES "public"."reviews"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "actions_review_id_idx" ON "actions" USING btree ("review_id");--> statement-breakpoint
CREATE INDEX "audit_log_entity_idx" ON "audit_log" USING btree ("entity","entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "criterion_scores_review_criterion_uq" ON "criterion_scores" USING btree ("review_id","criterion_id");--> statement-breakpoint
CREATE INDEX "reviews_plan_id_idx" ON "reviews" USING btree ("plan_id");