// SPDX-License-Identifier: AGPL-3.0-only
// Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. See /studio/LICENSE.AGPL-3.0 Modified for llmOnHand on 2026-12-14.

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { GreetingIcon, GreetingStyle } from "../greeting";

export type AvatarShape = "circle" | "rounded";
export const PROFILE_TEXT_MAX_LENGTH = 200;

export interface UserProfileState {
  displayName: string;
  nickname: string;
  avatarDataUrl: string | null;
  avatarShape: AvatarShape;
  showGreetingGlyph: boolean;
  greetingStyle: GreetingStyle;
  greetingIcon: GreetingIcon;
  greetingIconDataUrl: string | null;
  greetingText: string;
  greetingImageDataUrl: string | null;
  setDisplayName: (displayName: string) => void;
  setNickname: (nickname: string) => void;
  setAvatarDataUrl: (avatarDataUrl: string | null) => void;
  setAvatarShape: (avatarShape: AvatarShape) => void;
  setShowGreetingGlyph: (showGreetingGlyph: boolean) => void;
  setGreeting: (
    patch: Partial<
      Pick<
        UserProfileState,
        | "showGreetingGlyph"
        | "greetingStyle"
        | "greetingIcon"
        | "greetingIconDataUrl"
        | "greetingText"
        | "greetingImageDataUrl"
      >
    >,
  ) => void;
}

export const useUserProfileStore = create<UserProfileState>()(
  persist(
    (set) => ({
      displayName: "",
      nickname: "",
      avatarDataUrl: null,
      avatarShape: "circle",
      showGreetingGlyph: true,
      greetingStyle: "text",
      greetingIcon: "glyph",
      greetingIconDataUrl: null,
      greetingText: "",
      greetingImageDataUrl: null,
      setDisplayName: (displayName) => set({ displayName }),
      setNickname: (nickname) => set({ nickname }),
      setAvatarDataUrl: (avatarDataUrl) => set({ avatarDataUrl }),
      setAvatarShape: (avatarShape) => set({ avatarShape }),
      setShowGreetingGlyph: (showGreetingGlyph) => set({ showGreetingGlyph }),
      setGreeting: (patch) => set(patch),
    }),
    { name: "llmonhand_user_profile" },
  ),
);

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (
      event.key === useUserProfileStore.persist.getOptions().name &&
      event.newValue !== null
    ) {
      void useUserProfileStore.persist.rehydrate();
    }
  });
}
