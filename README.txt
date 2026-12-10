INVENTAIRE AMBULANCE — VERSION PWA MODIFIÉE (MAGASIN FEUILLE 3)

Fonctionnalités
- Inventaire prérempli depuis la feuille « Ambulance » du classeur source de la version 12.
- 898 lignes de matériel importées, avec les quantités requises, quantités présentes, dates et emplacements disponibles dans le classeur.
- 10 véhicules : A2, A3, A4, A4 New, A5, A8, A9, AG 1, AG6 et AG7.
- 21 zones/compartiments d'origine.
- Navigation : Inventaire, Magasin, Alertes, Historique et Sauvegarde.
- Magasin indépendant, importé exclusivement depuis la feuille « Feuille3 » du classeur Magasin Abian.xlsx. Les 94 lignes de matériel sont classées par emplacement : Armoire 1, Au niveau des portes, Armoire 2, Étagères 1 à 4. Quantités et dates sources conservées ; les quantités non renseignées restent indiquées comme telles. La ligne de synthèse « Sonde d’aspiration L50 » n’est pas additionnée aux variantes pour éviter un double comptage.
- Regroupement des variantes : gants S/M/L/XL, sondes d'aspiration L50 par couleur, canules de Guedel Size 1 à 5. Chaque variante conserve sa quantité et sa date de péremption. Les contrôles ARS sont calculés sur un total de 3 : 3 boîtes de gants toutes tailles confondues, 3 sondes L50 toutes couleurs confondues et 3 canules de Guedel toutes tailles confondues. Les lignes globales du classeur servent de référence de contrôle et de date la plus courte ; elles ne sont pas ajoutées une seconde fois au stock.
- Transfert déclenché depuis une fiche de l’inventaire ou une ligne du Magasin. Depuis le Magasin, la quantité est retirée du stock de l’emplacement source puis ajoutée à l’ambulance et à la zone choisies.
- Historique daté des transferts, avec origine (Magasin + emplacement ou ambulance), destination, quantité et dates sources. Suppression individuelle d’une entrée sans annuler le transfert déjà effectué.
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

Classement des familles de matériel (reprise du classeur Inventaire_Ambulance_3.1.44_classement.xlsx)
- Cellule : Kit ; Ventilation et aspiration ; Oxygène ; Protection et Hygiène ; Immobilisation et sécurisation ; Mobilisation ; Appareil ; Évacuation et Élimination.
- Sac de secours : Ventilation et aspiration ; Oxygène ; Protection et Hygiène ; Hémorragie et plaies ; Immobilisation ; Accouchement ; Appareil.
Les familles sont reprises du classement de la feuille « Ambulance » et ramenées aux deux listes demandées. Lorsqu’une famille présente dans le classeur ne fait pas partie de la liste de l’emplacement concerné, le matériel est rangé dans la famille correspondante de la liste demandée. Les quantités, dates et lignes de stock ne sont pas modifiées.
Lorsqu’une ambulance est sélectionnée, l’affichage présente d’abord la Cellule puis le Sac de secours, chacun avec ses familles dans l’ordre indiqué. L’emplacement reste facultatif.


Référentiel de l’inventaire : liste complète reprise du classeur « Inventaire_Ambulance_3.1.44 Appli.xlsx ». Les familles sont reprises depuis les en-têtes Excel. Les clamps ne sont présents que dans la famille Accouchement des Sacs de secours. Les sections Tiroirs AG6/AG7 sont également incluses.
