# SPDX-License-Identifier: AGPL-3.0-only
# Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. See /studio/LICENSE.AGPL-3.0 Modified for llmOnHand on 2026-12-14.

import sys

# Match the console-script setup before importing commands.
if __name__ == "__main__":
    sys.argv[0] = "llmonhand"

from llmonhand_cli import app

if __name__ == "__main__":
    app()
