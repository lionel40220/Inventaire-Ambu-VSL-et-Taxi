INVENTAIRE AMBULANCE — VERSION PWA

Contenu
- Inventaire prérempli depuis la feuille « Ambulance » du classeur Inventaire_Ambulance_3.1.44 Appli.xlsx.
- 1 178 lignes de matériel importées, avec les quantités requises, quantités présentes, dates et emplacements disponibles dans le classeur.
- 9 ambulances : A2, A3, A4, A5, A8, A9, AG1, AG6 et AG7.
- 21 zones/compartiments d'origine.
- Rubriques Alertes : matériel non opérationnel, périmés, dates courtes (6 mois), manquants/quantités insuffisantes et dates absentes/à contrôler.
- Transfert entre ambulances avec mise à jour des quantités et historique daté.
- Sauvegarde/restauration manuelle JSON.
- Fonctionnement local et hors connexion après mise en cache initiale.

Installation Android
Cette archive est une application web progressive (PWA), pas un APK Android natif.
Pour l’installer comme application sur Android, il faut publier le dossier sur un hébergement HTTPS, ouvrir son adresse dans Chrome puis utiliser le menu ⋮ > Installer l’application / Ajouter à l’écran d’accueil.
Une ouverture directe du fichier index.html depuis un gestionnaire de fichiers permet de tester l’interface mais ne garantit pas l’installation PWA ni le service hors ligne.

Données et confidentialité
Les données modifiées sont conservées dans le stockage local du navigateur/appareil. Aucun compte ni service distant n’est utilisé par le code. Les sauvegardes JSON sont manuelles. Si les données du navigateur sont effacées ou si l’application est réinitialisée, les données locales peuvent être perdues : exporter régulièrement une sauvegarde.

Remarques sur le classeur source
La feuille « VSL et Taxi » était vide (1 ligne, 1 colonne). Aucun matériel VSL/Taxi n’a donc été créé. Les catégories ont été reprises depuis les lignes d’en-tête du tableau Ambulance. Le statut « non opérationnel » est une information ajoutée dans l’application et ne modifie pas la quantité physique présente.
