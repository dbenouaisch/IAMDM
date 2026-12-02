CREATE TABLE "connexion" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"identifiant" varchar(120) NOT NULL,
	"id_utilisateur" integer,
	"reussie" boolean NOT NULL,
	"motif" varchar(40),
	"ip" varchar(64),
	"navigateur" text,
	"le" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "utilisateur" ADD COLUMN "version_session" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "connexion" ADD CONSTRAINT "connexion_id_utilisateur_utilisateur_id_fk" FOREIGN KEY ("id_utilisateur") REFERENCES "public"."utilisateur"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "connexion_identifiant_ix" ON "connexion" USING btree ("identifiant","le");--> statement-breakpoint
CREATE INDEX "connexion_ip_ix" ON "connexion" USING btree ("ip","le");--> statement-breakpoint
CREATE INDEX "connexion_le_ix" ON "connexion" USING btree ("le");