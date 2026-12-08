# Contributing

Thanks for helping make document-based storytelling clearer.

1. Read README.md, docs/BUILD.md, and THIRD_PARTY_NOTICES.md.
2. Describe the user-visible problem before proposing a new dependency.
3. Keep page coordinates, motion timing, preview and export consistent.
4. Verify changes on the affected platform. A cross-build or compatibility-layer run is not the same as a physical GPU test.
5. Add translations for English, Chinese, Japanese, German, French, and Spanish when changing UI text.
6. Use a non-sensitive PDF or image for a reproducible example.

Never commit user documents, .literature-final-data, local paths, credentials, caches, node_modules, generated composition bundles, dist, recordings of development, or exported videos. Deliberately curated documentation media are the exception.

For bugs, include app/source version, OS, architecture, GPU/driver when relevant, reproduction steps, expected/actual behavior, and a minimal sanitized source. Review screenshots before attaching them.

Keep third-party license notices intact. Repository-facing changes should not contain internal implementation history or repair diaries.

## Local workspace

Installers, verification output, project archives and backups live in ignored directories (`_材料/` in the operator's working copy). They never enter a commit. `git clean -xdf` removes every ignored directory at once, including `node_modules/` and `_材料/`; do not run it in a working copy that still holds local material.
