-- Quatre rôles : lecteur < utilisateur < référent < administrateur.
-- Le type est recréé (et non complété par ADD VALUE) : une valeur ajoutée par ADD VALUE n'est pas utilisable dans la même transaction.
ALTER TYPE role_utilisateur RENAME TO role_utilisateur_ancien;--> statement-breakpoint
CREATE TYPE role_utilisateur AS ENUM ('lecteur', 'utilisateur', 'referent', 'administrateur');--> statement-breakpoint
ALTER TABLE utilisateur ALTER COLUMN role DROP DEFAULT;--> statement-breakpoint
ALTER TABLE utilisateur ALTER COLUMN role TYPE role_utilisateur USING role::text::role_utilisateur;--> statement-breakpoint
ALTER TABLE utilisateur ALTER COLUMN role SET DEFAULT 'utilisateur';--> statement-breakpoint
DROP TYPE role_utilisateur_ancien;--> statement-breakpoint

-- Les référents d'avant géraient les comptes : ils deviennent administrateurs pour ne perdre aucun droit.
-- Le changement est noté au journal. Les sessions restent ouvertes : le rôle est relu en base à chaque page.
INSERT INTO journal (table_nom, enregistrement_id, action, geste, avant, apres, auteur)
  SELECT 'utilisateur', identifiant, 'modification', 'quatre_roles', jsonb_build_object('role', 'referent'), jsonb_build_object('role', 'administrateur'), 'installation'
  FROM utilisateur WHERE role = 'referent';--> statement-breakpoint
UPDATE utilisateur SET role = 'administrateur', modifie_par = 'installation' WHERE role = 'referent';
