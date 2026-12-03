CREATE TABLE "client_oauth" (
	"id" serial PRIMARY KEY NOT NULL,
	"client_id" varchar(64) NOT NULL,
	"nom" text NOT NULL,
	"adresses_retour" jsonb NOT NULL,
	"methode" varchar(24) NOT NULL,
	"secret_empreinte" varchar(64),
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "code_oauth" (
	"empreinte" varchar(64) PRIMARY KEY NOT NULL,
	"client_id" varchar(64) NOT NULL,
	"id_acces" integer NOT NULL,
	"adresse_retour" text NOT NULL,
	"defi" varchar(128) NOT NULL,
	"ressource" text,
	"expire_le" timestamp with time zone NOT NULL,
	"utilise" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "jeton_oauth" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"empreinte" varchar(64) NOT NULL,
	"type" varchar(16) NOT NULL,
	"id_acces" integer NOT NULL,
	"client_id" varchar(64) NOT NULL,
	"expire_le" timestamp with time zone NOT NULL,
	"revoque" boolean DEFAULT false NOT NULL,
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "acces_externe" ADD COLUMN "type" varchar(8) DEFAULT 'cle' NOT NULL;--> statement-breakpoint
ALTER TABLE "acces_externe" ADD COLUMN "client_id" varchar(64);--> statement-breakpoint
ALTER TABLE "acces_externe" ADD COLUMN "id_utilisateur" integer;--> statement-breakpoint
ALTER TABLE "code_oauth" ADD CONSTRAINT "code_oauth_id_acces_acces_externe_id_fk" FOREIGN KEY ("id_acces") REFERENCES "public"."acces_externe"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jeton_oauth" ADD CONSTRAINT "jeton_oauth_id_acces_acces_externe_id_fk" FOREIGN KEY ("id_acces") REFERENCES "public"."acces_externe"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "client_oauth_client_uk" ON "client_oauth" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "client_oauth_le_ix" ON "client_oauth" USING btree ("cree_le");--> statement-breakpoint
CREATE UNIQUE INDEX "jeton_oauth_empreinte_uk" ON "jeton_oauth" USING btree ("empreinte");--> statement-breakpoint
CREATE INDEX "jeton_oauth_acces_ix" ON "jeton_oauth" USING btree ("id_acces");--> statement-breakpoint
ALTER TABLE "acces_externe" ADD CONSTRAINT "acces_externe_id_utilisateur_utilisateur_id_fk" FOREIGN KEY ("id_utilisateur") REFERENCES "public"."utilisateur"("id") ON DELETE no action ON UPDATE no action;