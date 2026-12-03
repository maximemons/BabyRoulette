# Baby Roulette

Des petits jeux à partager pour révéler le genre ou le prénom de bébé à ses proches. On personnalise un jeu, on envoie le lien, la famille joue sur son téléphone.

Site : [www.baby-roulette.com](https://www.baby-roulette.com)

## Les jeux

L’accueil range les jeux en quatre catégories, avec des filtres (Tous, Genre, Prénom, Tournoi, Annonce) dont le choix est mémorisé.

### Genre

#### Bandit manchot

- Une machine à sous à trois rouleaux et un levier.
- Le créateur choisit le genre, deux symboles (♂️ / ♀️ par défaut, n’importe quel emoji), un titre, un message de réussite et un message d’échec.
- Jamais de gain au premier essai, jamais trois fois le mauvais symbole, et la bonne combinaison tombe au plus tard au 6ᵉ essai.
- En démo, la machine ne donne jamais la réponse.

#### Carte à gratter

- On gratte la carte du bout du doigt (ou à la souris) ; au-delà de 55 % grattés, elle se dévoile d’elle-même.
- Un lien « Tout gratter d’un coup » sert d’alternative (clavier, lecteur d’écran).
- Le créateur choisit le genre, les deux symboles, un titre et un message de réussite.
- En démo, la carte montre un symbole de chaque et un point d’interrogation.

#### Œuf surprise

- On tapote l’œuf (ou on secoue le téléphone) : il se fissure à chaque palier, puis éclôt au 10ᵉ coup sur le symbole du bon genre.
- La secousse est active par défaut sur téléphone ; sur iPhone, l’autorisation est demandée au premier tap.
- Mêmes réglages que la carte à gratter. En démo, il en sort un poussin.

#### Memory

- Douze cartes (six paires d’images de bébé) à retourner deux par deux.
- Quand toutes les paires sont trouvées, les cartes se retournent une à une sur le symbole du bon genre.
- Un lien « Tout retourner d’un coup » sert d’alternative (clavier, lecteur d’écran, impatients).
- Mêmes réglages que la carte à gratter. En démo, les cartes finales mélangent les deux symboles et un point d’interrogation.

#### Bonneteau

- Bébé 👶 se cache sous l’un des trois gobelets ; on les mélange (de plus en plus vite à chaque essai), puis on choisit.
- Bébé trouvé : il se transforme en symbole du bon genre. Jamais trouvé au premier essai, toujours trouvé au plus tard au 3ᵉ.
- Mêmes réglages que le bandit manchot (dont le message d’échec). En démo, bébé reste un mystère.

#### La roue

- Une roue aux cases garçon / fille en alternance. Elle ralentit, s’arrête presque sur la case voisine… puis bascule sur la bonne (parfois en revenant en arrière).
- Mêmes réglages que la carte à gratter. En démo, elle s’arrête sur un point d’interrogation.

### Réglages communs aux jeux du genre

- **Plusieurs bébés** : jumeaux, triplés… jusqu’à sextuplés, avec le genre de chacun (voir plus bas).
- **Couleurs** : bleu et rose (par défaut), sauge et terracotta, moutarde et lavande, menthe et pêche. La palette colore les confettis, la lueur de l’œuf, le Memory, la roue et le message de réussite.

### Prénom

#### Motus

- Six essais pour deviner le prénom ; la première lettre est donnée.
- Accents ignorés (Élodie = ELODIE). Tirets, espaces et apostrophes sont affichés d’office.
- Les lettres bien placées restent acquises d’une ligne à l’autre. Les lettres doublées sont comptées correctement.
- Clavier à l’écran AZERTY ou QWERTY (choix mémorisé) et clavier physique.
- Après un échec, le créateur peut choisir de révéler le prénom quand même.

#### Mots mêlés

- Le prénom est caché dans une grille (8×8 à 12×12) au milieu d’autres mots du thème bébé (biberon, doudou…), modifiables à la création.
- On glisse le doigt sur les lettres, ou on touche la première puis la dernière. Directions : → ↓ ↘ ↗, lues dans les deux sens.
- Un bouton « Un indice ? » donne la première lettre.
- La grille est tirée à partir d’une graine enregistrée dans le lien : tous les joueurs ont la même.

#### Prénom flou

- Le prénom est affiché très flou ; chaque mauvaise réponse le rend un peu plus net (six essais).
- Après deux erreurs, on voit le nombre de lettres ; après quatre, la première lettre.
- Accents, espaces et tirets ignorés (« marie elise » = Marie-Élise). Une même réponse n’est comptée qu’une fois.
- Le prénom est dessiné dans un canevas, jamais dans le texte de la page.
- Mêmes réglages que Motus, dont la révélation après échec.

#### Anagramme

- Les lettres du prénom sont mélangées (jamais dans le bon ordre) ; on les touche dans l’ordre pour le reconstituer, une lettre placée se retire en la touchant.
- Accents ignorés, tirets et espaces donnés d’office. Après une erreur, les lettres bien placées restent.
- « Un indice ? » pose et bloque la lettre suivante. Boutons Mélanger et Tout retirer. Clavier physique accepté.

#### Roue des prénoms

- Le vrai prénom est sur une roue au milieu d’autres (jusqu’à 15), choisis par le créateur ou, à défaut, des prénoms courants de sa langue (écrits dans le lien).
- La roue ralentit, s’arrête presque sur un autre prénom, puis bascule sur le bon.

#### Le biberon

- Un pendu tout doux : on propose des lettres pour deviner le prénom. Chaque lettre ratée remplit un peu le biberon (il a une petite tête qui s’inquiète de plus en plus).
- Au 7ᵉ raté, le biberon est plein et déborde en bulles de savon qui s’envolent : c’est perdu. La première lettre est donnée, partout où elle apparaît.
- Accents ignorés, tirets, espaces et apostrophes affichés d’office. Clavier à l’écran AZERTY ou QWERTY (même choix mémorisé que Motus) et clavier physique.
- Mêmes réglages que Motus, dont la révélation après échec.

### Tournoi

#### Tournoi de prénoms

- Duels entre prénoms jusqu’au choix final ; avec un nombre impair, un prénom passe directement au tour suivant.
- Chaque tournoi terminé ajoute un vote au prénom gagnant.
- **Une seule participation par appareil** : le choix est gardé sur l’appareil, et rouvrir le lien affiche « Tu as déjà participé » avec les choix faits (voir `js/played.js`). Rejouer n’est possible qu’en démo.
- Jumeaux, triplés… : une liste de prénoms par bébé, un tournoi par bébé à la suite ; une participation interrompue reprend au bébé suivant.
- Le créateur reçoit deux liens : un pour jouer, un pour suivre les résultats (podium et classement par bébé, actualisation toutes les 30 s).

#### Pronostics

- Chacun parie sur le genre, la date de naissance (par rapport au terme), le poids, la taille et les cheveux. Le créateur choisit les questions.
- Une seule participation par appareil ; après avoir voté, on voit la répartition des paris.
- Jumeaux, triplés… : la date est commune, les autres questions sont posées pour chaque bébé.
- Le créateur reçoit deux liens : un pour jouer, un pour suivre les résultats et saisir les vraies réponses après la naissance. Chaque joueur voit alors son score.

#### Mur de conseils

- Chacun épingle un conseil, une astuce ou un petit mot pour les futurs parents (texte, prénom facultatif, couleur du post-it).
- Pas de « une seule participation » ici : on peut revenir et en déposer autant qu’on veut. Ses propres conseils sont marqués « Ton conseil » et peuvent être retirés.
- Le mur se met à jour tout seul (toutes les 30 s) ; les plus récents en tête, « Voir les plus anciens » pour remonter.
- Le créateur reçoit un lien pour jouer, un lien pour modérer (bouton « Retirer » sur chaque conseil) et, au choix, un lien grand écran (idéal pour une baby shower).
- Stockage : voir « Compteurs » plus bas. Les conseils déjà lus sont gardés sur l’appareil, seul leur en-tête est relu.

### Annonce

Ces deux jeux n’utilisent aucun serveur : tout est dans le lien.

#### Message surprise

- Un message personnalisé (« Tu vas être mamie ! », « Veux-tu être le parrain ? »…) caché au choix :
  - dans une **carte à déplier** (on l’ouvre d’un tap) ;
  - sous un **flou** : on tapote ou on secoue le téléphone (comme l’œuf), le message devient net en 8 coups ;
  - dans une **bulle de savon** : on la touche 3 fois, ou on souffle dans le micro (bouton « Souffler dans le micro », niveau affiché). Le texte d’aide s’adapte à l’appareil (tactile ou non, micro disponible ou non).
- À la création : un lien par destinataire (« Pour qui ? » + message), des idées de messages en un tap, un petit mot en plus, une signature, un emoji et une palette de couleurs.

#### Faire-part

- Une enveloppe qu’on ouvre d’un tap : le rabat se soulève, la carte sort côté dos, puis se retourne d’elle-même côté texte ; le prénom tombe lettre par lettre et les détails apparaissent un à un.
- Un clic (ou le lien « Retourner la carte ») la retourne à nouveau, autant de fois qu’on veut.
- Prénom(s), date, heure, poids, taille, lieu, parents, phrase d’annonce, petit mot de la fin, emoji, palette. Tout est facultatif sauf le prénom.
- Deux photos facultatives : une ronde en haut de la carte (à la place de l’emoji) et une au dos de la carte. Sans photo de dos, le dos est décoré aux couleurs de la palette.
- Les photos sont des **liens** (https) vers des images déjà en ligne : on colle l’adresse directe de l’image, un aperçu vérifie qu’elle se charge. L’image n’est pas copiée dans le lien du faire-part : elle est chargée depuis son site à chaque ouverture (sans referrer), elle doit donc rester en ligne et publique. Si elle ne se charge pas, la carte retombe sur l’emoji ou le dos décoré. Les anciens liens qui contenaient la photo encodée (`&ph=` / `&pv=`) restent lisibles.

### Diffusion sur grand écran (tournoi, pronostics, mur de conseils)

- Case « Diffusion sur grand écran » à la création : un lien de plus, à ouvrir sur une télé ou un ordinateur. Le bouton « Diffuser sur grand écran » de la page des résultats y mène aussi.
- `&tv=1` : en-tête et pied de page masqués, textes en grand, bébés côte à côte, actualisation toutes les 15 s, heure de la dernière mise à jour, bouton plein écran, écran gardé allumé (Wake Lock). Le lien grand écran ne donne pas accès à la saisie des vraies réponses.

## Jumeaux, triplés…

Tous les jeux proposent le nombre de bébés (de 1 à 6) à la création.

- Jeux du genre : le genre de chaque bébé ; jeux du prénom : un prénom par bébé ; tournoi : une liste par bébé ; pronostics : les questions par bébé.
- Le jeu se joue en manches. À la fin d’une manche, le **message entre deux bébés** choisi par le créateur s’affiche (« Attends… ce n’est pas fini ! 👀 » par défaut), puis **le jeu du bébé suivant apparaît** en dessous.
- Chaque manche annonce son bébé (« C’est une fille 🎉 », « Trop hâte de rencontrer Louise »). À la fin, un récapitulatif reprend tous les bébés avec le message de réussite du créateur.
- Dans le lien, une valeur seule pour un bébé (les liens d’un seul bébé ne changent pas) et un tableau sinon : `g: [1, 2]`, `n: ["Louise", "Paul"]`, et `y` pour le message entre deux bébés.

## Mes liens

Chaque jeu créé est enregistré sur l’appareil, avec tous ses liens (à partager, résultats, résultats + vraies réponses). On les retrouve sur `#/my-links` (lien en pied de page, raccourci sur l’accueil). Rien n’est envoyé à un serveur.

Pour que l’enregistrement résiste le mieux possible (`js/store.js`) :

- chaque enregistrement est écrit à trois endroits : `localStorage` (`br-links`), une copie de secours (`br-links-bak`) et IndexedDB (`baby-roulette` / `kv`) ;
- chaque copie est un instantané complet numéroté : au démarrage, la plus récente qui est valide gagne et répare les autres (une suppression ne revient pas depuis une vieille copie) ;
- les écritures repartent de la copie la plus récente (un autre onglet compris), puis relisent ce qui a été écrit ; les onglets ouverts se mettent à jour entre eux ;
- le navigateur est prié de garder ces données (`navigator.storage.persist`) ;
- les liens lus ou importés sont contrôlés (adresse http(s) vers un jeu uniquement) ;
- l’export en fichier JSON reste la sauvegarde ultime (changement de téléphone, navigation privée, nettoyage du navigateur) ; l’import ajoute les liens sans doublon ;
- si rien n’a pu être enregistré, la fenêtre de création le dit et invite à copier le lien.

## Langues

Français, anglais, espagnol, allemand, italien, portugais et néerlandais. La langue du navigateur est utilisée par défaut ; le choix fait dans l’en-tête est mémorisé.

## Les liens partagés

Toute la configuration d’un jeu tient dans le lien : aucun compte, aucune base de données.

- Nouveau format : `#/<jeu>?d=<JSON en base64url>`.
- Ancien format (première version) : `genderReveal.html?q=…`, `wordle.html?q=…`, `nameTournament.html?q=…&result=true`. Ces adresses n’existent plus comme fichiers ; GitHub Pages sert alors `404.html`, qui redirige vers la nouvelle appli en gardant les données. Les anciens liens envoyés continuent donc de fonctionner.

| Jeu | Route | Données (`d`) |
|---|---|---|
| Bandit manchot | `#/gender-reveal` | `k: "slot"`, `g` (1 garçon, 2 fille), `t` titre, `b` / `f` symboles, `s` réussite, `x` échec |
| Motus | `#/name-reveal` | `k: "wordle"`, `n` prénom, `t`, `s`, `x`, `a` révélation après échec |
| Carte à gratter | `#/scratch-reveal` | `k: "scratch"`, `g`, `t`, `b` / `f`, `s` |
| Œuf surprise | `#/egg-reveal` | `k: "egg"`, `g`, `t`, `b` / `f`, `s` |
| Memory | `#/memory-reveal` | `k: "memory"`, `g`, `t`, `b` / `f`, `s` |
| Prénom flou | `#/blur-reveal` | `k: "blur"`, `n` prénom, `t`, `s`, `x`, `a` |
| Mots mêlés | `#/word-search` | `k: "words"`, `n` prénom, `t`, `s`, `w` autres mots, `z` graine de la grille |
| Tournoi | `#/name-tournament` | `k: "tour"`, `t`, `n` liste des prénoms, `u` identifiant des votes ; `&result=1` pour les résultats |
| Pronostics | `#/baby-pool` | `k: "pool"`, `t`, `q` questions, `d` date du terme (AAAA-MM-JJ), `u` identifiant, `c` nombre de bébés ; `&result=1&a=<code>` pour le lien du créateur, `&result=1&tv=1` pour le grand écran |
| Bonneteau | `#/cup-reveal` | `k: "cups"`, `g`, `t`, `b` / `f`, `s`, `x` |
| La roue | `#/wheel-reveal` | `k: "wheel"`, `g`, `t`, `b` / `f`, `s` |
| Anagramme | `#/anagram-reveal` | `k: "anagram"`, `n`, `t`, `s` |
| Roue des prénoms | `#/wheel-name` | `k: "wheelname"`, `n`, `w` autres prénoms de la roue, `t`, `s` |
| Le biberon | `#/bottle-reveal` | `k: "bottle"`, `n`, `t`, `s`, `x`, `a` |
| Mur de conseils | `#/advice-wall` | `k: "advice"`, `t`, `m` question posée, `u` identifiant ; `&result=1&a=<code>` pour modérer, `&result=1&tv=1` pour le grand écran |
| Message surprise | `#/announce` | `k: "msg"`, `o` destinataire, `m` message, `s` petit mot, `w` signature, `e` emoji, `v` (`card`, `blur`, `bubble`), `p` palette |
| Faire-part | `#/birth-card` | `k: "card"`, `n` prénom(s), `d` date (AAAA-MM-JJ), `h` heure (HH:MM), `w` poids (g), `l` taille (cm), `c` lieu, `f` parents, `m` phrase d’annonce, `x` mot de la fin, `e` emoji, `p` palette, `i` lien https de la photo du haut, `v` lien https de la photo du dos (anciens liens : `&ph=` / `&pv=` en base64url, lus seulement) |

Champs communs : `g` et `n` peuvent être des tableaux (plusieurs bébés), `y` message entre deux bébés, `p` palette des jeux du genre (`sage`, `sun`, `sea` ; absente = bleu et rose). Le tournoi accepte `n` en liste de listes (une par bébé) et `&tv=1` sur le lien des résultats.

Sans paramètre, chaque jeu s’ouvre en démo. `?create=1` ouvre directement le formulaire de création.

## Compteurs

Les vues des pages et les votes du tournoi passent par [countapi.mileshilliard.com](https://countapi.mileshilliard.com), avec les mêmes clés que la première version (les chiffres déjà comptés sont conservés) :

```
babyrouletteviews                  vues au total
babyrouletteviews<page>            vues par page (index, genderreveal, scratchreveal, eggreveal, memoryreveal,
                                   wordle, wordsearch, blurreveal, nametournament, babypool,
                                   cupreveal, wheelreveal, anagramreveal, wheelname,
                                   bottlereveal, advicewall, announce, birthcard,
                                   mylinks, about)
<identifiant du tournoi><prénom>   votes d’un prénom (bébé 1)
<identifiant>b<i>-<prénom>         votes d’un prénom pour le bébé n° i+1 (jumeaux…)
<identifiant><question><tranche>   pronostics d’une tranche (ex. …weight2 ; bébé 2 : …weightb12)
<identifiant>real<question>        vraie réponse : numéro de la tranche + 1 (0 = pas encore)
<identifiant>admin                 code du lien du créateur (pronostics, mur de conseils)
<identifiant>n                     mur de conseils : nombre de conseils déposés
<identifiant>c<i>_<k>              mur de conseils : morceau k du conseil i
<identifiant>h<i>                  mur de conseils : en-tête du conseil i (0 = retiré)
```

Le compteur ne garde que des nombres : pour le mur de conseils, chaque conseil (texte, prénom, couleur) est écrit en UTF-8 puis découpé en morceaux de 7 octets, chacun rangé comme un nombre (`js/advice.js`). Chaque conseil réserve son numéro avec `hit` (pas de collision entre deux personnes), les morceaux sont écrits avant l’en-tête (longueur × 2³² + somme de contrôle) : un conseil incomplet ou abîmé n’est jamais affiché.

Les statistiques sont visibles sur `#/about`.

## Héberger

Fichiers statiques, aucune compilation. Le dépôt se publie tel quel avec GitHub Pages (le fichier `CNAME` porte le domaine personnalisé). En local :

```bash
python3 -m http.server 8000
```

Le service worker (`sw.js`) garde une copie de l’appli pour l’ouvrir hors ligne ; il n’est actif qu’en HTTPS. Après une mise à jour importante, changer `CACHE` dans `sw.js`.

## Structure

```
index.html            page unique, navigation par #/…
404.html              redirection des anciennes adresses et des pages inconnues
css/style.css
js/app.js             navigation, en-tête, accueil, à propos, page introuvable
js/i18n.js            textes de l’interface (7 langues) et prénoms des démos
js/ui.js              éléments, fenêtres, champs, liens à partager, toasts
js/share.js           encodage et lecture des liens (nouveau et ancien format)
js/counter.js         compteurs de vues et de votes
js/effects.js         confettis et petit nuage
js/slot.js            bandit manchot
js/wordle.js          Motus
js/tournament.js      tournoi de prénoms
js/reveal.js          réglages communs aux révélations du genre
js/scratch.js         carte à gratter
js/egg.js             œuf surprise
js/memory.js          Memory
js/words.js           mots mêlés
js/blur.js            prénom flou
js/pool.js            pronostics
js/cups.js            bonneteau
js/wheel.js           roue (genre et prénom)
js/anagram.js         anagramme
js/multi.js           jumeaux, triplés… : manches, récapitulatif, champs de création
js/played.js          « déjà joué sur cet appareil » (tournoi, pronostics)
js/bottle.js          le biberon (pendu)
js/advice.js          mur de conseils
js/announce.js        message surprise (carte, flou, bulle de savon)
js/birthcard.js       faire-part
js/shake.js           secousses du téléphone (message flou)
js/tv.js              diffusion sur grand écran
js/store.js           liens créés gardés sur l’appareil (3 copies, export / import)
js/mylinks.js         page « Mes liens »
sw.js                 service worker : cache hors ligne
manifest.webmanifest  installation sur l’écran d’accueil
favicon.svg, favicon.ico, icons/
CNAME                 domaine personnalisé GitHub Pages
```

## Soutenir

[Soutenir via PayPal](https://www.paypal.com/donate/?hosted_button_id=MBLHARVDYVX2S)
