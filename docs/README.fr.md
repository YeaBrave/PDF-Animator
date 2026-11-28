# PDF Animator

**Transformez les points clés de vos documents en images claires.**

[English](../README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [Deutsch](README.de.md) · Français · [Español](README.es.md)

![Espace de travail réel](assets/workbench.png)

[▶ Product montage · MP4](assets/product-demo.mp4)

Un atelier local pour importer des PDF et des images, annoter les passages utiles et produire des vidéos guidées par des mouvements de caméra. Disponible en version web locale et en applications natives macOS et Windows.

## Fonctionnalités

- Import et ajout de PDF, JPEG, PNG et SVG statiques autonomes. Les originaux ne sont pas modifiés.
- 13 préréglages de caméra et des plans ancrés dans les coordonnées de la page.
- Surlignage, soulignement, cadre, flèche, texte, projecteur plein cadre et pastilles numérotées.
- Déplacement direct des annotations; taille et contour du texte, épaisseur, opacité et adoucissement réglables.
- Timeline magnétique : les bords modifient la durée du mouvement complet; le corps du clip sert au réordonnancement. Les plans suivants restent jointifs.
- 1080/4K, quatre formats, 60 i/s. H.264 MP4 ou ProRes 4444 MOV avec véritable canal alpha.
- Anglais, chinois, japonais, allemand, français et espagnol. L’anglais est la langue initiale.

![Interaction réelle](assets/workflow.gif)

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
