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

## Version 0.7.1

Demande l'application Tabula 0.7.1 : mettre à jour l'intégration et l'application ensemble.

### Nouveau

- **Onglet États** : des règles « si… alors… » par widget (est, n'est pas, inférieur, supérieur), sur son entité ou une autre. La première règle vraie s'applique : icône, couleurs, animation, texte secondaire, curseur, boutons.
- **Bandeaux à dégradé** : une lumière peut être déclarée à dégradé, avec 2 à 9 points. « Plus d'infos » montre les points sur la roue des couleurs.
- **Packs d'icônes** de Home Assistant (`hue:` et autres) dans le choix des icônes.
- **Liste avec recherche** pour les entités, les actions et les sources.
- **Onglet Style** par élément (carte, icône, texte, curseur, boutons), une pastille par couleur.
- **Curseurs de réglage** : l'aperçu suit le geste.
- **Courbes** « avancées » (tous les détails) ou « lissées », au choix pour chaque capteur et prise.
- **Textes inversés** : sur les widgets à deux lignes, le texte secondaire peut passer en principal (par exemple le nom au-dessus de la mesure, ou l'inverse).
- **Dans les États**, on peut aussi cacher la courbe, le curseur d'une lumière ou les boutons d'un volet.
- **Espacement** réglable dans la carte groupe, **marges** au-dessus et en dessous de chaque widget.
- Le widget Bouton accepte les automatisations (activer ou désactiver).

Pour une icône de pack dans une notification, elle doit déjà servir quelque part dans un dashboard enregistré.

### Exemples

Une notification, qui reste jusqu'à ce qu'on la touche (`duration: 0`) :

```yaml
action: tabula.notification
data:
  primary: Quelqu'un sonne
  secondary: Porte d'entrée
  icon: mdi:doorbell
  color: [255, 136, 0]
  duration: 0
```

Sans `device_id`, toutes les tablettes la reçoivent.

Texte secondaire d'un bouton, calculé par modèle :

```jinja
{% set members = state_attr('cover.volet_maison', 'entity_id') or [] %}
{% set ns = namespace(open=0) %}
{% for m in members %}
  {% set pos = state_attr(m, 'current_position') %}
  {% if pos is not none and pos >= 13 %}{% set ns.open = ns.open + 1 %}{% endif %}
{% endfor %}
{{ ns.open }}/{{ members | count }} ouverts
```

## Ce que contient Tabula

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
- **Icônes** : choisies dans une liste avec recherche (Material Design et packs ajoutés à Home Assistant).
- **Volet** : boutons Ouvrir, Stop, Projection et Fermer au choix.
- **Pages** : ordre modifiable (glisser les onglets) et choix des pages présentes dans le dock.
- **Visibilité** : un widget peut ne s'afficher que selon l'état d'une entité.

### Limites

- Notifications et popups : envoyés seulement aux tablettes connectées à ce moment-là, sans file d'attente.
- Ouverture d'un popup par une entité : sur un changement d'état (par exemple `off` vers `on`).

- Caméra : image rafraîchie toutes les quelques secondes, pas de vidéo.
- Bandes à dégradé : commande par MQTT (Zigbee2MQTT), sans relecture des couleurs ; non essayée avec un vrai broker.
- Télécommande, application et source : dépendent de l'intégration de l'appareil.
- Orientation : sur une tablette récente, activer la rotation automatique ; sinon Android peut afficher l'application dans un bandeau.

Testée avec Home Assistant 2026.2.3.
