# PDF Animator

**Transformez les points clés de vos documents en images claires.**

[English](../README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [Deutsch](README.de.md) · Français · [Español](README.es.md)

Un atelier local pour importer des PDF et des images, annoter les passages utiles et produire des vidéos guidées par des mouvements de caméra. Disponible en version web locale et en applications natives macOS et Windows.

## Télécharger et démarrer

Choisissez votre appareil. **Les applications de bureau incluent leurs composants : aucune installation séparée de Node.js, Python, navigateur ou FFmpeg n’est nécessaire.**

| Appareil | Téléchargement direct | Démarrage |
|---|---|---|
| **Windows 10/11 · 64 bits** | **[Installateur Windows (.exe)](https://github.com/YeaBrave/PDF-Animator/releases/latest/download/PDF-Animator-Windows-x64-Setup.exe)** | Exécutez l’installateur, puis ouvrez PDF Animator depuis le menu Démarrer. |
| **Mac · Apple silicon (M1 / M2 / M3 / M4 / M5…)** | **[Version Apple silicon (.dmg)](https://github.com/YeaBrave/PDF-Animator/releases/latest/download/PDF-Animator-macOS-Apple-Silicon.dmg)** | Ouvrez l’image disque, glissez l’app dans Applications et lancez-la. |
| **Mac · Intel** | **[Version Intel (.dmg)](https://github.com/YeaBrave/PDF-Animator/releases/latest/download/PDF-Animator-macOS-Intel.dmg)** | Ouvrez l’image disque, glissez l’app dans Applications et lancez-la. |
| **Web · exécution locale** | **[Installer la version web](INSTALL.md#web)** | Configuration initiale, avec un agent de code si souhaité. |

Pour identifier votre Mac : **menu Apple → À propos de ce Mac**. « Puce : Apple M… » signifie Apple silicon ; « Processeur : Intel… » signifie Intel. [Guide d’installation](INSTALL.md) · [Tous les téléchargements](https://github.com/YeaBrave/PDF-Animator/releases/latest)

Si l’application vous aide, [soutenez le projet avec une Star ⭐](https://github.com/YeaBrave/PDF-Animator/stargazers).

[![Aperçu animé du produit](assets/product-overview.gif)](assets/product-demo.mp4)

[Voir le film complet · 64 secondes](assets/product-demo.mp4)

### Voir les animations

| Mouvements de caméra | Annotations ciblées | Composition de documents |
|---|---|---|
| ![Mouvements de caméra](assets/demo-camera.gif) | ![Annotations ciblées](assets/demo-highlight.gif) | ![Composition de documents](assets/demo-layout.gif) |

### L’espace de travail

**English**

![English](assets/workbench.png)

**简体中文**

![简体中文](assets/workbench-zh.png)

Changez la langue en haut de l’app. Le document importé conserve sa langue d’origine.

## Fonctionnalités

- Import et ajout de PDF, JPEG, PNG et SVG statiques autonomes. Les originaux ne sont pas modifiés.
- 13 préréglages de caméra et des plans ancrés dans les coordonnées de la page.
- Surlignage, soulignement, cadre, flèche, texte, projecteur plein cadre et pastilles numérotées.
- Déplacement direct des annotations; taille et contour du texte, épaisseur, opacité et adoucissement réglables.
- Timeline magnétique : les bords modifient la durée du mouvement complet; le corps du clip sert au réordonnancement. Les plans suivants restent jointifs.
- 1080/4K, quatre formats, 60 i/s. H.264 MP4 ou ProRes 4444 MOV avec véritable canal alpha.
- Anglais, chinois, japonais, allemand, français et espagnol. L’anglais est la langue initiale.

### Des sorties transparentes à composer

| Pile de pages | Mur de documents |
|---|---|
| ![Pile de pages](assets/alpha-stack.gif) | ![Mur de documents](assets/alpha-wall.gif) |
| **Mise en page de revue** | **Format portrait** |
| ![Mise en page de revue](assets/alpha-journal.gif) | ![Format portrait](assets/alpha-portrait.gif) |

Ces GIF utilisent le véritable canal alpha exporté sur différents arrière-plans : ni fond vert, ni damier incrusté. Les GIF servent d’aperçu ; l’export transparent est un **MOV ProRes 4444**.

## Démarrer la version web

Prérequis : Node.js 22.22.3 de la branche 22.x, Chrome/Edge, FFmpeg et ffprobe. Dans le dossier source :

~~~sh
npm ci
npm run prepare:assets
npm run build:runtime
npm run build
npm start
~~~

Ouvrez http://127.0.0.1:5201/. Gardez le service sur l’interface locale, sans exposition publique.

Vous pouvez confier l’installation à un agent de code : demandez-lui de lire README.md, docs/BUILD.md et THIRD_PARTY_NOTICES.md, vérifier les prérequis puis exécuter ces commandes. Il doit préserver les données existantes et indiquer l’URL réellement démarrée.

## Votre première vidéo

1. Importez les documents et images, puis sélectionnez les pages.
2. Déplacez les cartes pour définir l’ordre d’entrée.
3. Cliquez sur une page ou un outil; utilisez la molette pour zoomer et le bouton central pour déplacer la vue.
4. Annotez le contenu réel. La sélection est partagée entre la liste, le canevas et la timeline.
5. Tirez les bords pour régler la durée et le corps du clip pour changer l’ordre. Le contenu n’est pas rogné.
6. Prévisualisez, choisissez qualité, format et destination, puis exportez.

Delete/Backspace supprime l’annotation sélectionnée. Cmd/Ctrl+Z annule; Cmd/Ctrl+Shift+Z ou Ctrl+Y rétablit. Les champs de texte conservent les raccourcis habituels. Un nouvel import web ouvre un nouvel historique.

## Applications natives et ressources

macOS 13+ sur Apple silicon ou Intel; Windows 10/11 x64. Les versions natives ne sont pas des enveloppes WebView. Les chemins GPU dépendent du matériel, du pilote et du codec. CUDA Toolkit n’est pas nécessaire; la compression ProRes reste effectuée par le CPU.

[Guide](USER_GUIDE.md) · [Compilation](BUILD.md) · [Contribuer](../CONTRIBUTING.md) · [Remerciements](ACKNOWLEDGMENTS.md)

Le code propre au projet est sous licence [MIT](../LICENSE). Les dépendances gardent leurs licences; Remotion utilise notamment sa licence Free/Company. Consultez les [mentions tierces](../THIRD_PARTY_NOTICES.md).

Maintenance : [YeaBrave](https://github.com/YeaBrave).
