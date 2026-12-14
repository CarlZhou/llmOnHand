// SPDX-License-Identifier: AGPL-3.0-only
// Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. See /studio/LICENSE.AGPL-3.0 Modified for llmOnHand on 2026-12-14.

export const AUTH_SESSION_CLEARED_EVENT = "llmonhand:auth-session-cleared";
export const AUTH_SESSION_MARK_KEY = "llmonhand_auth_session_mark";
export const AUTH_TOKEN_KEY = "llmonhand_auth_token";

let epoch = 0;

export function getAuthSessionEpoch(): number {
  return epoch;
}

export function setAuthSessionEpochForTest(next: number): void {
  epoch = next;
}
