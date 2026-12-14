// SPDX-License-Identifier: AGPL-3.0-only

import type { Connection, Message, Model } from "./client.ts";

export type Profile = Connection & { models: Model[] };
export type Thread = { id: string; profileId: string; model: Model; messages: Message[]; updated: number };
export type Library = { profiles: Profile[]; threads: Thread[] };
export const empty: Library = { profiles: [], threads: [] };

export function sameModel(a: Model, b: Model) {
  return a.id === b.id && a.provider_id === b.provider_id;
}

// A chat stays bound to its original connection and model. Switching providers
// never forwards an old transcript without the user starting a new chat.
export function record(library: Library, thread: Thread): Library {
  return { ...library, threads: [thread, ...library.threads.filter(t => t.id !== thread.id)] };
}

export function forget(library: Library, id: string): Library {
  return {
    profiles: library.profiles.filter(p => p.id !== id),
    threads: library.threads.filter(t => t.profileId !== id),
  };
}
