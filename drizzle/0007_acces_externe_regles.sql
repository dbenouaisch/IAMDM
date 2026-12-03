-- Un accès externe ne se supprime pas (on le coupe) et son « modifié le » se met à jour tout seul.
-- L'historique des appels (appel_externe) n'a volontairement aucun déclencheur : il se purge depuis l'Administration.
CREATE TRIGGER acces_externe_sans_suppression BEFORE DELETE ON acces_externe FOR EACH ROW EXECUTE FUNCTION mdm_interdire_suppression();--> statement-breakpoint
CREATE TRIGGER acces_externe_horodatage BEFORE UPDATE ON acces_externe FOR EACH ROW EXECUTE FUNCTION mdm_horodater();
