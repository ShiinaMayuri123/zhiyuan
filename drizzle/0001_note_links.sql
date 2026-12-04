CREATE TABLE "note_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_note_id" uuid NOT NULL,
	"target_note_id" uuid,
	"target_title_raw" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "domains" ADD COLUMN "color_hex" text DEFAULT '#3B82F6' NOT NULL;--> statement-breakpoint
WITH palette(n, color_hex) AS (
  VALUES
    (0, '#3B82F6'::text),
    (1, '#8D3A2C'::text),
    (2, '#0F766E'::text),
    (3, '#B45309'::text),
    (4, '#6D28D9'::text),
    (5, '#BE185D'::text),
    (6, '#365314'::text),
    (7, '#0369A1'::text)
),
ranked AS (
  SELECT id, ((row_number() OVER (ORDER BY sort_order, name) - 1) % 8)::int AS n
  FROM domains
)
UPDATE domains AS d
SET color_hex = p.color_hex
FROM ranked AS r
JOIN palette AS p ON p.n = r.n
WHERE d.id = r.id;--> statement-breakpoint
ALTER TABLE "note_links" ADD CONSTRAINT "note_links_source_note_id_notes_id_fk" FOREIGN KEY ("source_note_id") REFERENCES "public"."notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_links" ADD CONSTRAINT "note_links_target_note_id_notes_id_fk" FOREIGN KEY ("target_note_id") REFERENCES "public"."notes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "note_links_source_title_unique" ON "note_links" USING btree ("source_note_id","target_title_raw");--> statement-breakpoint
CREATE INDEX "note_links_source_idx" ON "note_links" USING btree ("source_note_id");--> statement-breakpoint
CREATE INDEX "note_links_target_idx" ON "note_links" USING btree ("target_note_id");--> statement-breakpoint
CREATE INDEX "note_links_target_title_idx" ON "note_links" USING btree ("target_title_raw");--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM notes GROUP BY title HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'notes.title must be unique before wikilink migration';
  END IF;
END $$;--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_title_unique" UNIQUE("title");--> statement-breakpoint
ALTER TABLE "domains" ADD CONSTRAINT "domains_color_hex_check" CHECK ("domains"."color_hex" ~ '^#[0-9A-Fa-f]{6}$');