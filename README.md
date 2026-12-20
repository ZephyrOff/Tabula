# Tabula

Tablettes murales natives pour Home Assistant. Ce dépôt contient l'intégration ; la tablette utilise l'application Android Tabula.

L'intégration ajoute un panneau pour appairer les tablettes, composer leurs dashboards et régler leurs droits. La tablette ne reçoit jamais de jeton Home Assistant.

## Installation avec HACS

1. HACS > menu en haut à droite > **Dépôts personnalisés**.
2. Dépôt : `https://github.com/ZephyrOff/Tabula`, type : **Intégration**.
3. Ouvrir **Tabula** dans HACS, télécharger, puis redémarrer Home Assistant.
4. Paramètres > Appareils et services > Ajouter une intégration > **Tabula**.

Le panneau **Tabula** apparaît dans la barre latérale (administrateurs seulement).

## Premiers réglages

Dans le panneau, onglet **Réglages** :

- le code PIN des actions sensibles ;
- facultatif : le certificat **public** de votre autorité, au format PEM (jamais de clé privée). Les tablettes l'épinglent, et le certificat de Home Assistant peut être renouvelé sans les réappairer.

## Appairer une tablette

1. Onglet **Tablettes** > **Générer un code** (valable 5 minutes, une seule fois).
2. Dans l'application, saisir l'adresse de Home Assistant (`https://…`) et le code.
3. Comparer l'empreinte du certificat affichée par la tablette avec celle du panneau.

Puis composer le dashboard dans l'onglet **Dashboards** et « Enregistrer et envoyer ». L'éditeur montre un aperçu aux dimensions de la tablette, avec glisser-déposer.

## Ce que la tablette apporte à Home Assistant

Chaque tablette est un appareil avec : batterie, charge, page affichée, écran, luminosité, volumes, mise en veille, message, annonce vocale, sonnerie et rechargement.

## Version 0.5.0

Demande l'application Tabula 0.5.0.

- **26 widgets** : titre, groupe, horloge, bannière, pastille, notification, pièce, raccourci ; lumière, bande à dégradé, toutes les lumières ; bouton, prise, volet, chauffage, ventilateur ; aspirateur, média, télécommande, application, source ; scène, toutes les scènes ; capteur, batteries, caméra.
- **Actions** : appui, double appui et appui long sur les widgets : basculer, plus d'infos, aller à une page, appeler un service, ne rien faire.
- **Profils** : créer, dupliquer, renommer, supprimer, et en attribuer un à chaque tablette.
- **Mise en page** : orientation horizontale ou verticale, 1 à 6 colonnes de largeurs différentes, fond, image, couleur, opacité, arrondi, taille du contenu, barre de navigation.
- **Dock** : la barre des pages, en bas, en haut, à gauche ou masquée.
- **Courbes** : couleur et opacité au choix.
- **Bannières** : assombrissement de l'image, hauteur, taille, couleur, fond, position et ombre du texte.
- **Boutons** : taille réglable (70 à 160 %) sur volet, radiateur, ventilateur, aspirateur, média et télécommande.
- **Membres d'une lumière** : liste de lumières avec nom, icône et couleur ; un double appui ouvre leur volet.
- **Thème** : fond, couleur et opacité des cartes, texte, bordure et arrondi pour tout le dashboard, ou pour un seul widget.
- **Icônes** : choisies dans une liste avec recherche (bibliothèque Material Design ; les icônes `hue:` ne sont pas disponibles).
- **Volet** : boutons Ouvrir, Stop, Projection et Fermer au choix.
- **Pages** : ordre modifiable (glisser les onglets) et choix des pages présentes dans le dock.
- **Visibilité** : un widget peut ne s'afficher que selon l'état d'une entité.

### Limites

- Caméra : image rafraîchie toutes les quelques secondes, pas de vidéo.
- Bandes à dégradé : commande par MQTT (Zigbee2MQTT), sans relecture des couleurs ; non essayée avec un vrai broker.
- Télécommande, application et source : dépendent de l'intégration de l'appareil.
- Orientation : sur une tablette récente, activer la rotation automatique ; sinon Android peut afficher l'application dans un bandeau.

Testée avec Home Assistant 2026.2.3.
