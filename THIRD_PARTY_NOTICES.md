# Source and third-party notices

llmOnHand is an independent adaptation of [Unsloth at revision 58bf3f6](https://github.com/unslothai/unsloth/tree/58bf3f6a0c40cce9e3a98914254377d75da7de1a). Copyright 2023–present Daniel Han-Chen and the Unsloth team. Studio copyright 2026–present the Unsloth AI Inc. team. Original notices in source files apply.

On 2026-12-14 the llmOnHand contributors adapted the core and CLI namespaces, client identity, icons, localization, local storage paths, packaging, startup, desktop integration, model lookups, provider integration, and tests. Added the mobile client, authenticated mobile model discovery, source setup, project documentation and client checks. This change notice also covers adapted configuration, data and asset files without inline comments. The upstream Docker and JupyterLab image is not included.

- [Apache License 2.0](LICENSE) covers the core. [AGPL version 3](studio/LICENSE.AGPL-3.0) covers Studio. The [mobile app](mobile/) and source setup use [AGPL version 3](COPYING).
- Vendored components retain their own notices, including those under [the backend vendor directory](studio/backend/vendor/), [API documentation assets](studio/backend/assets/docs_ui/), [clef](llmonhand/_vendor/clef/) and [MoE kernels](llmonhand/kernels/moe/).
- Model identifiers, compatible runtime builds and optional training libraries retain their publishers' names so they can be located and used. Model weights and provider credentials are not included. Model licenses and service terms are separate from the client licenses.

This software is provided without warranty. See the linked licenses for the full terms.
