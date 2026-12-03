CREATE TABLE "acces_externe" (
	"id" serial PRIMARY KEY NOT NULL,
	"nom" text NOT NULL,
	"empreinte" varchar(64) NOT NULL,
	"prefixe" varchar(12) NOT NULL,
	"actif" boolean DEFAULT true NOT NULL,
	"derniere_utilisation" timestamp with time zone,
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL,
	"modifie_le" timestamp with time zone DEFAULT now() NOT NULL,
	"modifie_par" text
);
--> statement-breakpoint
CREATE TABLE "appel_externe" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"id_acces" integer,
	"porte" varchar(8) NOT NULL,
	"cible" text NOT NULL,
	"reussi" boolean NOT NULL,
	"statut" integer NOT NULL,
	"ip" varchar(64),
	"le" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "utilisateur" ALTER COLUMN "role" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "utilisateur" ALTER COLUMN "role" SET DEFAULT 'utilisateur'::text;--> statement-breakpoint
DROP TYPE "public"."role_utilisateur";--> statement-breakpoint
CREATE TYPE "public"."role_utilisateur" AS ENUM('lecteur', 'utilisateur', 'referent', 'administrateur');--> statement-breakpoint
ALTER TABLE "utilisateur" ALTER COLUMN "role" SET DEFAULT 'utilisateur'::"public"."role_utilisateur";--> statement-breakpoint
ALTER TABLE "utilisateur" ALTER COLUMN "role" SET DATA TYPE "public"."role_utilisateur" USING "role"::"public"."role_utilisateur";--> statement-breakpoint
ALTER TABLE "appel_externe" ADD CONSTRAINT "appel_externe_id_acces_acces_externe_id_fk" FOREIGN KEY ("id_acces") REFERENCES "public"."acces_externe"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "acces_externe_nom_uk" ON "acces_externe" USING btree ("nom");--> statement-breakpoint
CREATE UNIQUE INDEX "acces_externe_empreinte_uk" ON "acces_externe" USING btree ("empreinte");--> statement-breakpoint
CREATE INDEX "appel_externe_le_ix" ON "appel_externe" USING btree ("le");--> statement-breakpoint
CREATE INDEX "appel_externe_acces_ix" ON "appel_externe" USING btree ("id_acces","le");