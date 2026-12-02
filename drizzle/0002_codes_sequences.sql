ALTER TABLE "boutique" ALTER COLUMN "code_boutique" SET DEFAULT nextval('boutique_code_seq');--> statement-breakpoint
ALTER TABLE "personne" ALTER COLUMN "matricule" SET DEFAULT nextval('personne_matricule_seq');--> statement-breakpoint
ALTER TABLE "societe" ALTER COLUMN "code" SET DEFAULT nextval('societe_code_seq');