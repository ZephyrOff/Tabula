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

## Version 0.2.0

Éditeur visuel avec aperçu de la tablette ; avec l'application 0.2.0, les lumières se règlent en direct. Widgets : titre, groupe, lumière, bouton, volet, chauffage, ventilateur, capteur et scène. Testée avec Home Assistant 2026.2.3.
