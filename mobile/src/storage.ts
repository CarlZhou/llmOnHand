// SPDX-License-Identifier: AGPL-3.0-only

import * as SecureStore from "expo-secure-store";
import { aesDecryptAsync, aesEncryptAsync, AESEncryptionKey, AESSealedData } from "expo-crypto";
import SQLite from "expo-sqlite/kv-store";
import type { Credentials } from "./client";
import { empty, type Library } from "./history";

const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const historyKey = "llmonhand.history-key.v1";
const libraryName = "llmonhand.library.v1";
const credentialName = (id: string) => "llmonhand.connection." + id;

export async function getCredentials(id: string): Promise<Credentials> {
  const value = await SecureStore.getItemAsync(credentialName(id), options);
  if (!value) throw new Error("Credentials unavailable. Please reconnect.");
  return JSON.parse(value);
}

export function setCredentials(id: string, value: Credentials) {
  return SecureStore.setItemAsync(credentialName(id), JSON.stringify(value), options);
}

export function deleteCredentials(id: string) {
  return SecureStore.deleteItemAsync(credentialName(id), options);
}

async function openKey(create: boolean) {
  const stored = await SecureStore.getItemAsync(historyKey, options);
  if (stored) return AESEncryptionKey.import(stored, "base64");
  if (!create) throw new Error("Missing encryption key");
  const key = await AESEncryptionKey.generate();
  await SecureStore.setItemAsync(historyKey, await key.encoded("base64"), options);
  return key;
}

export async function load(): Promise<Library> {
  const encrypted = await SQLite.getItemAsync(libraryName);
  if (!encrypted) return empty;
  const bytes = await aesDecryptAsync(AESSealedData.fromCombined(encrypted), await openKey(false));
  return JSON.parse(new TextDecoder().decode(bytes));
}

// Serialize writes so an older encryption task cannot overwrite a newer deletion.
// Save one coherent snapshot only after a chat turn or a connection change.
let writes = Promise.resolve();
export function save(library: Library) {
  const next = writes.then(async () => {
    const json = new TextEncoder().encode(JSON.stringify(library));
    const encrypted = await aesEncryptAsync(json, await openKey(true));
    await SQLite.setItemAsync(libraryName, await encrypted.combined("base64"));
  });
  writes = next.catch(() => {});
  return next;
}
