-- Règles d'intégrité portées par la base (modèle de données, règles 2, 3, 5, 10, 11).
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint

-- Règle 5 : pas de chevauchement de périodes pour une même personne sur une même boutique.
ALTER TABLE affectation ADD CONSTRAINT affectation_sans_chevauchement
  EXCLUDE USING gist (id_personne WITH =, id_boutique WITH =, daterange(date_debut, date_fin, '[]') WITH &&);--> statement-breakpoint

-- Règle 3 : un seul gérant principal à une date donnée par boutique.
ALTER TABLE affectation ADD CONSTRAINT affectation_un_gerant_principal
  EXCLUDE USING gist (id_boutique WITH =, daterange(date_debut, date_fin, '[]') WITH &&) WHERE (est_principal);--> statement-breakpoint

-- Règle 2 : un seul contrat de franchise actif à une date donnée par boutique.
ALTER TABLE contrat ADD CONSTRAINT contrat_sans_chevauchement
  EXCLUDE USING gist (id_boutique WITH =, daterange(date_debut, date_fin, '[]') WITH &&);--> statement-breakpoint

-- Code boutique : séquence, un code n'est jamais réutilisé (reprise du N° du fichier puis 92, 93…).
CREATE SEQUENCE IF NOT EXISTS boutique_code_seq START 1;--> statement-breakpoint
ALTER TABLE boutique ALTER COLUMN code_boutique SET DEFAULT nextval('boutique_code_seq');--> statement-breakpoint
CREATE SEQUENCE IF NOT EXISTS societe_code_seq START 1;--> statement-breakpoint
ALTER TABLE societe ALTER COLUMN code SET DEFAULT nextval('societe_code_seq');--> statement-breakpoint
CREATE SEQUENCE IF NOT EXISTS personne_matricule_seq START 1;--> statement-breakpoint
ALTER TABLE personne ALTER COLUMN matricule SET DEFAULT nextval('personne_matricule_seq');--> statement-breakpoint

-- Règle 11 : aucune suppression ; les identifiants métier ne changent jamais.
CREATE OR REPLACE FUNCTION mdm_interdire_suppression() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Suppression interdite sur % : passez la fiche au statut inactif (règle 11).', TG_TABLE_NAME;
END $$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION mdm_figer_code() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- TG_ARGV[0] : colonne du code métier (code_boutique, code, matricule).
  IF to_jsonb(NEW) -> TG_ARGV[0] IS DISTINCT FROM to_jsonb(OLD) -> TG_ARGV[0] THEN
    RAISE EXCEPTION 'Le code % ne change jamais.', TG_ARGV[0];
  END IF;
  NEW.modifie_le := now();
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION mdm_horodater() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.modifie_le := now(); RETURN NEW; END $$;--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['societe','boutique','personne','affectation','contrat','referentiel_code','kpi_boutique','journal','utilisateur'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION mdm_interdire_suppression()', t || '_sans_suppression', t);
  END LOOP;
  EXECUTE 'CREATE TRIGGER boutique_code_fige BEFORE UPDATE ON boutique FOR EACH ROW EXECUTE FUNCTION mdm_figer_code(''code_boutique'')';
  EXECUTE 'CREATE TRIGGER societe_code_fige BEFORE UPDATE ON societe FOR EACH ROW EXECUTE FUNCTION mdm_figer_code(''code'')';
  EXECUTE 'CREATE TRIGGER personne_code_fige BEFORE UPDATE ON personne FOR EACH ROW EXECUTE FUNCTION mdm_figer_code(''matricule'')';
  FOREACH t IN ARRAY ARRAY['affectation','contrat','referentiel_code','kpi_boutique','utilisateur'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION mdm_horodater()', t || '_horodatage', t);
  END LOOP;
END $$;--> statement-breakpoint

-- Le journal ne se modifie pas non plus.
CREATE OR REPLACE FUNCTION mdm_journal_fige() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Le journal ne se modifie pas.'; END $$;--> statement-breakpoint
CREATE TRIGGER journal_fige BEFORE UPDATE ON journal FOR EACH ROW EXECUTE FUNCTION mdm_journal_fige();
