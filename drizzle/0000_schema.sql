CREATE TYPE "public"."mode_exploitation" AS ENUM('succursale', 'franchise');--> statement-breakpoint
CREATE TYPE "public"."role_utilisateur" AS ENUM('referent', 'utilisateur');--> statement-breakpoint
CREATE TYPE "public"."type_societe" AS ENUM('siege', 'franchisee');--> statement-breakpoint
CREATE TYPE "public"."zone" AS ENUM('Paris', 'Île-de-France', 'Province');--> statement-breakpoint
CREATE TABLE "affectation" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_personne" integer NOT NULL,
	"id_boutique" integer NOT NULL,
	"id_societe_employeur" integer NOT NULL,
	"role_domaine" varchar(40) DEFAULT 'role' NOT NULL,
	"role" varchar(60) NOT NULL,
	"est_principal" boolean DEFAULT false NOT NULL,
	"date_debut" date NOT NULL,
	"date_fin" date,
	"source_systeme" text DEFAULT 'Saisie' NOT NULL,
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL,
	"modifie_le" timestamp with time zone DEFAULT now() NOT NULL,
	"modifie_par" text,
	CONSTRAINT "affectation_role_domaine" CHECK ("affectation"."role_domaine" = 'role'),
	CONSTRAINT "affectation_dates" CHECK ("affectation"."date_fin" IS NULL OR "affectation"."date_fin" >= "affectation"."date_debut")
);
--> statement-breakpoint
CREATE TABLE "boutique" (
	"id" serial PRIMARY KEY NOT NULL,
	"code_boutique" integer NOT NULL,
	"nom_boutique" text NOT NULL,
	"mode_exploitation" "mode_exploitation",
	"id_societe" integer,
	"statut_domaine" varchar(40) DEFAULT 'statut_centre' NOT NULL,
	"statut" varchar(60) DEFAULT 'actif' NOT NULL,
	"adresse" text,
	"code_postal" varchar(5),
	"departement" varchar(3),
	"ville" text,
	"zone" "zone",
	"region" text,
	"telephone" varchar(14),
	"email" text,
	"url_fiche" text,
	"date_debut" date,
	"date_fin" date,
	"source_systeme" text DEFAULT 'Saisie' NOT NULL,
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL,
	"modifie_le" timestamp with time zone DEFAULT now() NOT NULL,
	"modifie_par" text,
	CONSTRAINT "boutique_statut_domaine" CHECK ("boutique"."statut_domaine" = 'statut_centre'),
	CONSTRAINT "boutique_cp_format" CHECK ("boutique"."code_postal" IS NULL OR "boutique"."code_postal" ~ '^[0-9]{5}$'),
	CONSTRAINT "boutique_dates" CHECK ("boutique"."date_fin" IS NULL OR "boutique"."date_debut" IS NULL OR "boutique"."date_fin" >= "boutique"."date_debut")
);
--> statement-breakpoint
CREATE TABLE "contrat" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_boutique" integer NOT NULL,
	"id_societe" integer NOT NULL,
	"reference" text,
	"type_domaine" varchar(40) DEFAULT 'type_contrat' NOT NULL,
	"type_contrat" varchar(60),
	"date_debut" date NOT NULL,
	"date_fin" date,
	"source_systeme" text DEFAULT 'Saisie' NOT NULL,
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL,
	"modifie_le" timestamp with time zone DEFAULT now() NOT NULL,
	"modifie_par" text,
	CONSTRAINT "contrat_type_domaine" CHECK ("contrat"."type_domaine" = 'type_contrat'),
	CONSTRAINT "contrat_dates" CHECK ("contrat"."date_fin" IS NULL OR "contrat"."date_fin" >= "contrat"."date_debut")
);
--> statement-breakpoint
CREATE TABLE "journal" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"table_nom" varchar(40) NOT NULL,
	"enregistrement_id" text NOT NULL,
	"action" varchar(30) NOT NULL,
	"geste" varchar(40),
	"avant" jsonb,
	"apres" jsonb,
	"auteur" text NOT NULL,
	"le" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kpi_boutique" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_boutique" integer NOT NULL,
	"indicateur_domaine" varchar(40) DEFAULT 'indicateur' NOT NULL,
	"indicateur" varchar(60) NOT NULL,
	"periode" date NOT NULL,
	"valeur" numeric NOT NULL,
	"source_systeme" text DEFAULT 'Saisie' NOT NULL,
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL,
	"modifie_le" timestamp with time zone DEFAULT now() NOT NULL,
	"modifie_par" text,
	CONSTRAINT "kpi_indicateur_domaine" CHECK ("kpi_boutique"."indicateur_domaine" = 'indicateur')
);
--> statement-breakpoint
CREATE TABLE "personne" (
	"id" serial PRIMARY KEY NOT NULL,
	"matricule" integer NOT NULL,
	"nom" text NOT NULL,
	"prenom" text NOT NULL,
	"fonction_domaine" varchar(40) DEFAULT 'fonction' NOT NULL,
	"fonction" varchar(60) NOT NULL,
	"qualification" text,
	"num_qualification" text,
	"email" text,
	"statut_domaine" varchar(40) DEFAULT 'statut_personne' NOT NULL,
	"statut" varchar(60) DEFAULT 'actif' NOT NULL,
	"date_debut" date,
	"date_fin" date,
	"source_systeme" text DEFAULT 'Saisie' NOT NULL,
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL,
	"modifie_le" timestamp with time zone DEFAULT now() NOT NULL,
	"modifie_par" text,
	CONSTRAINT "personne_fonction_domaine" CHECK ("personne"."fonction_domaine" = 'fonction'),
	CONSTRAINT "personne_statut_domaine" CHECK ("personne"."statut_domaine" = 'statut_personne')
);
--> statement-breakpoint
CREATE TABLE "referentiel_code" (
	"domaine" varchar(40) NOT NULL,
	"code" varchar(60) NOT NULL,
	"libelle" text NOT NULL,
	"ordre" integer DEFAULT 0 NOT NULL,
	"actif" boolean DEFAULT true NOT NULL,
	"systeme" boolean DEFAULT false NOT NULL,
	"unite" text,
	"cible" numeric,
	"seuil_alerte" numeric,
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL,
	"modifie_le" timestamp with time zone DEFAULT now() NOT NULL,
	"modifie_par" text,
	CONSTRAINT "referentiel_code_domaine_code_pk" PRIMARY KEY("domaine","code")
);
--> statement-breakpoint
CREATE TABLE "societe" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" integer NOT NULL,
	"raison_sociale" text NOT NULL,
	"type_societe" "type_societe" NOT NULL,
	"siren" varchar(9),
	"statut_domaine" varchar(40) DEFAULT 'statut_societe' NOT NULL,
	"statut" varchar(60) DEFAULT 'actif' NOT NULL,
	"adresse" text,
	"code_postal" varchar(5),
	"ville" text,
	"telephone" varchar(14),
	"email" text,
	"date_debut" date,
	"date_fin" date,
	"source_systeme" text DEFAULT 'Saisie' NOT NULL,
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL,
	"modifie_le" timestamp with time zone DEFAULT now() NOT NULL,
	"modifie_par" text,
	CONSTRAINT "societe_statut_domaine" CHECK ("societe"."statut_domaine" = 'statut_societe'),
	CONSTRAINT "societe_siren_format" CHECK ("societe"."siren" IS NULL OR "societe"."siren" ~ '^[0-9]{9}$'),
	CONSTRAINT "societe_cp_format" CHECK ("societe"."code_postal" IS NULL OR "societe"."code_postal" ~ '^[0-9]{5}$')
);
--> statement-breakpoint
CREATE TABLE "utilisateur" (
	"id" serial PRIMARY KEY NOT NULL,
	"identifiant" varchar(80) NOT NULL,
	"nom" text NOT NULL,
	"mot_de_passe_hash" text NOT NULL,
	"role" "role_utilisateur" DEFAULT 'utilisateur' NOT NULL,
	"actif" boolean DEFAULT true NOT NULL,
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL,
	"modifie_le" timestamp with time zone DEFAULT now() NOT NULL,
	"modifie_par" text
);
--> statement-breakpoint
ALTER TABLE "affectation" ADD CONSTRAINT "affectation_id_personne_personne_id_fk" FOREIGN KEY ("id_personne") REFERENCES "public"."personne"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "affectation" ADD CONSTRAINT "affectation_id_boutique_boutique_id_fk" FOREIGN KEY ("id_boutique") REFERENCES "public"."boutique"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "affectation" ADD CONSTRAINT "affectation_id_societe_employeur_societe_id_fk" FOREIGN KEY ("id_societe_employeur") REFERENCES "public"."societe"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "affectation" ADD CONSTRAINT "affectation_role_fk" FOREIGN KEY ("role_domaine","role") REFERENCES "public"."referentiel_code"("domaine","code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "boutique" ADD CONSTRAINT "boutique_id_societe_societe_id_fk" FOREIGN KEY ("id_societe") REFERENCES "public"."societe"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "boutique" ADD CONSTRAINT "boutique_statut_fk" FOREIGN KEY ("statut_domaine","statut") REFERENCES "public"."referentiel_code"("domaine","code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contrat" ADD CONSTRAINT "contrat_id_boutique_boutique_id_fk" FOREIGN KEY ("id_boutique") REFERENCES "public"."boutique"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contrat" ADD CONSTRAINT "contrat_id_societe_societe_id_fk" FOREIGN KEY ("id_societe") REFERENCES "public"."societe"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contrat" ADD CONSTRAINT "contrat_type_fk" FOREIGN KEY ("type_domaine","type_contrat") REFERENCES "public"."referentiel_code"("domaine","code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kpi_boutique" ADD CONSTRAINT "kpi_boutique_id_boutique_boutique_id_fk" FOREIGN KEY ("id_boutique") REFERENCES "public"."boutique"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kpi_boutique" ADD CONSTRAINT "kpi_indicateur_fk" FOREIGN KEY ("indicateur_domaine","indicateur") REFERENCES "public"."referentiel_code"("domaine","code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personne" ADD CONSTRAINT "personne_fonction_fk" FOREIGN KEY ("fonction_domaine","fonction") REFERENCES "public"."referentiel_code"("domaine","code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personne" ADD CONSTRAINT "personne_statut_fk" FOREIGN KEY ("statut_domaine","statut") REFERENCES "public"."referentiel_code"("domaine","code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "societe" ADD CONSTRAINT "societe_statut_fk" FOREIGN KEY ("statut_domaine","statut") REFERENCES "public"."referentiel_code"("domaine","code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "affectation_boutique_ix" ON "affectation" USING btree ("id_boutique");--> statement-breakpoint
CREATE INDEX "affectation_personne_ix" ON "affectation" USING btree ("id_personne");--> statement-breakpoint
CREATE UNIQUE INDEX "boutique_code_uk" ON "boutique" USING btree ("code_boutique");--> statement-breakpoint
CREATE INDEX "boutique_societe_ix" ON "boutique" USING btree ("id_societe");--> statement-breakpoint
CREATE INDEX "contrat_boutique_ix" ON "contrat" USING btree ("id_boutique");--> statement-breakpoint
CREATE INDEX "journal_cible_ix" ON "journal" USING btree ("table_nom","enregistrement_id");--> statement-breakpoint
CREATE UNIQUE INDEX "kpi_uk" ON "kpi_boutique" USING btree ("id_boutique","indicateur","periode");--> statement-breakpoint
CREATE UNIQUE INDEX "personne_matricule_uk" ON "personne" USING btree ("matricule");--> statement-breakpoint
CREATE UNIQUE INDEX "societe_code_uk" ON "societe" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "societe_siren_uk" ON "societe" USING btree ("siren");--> statement-breakpoint
CREATE UNIQUE INDEX "societe_un_seul_siege" ON "societe" USING btree ("type_societe") WHERE type_societe = 'siege';--> statement-breakpoint
CREATE UNIQUE INDEX "utilisateur_identifiant_uk" ON "utilisateur" USING btree ("identifiant");