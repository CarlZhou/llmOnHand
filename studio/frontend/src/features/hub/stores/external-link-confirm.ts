// SPDX-License-Identifier: AGPL-3.0-only
// Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. See /studio/LICENSE.AGPL-3.0 Modified for llmOnHand on 2026-12-14.

import { openLink } from "@/lib/open-link";
import { create } from "zustand";
import { isTrustedLinkHost } from "./external-link-trust";

interface ExternalLinkConfirmStore {
  pendingUrl: string | null;
  request: (url: string) => void;
  dismiss: () => void;
}

export const useExternalLinkConfirm = create<ExternalLinkConfirmStore>((set) => ({
  pendingUrl: null,
  request: (url) => set({ pendingUrl: url }),
  dismiss: () => set({ pendingUrl: null }),
}));

export function isLlmOnHandSiteUrl(url: string): boolean {
  try {
    const target = new URL(url);
    return (
      target.origin === "https://github.com" &&
      !target.username &&
      !target.password &&
      /^\/CarlZhou\/llmOnHand\/?$/i.test(target.pathname)
    );
  } catch {
    return false;
  }
}

export function confirmExternalLink(url: string): boolean {
  const trimmed = url?.trim() ?? "";
  if (!trimmed || trimmed.startsWith("#")) return false;
  const lower = trimmed.toLowerCase();
  if (
    !lower.includes("://") &&
    !lower.startsWith("//") &&
    !lower.startsWith("mailto:")
  ) {
    return false;
  }
  if (isLlmOnHandSiteUrl(trimmed) || isTrustedLinkHost(trimmed)) {
    return openLink(trimmed);
  }
  useExternalLinkConfirm.getState().request(trimmed);
  return true;
}
