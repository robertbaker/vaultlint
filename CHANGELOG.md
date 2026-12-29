# Changelog

## [1.9.0](https://github.com/robertbaker/vaultlint/compare/v1.8.2...v1.9.0) (2026-12-29)

### Features

- **site:** add Open Web App header link and scroll behavior ([03c23ec](https://github.com/robertbaker/vaultlint/commit/03c23ec483007ba134ac790cb5674eb918d40813))

### Bug Fixes

- **cli:** normalize Windows env keys in vendor runner ([571e2d5](https://github.com/robertbaker/vaultlint/commit/571e2d5982a944c97810698178beb2497c9ac960))
- **duplicates:** keep conflicting 2FA logins separate and harden push refresh ([5115d29](https://github.com/robertbaker/vaultlint/commit/5115d2955c92a23f93f9a1d35111f1d80ea2027c))
- **vault-formats:** preserve whitespace-only CSV rows ([cd38a53](https://github.com/robertbaker/vaultlint/commit/cd38a53d959beedf3ad36b3a58089db8d43a3d12))
- **vault-ops:** count removed duplicate URIs when normalizing ([d90cb32](https://github.com/robertbaker/vaultlint/commit/d90cb3234da6025e551c480e42f833fa021571a6))
- **web:** harden explorer sorting, selection, and edit dialog ([31fa8b1](https://github.com/robertbaker/vaultlint/commit/31fa8b16228bb55b026ed718efd7d1ee6eea9250))

## [1.8.2](https://github.com/robertbaker/vaultlint/compare/v1.8.1...v1.8.2) (2026-12-21)

### Bug Fixes

- **migration:** never pair items of different types on a shared ID ([6c59cfa](https://github.com/robertbaker/vaultlint/commit/6c59cfa9dfbfcce8ff48370609a520a2a8ff8696))

## [1.8.1](https://github.com/robertbaker/vaultlint/compare/v1.8.0...v1.8.1) (2026-12-21)

### Bug Fixes

- **a11y:** add WCAG 2.4.11 scroll-padding for sticky header and mobile nav ([69a29e9](https://github.com/robertbaker/vaultlint/commit/69a29e999af4ab838de4d1e7b5a07a77486ecd54))
- CSV edge cases, mailto redaction, normalize dedupe, strict JSON content type ([8ab8050](https://github.com/robertbaker/vaultlint/commit/8ab8050e4af0ee28df735d169cc119003936eafe))
- improve folder path handling and add tests for export fidelity and edge cases ([24a2df0](https://github.com/robertbaker/vaultlint/commit/24a2df02ca2c108110a5ce06796e5ca1e9e85fce))
- **ui:** align web index.html dark theme-color with brand token ([b6ab60d](https://github.com/robertbaker/vaultlint/commit/b6ab60d2dd93bcebe9d3eeb4c95ffc680d4780cd))
- **ui:** avoid interactive card cursor styling on plain div ([9968897](https://github.com/robertbaker/vaultlint/commit/9968897b67abcda06f78884d62c7fe9332c9a382))
- **ui:** fix hlm-native-select aria-label binding and touch targets in migration panel ([893b532](https://github.com/robertbaker/vaultlint/commit/893b532851a8d8c9f3bdc14974d9743075d7ec75))
- **ui:** raise cozy and compact density font-size floors in house-tokens ([e5ef0c7](https://github.com/robertbaker/vaultlint/commit/e5ef0c7ca4b89b00ea10707b9361592c65adbd2c))
- **ui:** wave-5 docs, primitive contrast, target sizes, and aria fixes ([8570dd9](https://github.com/robertbaker/vaultlint/commit/8570dd96e6699154969c7050b63247c439e604a2))
- **ui:** wave-6 label-in-name, touch targets, and docs parity ([cba1f5e](https://github.com/robertbaker/vaultlint/commit/cba1f5ea3f66f23d49a848a62a7c8fee11165467))
- **ui:** wave-7 micro-text, header touch targets, and native-select aria-label binding ([2e184b6](https://github.com/robertbaker/vaultlint/commit/2e184b673b6a21e41b1eab630b9ef99a41f06d4a))
- **ui:** wave-8 eliminate remaining micro-text and translucent dark destructive ([2b1528b](https://github.com/robertbaker/vaultlint/commit/2b1528b6b3beb820f1273155b78297fc7de7651b))

## [1.8.0](https://github.com/robertbaker/vaultlint/compare/v1.7.0...v1.8.0) (2026-12-20)

### Features

- **site:** refresh docs content, changelog and Starwind UI styling ([d1cb3d6](https://github.com/robertbaker/vaultlint/commit/d1cb3d64084ec8a54103f60049927b305dbda2a7))
- **ui:** polish site and web UI/UX, contrast, and accessibility ([fd5cde3](https://github.com/robertbaker/vaultlint/commit/fd5cde31ae073e3f214e2a20c49fee7f4f17bb01))
- **web:** add vault dashboard and motion accessibility ([281f700](https://github.com/robertbaker/vaultlint/commit/281f700837c6e1b4e7886e3a3f383b7e0c6dea82))
- **web:** enhance vault explorer and statistics dashboard ([4cb47f7](https://github.com/robertbaker/vaultlint/commit/4cb47f771947725dc9c430442bf7f621fb1d5bee))
- **web:** improve accessibility and enhance user feedback ([6f108f3](https://github.com/robertbaker/vaultlint/commit/6f108f36484865abcc6c6ff3a926fb1edc64e679))
- **web:** polish feature panels and app shell ([ce9dd3e](https://github.com/robertbaker/vaultlint/commit/ce9dd3e500cc813cf96ca07c50e9faf869be6f6c))
- **web:** round 2 UI/UX overhaul across dashboard, explorer, duplicates and analysis panels ([2ba3ed8](https://github.com/robertbaker/vaultlint/commit/2ba3ed808decf7ce7b211934a8fc2696e9de8730))
- **web:** update Spartan UI primitives, shared components and global styles ([246b3f1](https://github.com/robertbaker/vaultlint/commit/246b3f1d0b4ba19d08c8300b9633c370fa49bc5a))

### Bug Fixes

- **ai:** improve assistant loop, markdown rendering and http client ([752959a](https://github.com/robertbaker/vaultlint/commit/752959a3e319b88698095bb32415912eeb84787b))
- **cli:** address vendor CLI, web server, AI and duplicate service bugs ([feb0048](https://github.com/robertbaker/vaultlint/commit/feb0048b87a9d63f691fc9f8f22fbd9f4e228757))
- resolve bugs across AI assistant, adapters, CLI, and Web UI ([c70f414](https://github.com/robertbaker/vaultlint/commit/c70f4149ae648b7c74075aa36bbf5753f57162b5))
- **ui:** align mobile h1, brand dark theme-color, cli docs, and ai aria-busy ([85af8c2](https://github.com/robertbaker/vaultlint/commit/85af8c233981b7f0c434d17badcddf99b74adb6b))
- **ui:** polish semantic lists, touch targets, and table wrapping ([eee7c83](https://github.com/robertbaker/vaultlint/commit/eee7c838a1cf431e90a9d68b0cd7353fa48ebfe7))
- **ui:** resolve wave-2 accessibility, contrast, and guard bugs ([1e1d969](https://github.com/robertbaker/vaultlint/commit/1e1d969c35ce3b3604e9aa07e30204f98db1ec4d))
- **vault-formats:** correct enpass, keepass, keeper, 1password, proton pass and roboform adapters ([1a79d3f](https://github.com/robertbaker/vaultlint/commit/1a79d3fb4903d47befc2699d805dd8b94debaf3a))
- **vault-ops:** harden aegis import, duplicate grouping, lint and URI handling ([5093cfd](https://github.com/robertbaker/vaultlint/commit/5093cfd963a40e01cf6b31cd49b9dde788aaf222))
- **web:** fix vault store, assistant and draft services and feature panels ([b440356](https://github.com/robertbaker/vaultlint/commit/b440356d158c1f6e39b4ad53616053ef94e996af))

## [1.7.0](https://github.com/robertbaker/vaultlint/compare/v1.6.0...v1.7.0) (2026-12-15)

### Features

- introduce AI chat assistant and new mcp tools ([26959fa](https://github.com/robertbaker/vaultlint/commit/26959fa281f046a34e975c3e17380fc614fd6c55))

### Bug Fixes

- address complex bugs identified in bug hunt ([e842181](https://github.com/robertbaker/vaultlint/commit/e842181a0e709f74059ccfc3a50dd23076ff0738))
- resolve 22 bugs found in bug hunt ([3929ca1](https://github.com/robertbaker/vaultlint/commit/3929ca1f5b7d9b541dbbb340043df6fb8d893c39))

## [1.6.0](https://github.com/robertbaker/vaultlint/compare/v1.5.0...v1.6.0) (2026-12-11)

### Features

- Add MCP server support for agent access ([650755f](https://github.com/robertbaker/vaultlint/commit/650755f7436a17ebe330281ff077f12218cfbe42))

## [1.5.0](https://github.com/robertbaker/vaultlint/compare/v1.4.0...v1.5.0) (2026-11-27)

### Features

- **web:** polish stat tile hover, dropzone ring, and migration review tile ([1f27a52](https://github.com/robertbaker/vaultlint/commit/1f27a524f2e101bf775e42f43b472a000ddce25b))

### Bug Fixes

- **site:** underline changelog version links and restore link spacing ([3e63f0f](https://github.com/robertbaker/vaultlint/commit/3e63f0f0e38bc349212d582f0a6129e24d25799e))

## [1.4.0](https://github.com/robertbaker/vaultlint/compare/v1.3.0...v1.4.0) (2026-11-26)

### Features

- **web:** add network aria-busy, activity match count, and sort hints ([4c4fe94](https://github.com/robertbaker/vaultlint/commit/4c4fe94b5a6883f694d8e048187d8cb2e6093aff))
- **web:** polish lint filter a11y, explorer empty/bulk states, and undo shortcuts ([56090ec](https://github.com/robertbaker/vaultlint/commit/56090ec46a6d2e412c4189746dd92e3571471454))

## [1.3.0](https://github.com/robertbaker/vaultlint/compare/v1.2.0...v1.3.0) (2026-11-25)

### Features

- **web:** highlight selected rows, streamline header menu, and label security ring ([2868e26](https://github.com/robertbaker/vaultlint/commit/2868e26cae98f49246c7449f5bb4467c8f99654a))

## [1.2.0](https://github.com/robertbaker/vaultlint/compare/v1.1.0...v1.2.0) (2026-11-25)

### Features

- **web:** unify session controls, mobile nav spacing, and AI card baselines ([3318ea6](https://github.com/robertbaker/vaultlint/commit/3318ea65c72e889d8435e41f068192e49fe0906b))

### Bug Fixes

- **web:** resolve select arrows, theme toggle icons, toast overlap, and paint lag ([24a1a10](https://github.com/robertbaker/vaultlint/commit/24a1a10c7f3327988e1fbd79ad380d85667e6745))

## [1.1.0](https://github.com/robertbaker/vaultlint/compare/v1.0.1...v1.1.0) (2026-11-25)

### Features

- **web:** finish pluralizing store notifications and polish coverage close button ([c21f823](https://github.com/robertbaker/vaultlint/commit/c21f8233f542e8dce33399792954fb0bc5adebe8))
- **web:** improve UI/UX across landing, explorer, and review panels ([9d587aa](https://github.com/robertbaker/vaultlint/commit/9d587aa79c7766331aae9a0606a7517f47e07747))
- **web:** polish changelog accordions and pluralize UI copy ([62b8f0a](https://github.com/robertbaker/vaultlint/commit/62b8f0a5e4745704d95c5cc385b8e18fea44b41f))
- **web:** polish lint accordions, password strength meter, and AI actions ([c22be7a](https://github.com/robertbaker/vaultlint/commit/c22be7ab585394ec36d36bcbd2b0ea0c646f4ab5))
- **web:** remove duplicate footer landmark and polish copy ([7fb52de](https://github.com/robertbaker/vaultlint/commit/7fb52deb191cab50c8cb131867c60a26d0ea9020))

## 1.0.1 (2026-11-23)

### Bug Fixes

- **styles:** adjust main frame padding for sticky header ([0b97dc4](https://github.com/robertbaker/vaultlint/commit/0b97dc485929ea33302a8496e0d9332e416eed7a))

All notable changes to this project will be documented in this file.

The format is based on [Conventional Commits](https://www.conventionalcommits.org/), and this project adheres to [Semantic Versioning](https://semver.org/).

## Unreleased

### Added

- Added Enpass JSON/login CSV, Keeper JSON, and RoboForm CSV adapters; expanded NordPass CSV mappings.
- Added Zod validation and a complete developer reference for all 20 supported format adapters.
- Documented that encrypted Bramble backups must be exported through KeePassXC before vaultlint can read them.
