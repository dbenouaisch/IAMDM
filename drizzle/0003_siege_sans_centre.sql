ALTER TABLE "affectation" ALTER COLUMN "id_boutique" DROP NOT NULL;--> statement-breakpoint
-- Poste au Siège (sans centre) : jamais gérant principal.
ALTER TABLE affectation ADD CONSTRAINT affectation_siege_sans_gerant
  CHECK (id_boutique IS NOT NULL OR NOT est_principal);--> statement-breakpoint

-- Règle 5 pour les postes au Siège : pas deux postes au Siège sur la même période pour une même personne.
ALTER TABLE affectation ADD CONSTRAINT affectation_siege_sans_chevauchement
  EXCLUDE USING gist (id_personne WITH =, daterange(date_debut, date_fin, '[]') WITH &&) WHERE (id_boutique IS NULL);--> statement-breakpoint

-- Poste au Siège : l'employeur est forcément la société de type « siege ».
CREATE OR REPLACE FUNCTION affectation_siege_employeur() RETURNS trigger AS $$
BEGIN
  IF NEW.id_boutique IS NULL AND NOT EXISTS (SELECT 1 FROM societe WHERE id = NEW.id_societe_employeur AND type_societe = 'siege') THEN
    RAISE EXCEPTION 'affectation_siege_employeur' USING ERRCODE = 'check_violation', CONSTRAINT = 'affectation_siege_employeur';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER affectation_siege_employeur BEFORE INSERT OR UPDATE ON affectation
  FOR EACH ROW EXECUTE FUNCTION affectation_siege_employeur();
