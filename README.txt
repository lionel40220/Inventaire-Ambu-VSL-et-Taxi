INVENTAIRE AMBULANCE — VERSION PWA (liste 3.1.44)

Fonctionnalités
- Inventaire prérempli depuis la feuille « Ambulance » du classeur Inventaire_Ambulance_3_1_44_Appli.xlsx : 1 203 lignes, avec quantité ARS, quantité réelle, date de péremption et emplacement.
- 9 véhicules : A2, A3, A4, A5, A8, A9, AG1, AG6, AG7 (zones C, SS et T du classeur).
- Au premier lancement de cette version, l'ancienne liste locale est remplacée ; une copie reste dans le stockage du navigateur (clé …-ancienne-liste). Exportez une sauvegarde JSON avant de mettre à jour.
- 10 véhicules : A2, A3, A4, A4 New, A5, A8, A9, AG 1, AG6 et AG7.
- 21 zones/compartiments d'origine.
- Navigation : Inventaire, Magasin, Alertes, Historique et Sauvegarde.
- Magasin : liste globale dédoublonnée, recherche par désignation, quantité totale et détail des véhicules/emplacements. Cette vue réutilise le stock de l'inventaire et ne crée aucun stock parallèle.
- Regroupement des variantes : gants S/M/L/XL, sondes d'aspiration L50 par couleur, canules de Guedel Size 1 à 5. Chaque variante conserve sa quantité et sa date de péremption. Les contrôles ARS sont calculés sur un total de 3 : 3 boîtes de gants toutes tailles confondues, 3 sondes L50 toutes couleurs confondues et 3 canules de Guedel toutes tailles confondues. Les lignes globales du classeur servent de référence de contrôle et de date la plus courte ; elles ne sont pas ajoutées une seconde fois au stock.
- Transfert déclenché depuis la fiche du matériel dans l'inventaire. La quantité est retirée de l'origine et ajoutée à la destination.
- Historique daté des transferts, avec suppression individuelle d'une entrée sans annuler le transfert déjà effectué.
- Alertes : matériel non opérationnel, périmés, dates courtes (6 mois), manquants/quantités insuffisantes et dates absentes/à contrôler.
- Annuler l'ajout ferme la fiche sans enregistrer de nouveau matériel.
- Sauvegarde/restauration manuelle JSON.
- Fonctionnement local et hors connexion après mise en cache initiale.

Installation Android
Cette archive est une application web progressive (PWA), pas un APK Android natif.
Pour l’installer comme application sur Android, il faut publier le contenu du dossier sur un hébergement HTTPS, ouvrir son adresse dans Chrome puis utiliser le menu ⋮ > Installer l’application / Ajouter à l’écran d’accueil.
Une ouverture directe du fichier index.html depuis un gestionnaire de fichiers permet de tester l’interface mais ne garantit pas l’installation PWA ni le service hors ligne.

Données et confidentialité
Les données modifiées sont conservées dans le stockage local du navigateur/appareil. Aucun compte ni service distant n’est utilisé par le code. Les sauvegardes JSON sont manuelles. Si les données du navigateur sont effacées ou si l’application est réinitialisée, les données locales peuvent être perdues : exporter régulièrement une sauvegarde.

Remarques sur le classeur source
La feuille « VSL et Taxi » était vide (1 ligne, 1 colonne). Aucun matériel VSL/Taxi n’a donc été créé. Les catégories ont été reprises depuis les lignes d’en-tête du tableau Ambulance. Le statut « non opérationnel » est une information ajoutée dans l’application et ne modifie pas la quantité physique présente.
