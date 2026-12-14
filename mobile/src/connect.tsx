// SPDX-License-Identifier: AGPL-3.0-only

import { useEffect, useRef, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { randomUUID } from "expo-crypto";
import { fetch } from "expo/fetch";
import { authenticate, client, endpoint, services, type Connection, type Credentials, type Service } from "./client";
import type { Profile } from "./history";
import { Button, Field, ink, mint, Panel, styles as s } from "./ui";

export function Connect({ previous, back, finish }: {
  previous?: Profile;
  back?: () => void;
  finish: (profile: Profile, credentials: Credentials) => Promise<void>;
}) {
  const [service, setService] = useState<Service>(previous?.service ?? "studio");
  const [address, setAddress] = useState(previous?.url ?? "");
  const [username, setUsername] = useState(previous?.username ?? "llmonhand");
  const [useKey, setUseKey] = useState(!!previous && !previous.username);
  const [secret, setSecret] = useState("");
  const [manual, setManual] = useState("");
  const [error, setError] = useState("");
  const [connecting, setConnecting] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const studio = service === "studio";
  const login = studio && !useKey;
  const custom = service === "custom";

  async function connect() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const timeout = setTimeout(() => controller.abort(), 30000);
    setConnecting(true);
    setError("");
    try {
      const connection: Connection = {
        id: previous?.id ?? randomUUID(), service, url: endpoint(service, address),
        username: login ? username.trim() : undefined,
      };
      if (!login && !secret.trim() && !custom) throw new Error("Enter an API key.");
      let credentials: Credentials = login
        ? await authenticate(fetch, connection, secret, controller.signal)
        : {token: secret.trim()};
      const api = client(fetch, connection, credentials, async next => { credentials = next; });
      const id = manual.trim();
      const models = !studio && id
        ? [{ id, display_name: id, provider: services[service].label, provider_id: null }]
        : await api.models(controller.signal);
      if (controller.signal.aborted) return;
      clearTimeout(timeout);
      await finish({ ...connection, models }, credentials);
    } catch (e) {
      setError(controller.signal.aborted ? "Connection timed out. Check your server and try again." :
        e instanceof Error ? e.message : "Connection failed.");
    } finally {
      clearTimeout(timeout);
      active.current = null;
      setConnecting(false);
    }
  }

  return (
    <Panel title={previous ? "Reconnect" : "Connect your models"} back={connecting ? undefined : back}>
      {!previous && (
        <>
          <View style={s.row}>
            <Image source={require("../assets/icon.png")} style={{height:60,width:60,borderRadius:14}} />
            <Text style={[s.hint,s.grow]}>Use a computer running llmOnHand, or connect directly to a model provider.</Text>
          </View>
          <View style={[s.row,{flexWrap:"wrap"}]}>
            {(Object.keys(services) as Service[]).map(key => (
              <Pressable key={key} accessibilityRole="button" accessibilityState={{selected: service === key}}
                disabled={connecting} style={[s.pill, key === service && {backgroundColor:mint}]}
                onPress={() => {
                  if (key === service) return;
                  setService(key); setSecret(""); setAddress(""); setManual(""); setError(""); setUseKey(false);
                }}>
                <Text style={[s.heading,{fontSize:15},service === key && {color:ink}]}>{services[key].label}</Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
      {(studio || custom)
        ? <Field label={custom ? "OpenAI-compatible base URL" : "Server address"}
            editable={!previous && !connecting} keyboardType="url" value={address} onChangeText={setAddress}
            placeholder={custom ? "https://ollama.example.org/v1" : "https://home.example.org"} />
        : <Text style={s.hint}>{services[service].url}</Text>}
      {login && <Field label="Username" value={username} onChangeText={setUsername}
        editable={!previous && !connecting} autoComplete="username" />}
      <Field label={login ? "Password" : custom ? "API key (optional)" : "API key"}
        key={service + String(login)} secureTextEntry value={secret} onChangeText={setSecret}
        editable={!connecting} autoComplete={login ? "current-password" : "off"} />
      {studio ? (
        <>
          {!previous && (
            <Pressable accessibilityRole="button" disabled={connecting}
              onPress={() => { setUseKey(!useKey); setSecret(""); setError(""); }}>
              <Text style={[s.hint,{color:mint}]}>{useKey ? "Sign in with a password" : "Use a local-model API key"}</Text>
            </Pressable>
          )}
          <Text style={s.hint}>{login
            ? "Sign in to use models available to your account. Your password is never saved."
            : "Server API keys can access local models only. Sign in with a password to use hosted connections."}</Text>
        </>
      ) : (
        <>
          <Field label="Chat model ID (optional)" value={manual} onChangeText={setManual} editable={!connecting}
            placeholder="Leave blank to list models" />
          <Text style={s.hint}>Use your own key. The selected endpoint receives your messages and may charge for usage. A manual ID skips discovery and is checked on first use.</Text>
        </>
      )}
      {error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      <Button title={connecting ? "Connecting…" : manual.trim() ? "Save connection" : "Find models"}
        onPress={connect} busy={connecting} icon="arrow-right" />
      <Text style={s.hint}>Only connect to servers you trust. Keys and sessions use your device’s secure storage. Chats are encrypted locally.</Text>
    </Panel>
  );
}
