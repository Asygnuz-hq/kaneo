CREATE TABLE "capacity_account_member" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role_label" text,
	"daily_hours" real,
	"hours_tbc" boolean DEFAULT false NOT NULL,
	"allocation_tbc" boolean DEFAULT false NOT NULL,
	"no_reserve" boolean DEFAULT false NOT NULL,
	"note" text,
	CONSTRAINT "capacity_account_member_unique" UNIQUE("account_id","user_id"),
	CONSTRAINT "capacity_account_member_hours_check" CHECK ("capacity_account_member"."daily_hours" is null or ("capacity_account_member"."daily_hours" >= 0 and "capacity_account_member"."daily_hours" <= 24))
);
--> statement-breakpoint
CREATE TABLE "capacity_account" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"name" text NOT NULL,
	"client_label" text,
	"hours_per_day" real DEFAULT 8 NOT NULL,
	"reserve_pct" real DEFAULT 20 NOT NULL,
	"eve_factor" real DEFAULT 0.5 NOT NULL,
	"cycle_start" date,
	"cycle_end" date,
	"client_pending" text,
	"internal_notes" text,
	"visible_to_client" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"archived_at" timestamp,
	"created_at" timestamp DEFAULT (now() AT TIME ZONE 'utc') NOT NULL,
	"updated_at" timestamp DEFAULT (now() AT TIME ZONE 'utc') NOT NULL,
	CONSTRAINT "capacity_account_hours_check" CHECK ("capacity_account"."hours_per_day" > 0 and "capacity_account"."hours_per_day" <= 24),
	CONSTRAINT "capacity_account_reserve_check" CHECK ("capacity_account"."reserve_pct" >= 0 and "capacity_account"."reserve_pct" <= 100),
	CONSTRAINT "capacity_account_eve_check" CHECK ("capacity_account"."eve_factor" >= 0 and "capacity_account"."eve_factor" <= 1)
);
--> statement-breakpoint
CREATE TABLE "capacity_allocation" (
	"id" text PRIMARY KEY NOT NULL,
	"stream_id" text NOT NULL,
	"user_id" text NOT NULL,
	"hours_per_day" real NOT NULL,
	CONSTRAINT "capacity_allocation_unique" UNIQUE("stream_id","user_id"),
	CONSTRAINT "capacity_allocation_hours_check" CHECK ("capacity_allocation"."hours_per_day" > 0)
);
--> statement-breakpoint
CREATE TABLE "capacity_stream" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"project_id" text,
	"name" text NOT NULL,
	"kind" text DEFAULT 'service' NOT NULL,
	"business_units" text[] DEFAULT '{}'::text[] NOT NULL,
	"apps" text,
	"start_date" date,
	"end_date" date,
	"projected_end" date,
	"projected_end_note" text,
	"color" text,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "capacity_stream_kind_check" CHECK ("capacity_stream"."kind" in ('service', 'management', 'project'))
);
--> statement-breakpoint
CREATE TABLE "workspace_absence" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"user_id" text,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"kind" text DEFAULT 'absence' NOT NULL,
	"factor" real,
	"name" text,
	"created_by" text,
	"created_at" timestamp DEFAULT (now() AT TIME ZONE 'utc') NOT NULL,
	CONSTRAINT "workspace_absence_kind_check" CHECK ("workspace_absence"."kind" in ('absence', 'holiday', 'eve')),
	CONSTRAINT "workspace_absence_range_check" CHECK ("workspace_absence"."end_date" >= "workspace_absence"."start_date"),
	CONSTRAINT "workspace_absence_factor_check" CHECK ("workspace_absence"."factor" is null or ("workspace_absence"."factor" >= 0 and "workspace_absence"."factor" <= 1))
);
--> statement-breakpoint
ALTER TABLE "task" ADD COLUMN "estimated_hours" real;--> statement-breakpoint
ALTER TABLE "workspace_member" ADD COLUMN "daily_hours" real;--> statement-breakpoint
ALTER TABLE "capacity_account_member" ADD CONSTRAINT "capacity_account_member_account_id_capacity_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."capacity_account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capacity_account_member" ADD CONSTRAINT "capacity_account_member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capacity_account" ADD CONSTRAINT "capacity_account_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capacity_allocation" ADD CONSTRAINT "capacity_allocation_stream_id_capacity_stream_id_fk" FOREIGN KEY ("stream_id") REFERENCES "public"."capacity_stream"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capacity_allocation" ADD CONSTRAINT "capacity_allocation_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capacity_stream" ADD CONSTRAINT "capacity_stream_account_id_capacity_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."capacity_account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capacity_stream" ADD CONSTRAINT "capacity_stream_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "workspace_absence" ADD CONSTRAINT "workspace_absence_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_absence" ADD CONSTRAINT "workspace_absence_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_absence" ADD CONSTRAINT "workspace_absence_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "capacity_account_member_userId_idx" ON "capacity_account_member" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "capacity_account_workspaceId_idx" ON "capacity_account" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "capacity_allocation_userId_idx" ON "capacity_allocation" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "capacity_stream_accountId_idx" ON "capacity_stream" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "capacity_stream_projectId_idx" ON "capacity_stream" USING btree ("project_id");--> statement-breakpoint
CREATE UNIQUE INDEX "capacity_stream_account_project_unique" ON "capacity_stream" USING btree ("account_id","project_id") WHERE "capacity_stream"."project_id" is not null;--> statement-breakpoint
CREATE INDEX "workspace_absence_workspace_start_idx" ON "workspace_absence" USING btree ("workspace_id","start_date");