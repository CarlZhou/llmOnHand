// SPDX-License-Identifier: AGPL-3.0-only

import { randomUUID } from "expo-crypto";
import { fetch } from "expo/fetch";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, BackHandler, Pressable, Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Chat } from "./src/chat";
import { client, services, type Model } from "./src/client";
import { Connect } from "./src/connect";
import { empty, forget, record, sameModel, type Library, type Profile, type Thread } from "./src/history";
import * as storage from "./src/storage";
import { Button, danger, Field, IconButton, line, mint, Panel, styles as s } from "./src/ui";

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Workspace />
    </SafeAreaProvider>
  );
}

function Workspace() {
  const [library, setLibrary] = useState<Library>(empty);
  const [thread, setThread] = useState<Thread>();
  const [screen, setScreen] = useState<"loading" | "locked" | "chat" | "connect" | "models" | "history">("loading");
  const [profileId, setProfileId] = useState("");
  const [reconnect, setReconnect] = useState(false);
  const profile = library.profiles.find(p => p.id === profileId);
  const current = library.profiles.find(p => p.id === thread?.profileId);

  async function load() {
    setScreen("loading");
    try {
      const data = await storage.load();
      setLibrary(data);
      setThread(data.threads[0]);
      setProfileId(data.threads[0]?.profileId ?? data.profiles[0]?.id ?? "");
      setScreen(data.threads.length ? "chat" : data.profiles.length ? "models" : "connect");
    } catch {
      setScreen("locked");
    }
  }
  useEffect(() => { void load(); }, []);

  function update(data: Library) {
    setLibrary(data);
    void storage.save(data).catch(() => {
      Alert.alert("Can’t save changes", "Device storage may be full or locked. Changes may be lost on restart.");
    });
  }

  function goBack() {
    if (screen === "history" && thread) setScreen("chat");
    else if (screen === "connect" && reconnect) setScreen("models");
    else setScreen("history");
  }

  const canGoBack = library.profiles.length && (screen === "models" || screen === "connect" || (screen === "history" && thread));
  useEffect(() => {
    if (!canGoBack) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => { goBack(); return true; });
    return () => subscription.remove();
  });

  function select(next: Thread) {
    setThread(next);
    setProfileId(next.profileId);
    setScreen("chat");
  }
  function models(next: Profile) {
    setProfileId(next.id);
    setScreen("models");
  }
  function start(next: Profile, model: Model) {
    select({ id: randomUUID(), updated: Date.now(), model, profileId: next.id, messages: [] });
  }
  function remove(next: Profile) {
    Alert.alert("Remove connection?", "This deletes its saved credentials and chats on this device. It leaves other sessions signed in.", [
      { text:"Cancel",style:"cancel" },
      { text:"Remove",style:"destructive",onPress:async () => {
        try {
          await storage.deleteCredentials(next.id);
        } catch {
          Alert.alert("Could not remove credentials", "Unlock your device and try again.");
          return;
        }
        const data = forget(library, next.id);
        update(data);
        if (next.id === thread?.profileId) setThread(undefined);
        setReconnect(false);
        setScreen(data.profiles.length ? "history" : "connect");
      } },
    ]);
  }
  function deleteChat(next: Thread) {
    Alert.alert("Delete this chat?", "The conversation will be removed from this device.", [
      { text:"Cancel",style:"cancel" },
      { text:"Delete",style:"destructive",onPress:() => {
        update({ ...library,threads:library.threads.filter(t => t.id !== next.id) });
        if (next.id === thread?.id) setThread(undefined);
      } },
    ]);
  }

  if (screen === "loading") return <View style={[s.page,{justifyContent:"center"}]}><ActivityIndicator color={mint}/></View>;
  if (screen === "locked") return (
    <Panel title="Couldn’t open your chats">
      <Text style={s.body}>Unlock your device and try again. Your saved library hasn’t been changed.</Text>
      <Button title="Retry" icon="refresh-cw" onPress={load}/>
    </Panel>
  );
  if (screen === "connect") return (
    <Connect previous={reconnect ? profile : undefined} back={canGoBack ? goBack : undefined}
      finish={async (next, credentials) => {
        await storage.setCredentials(next.id, credentials);
        update({...library, profiles:[next,...library.profiles.filter(p => p.id !== next.id)]});
        setReconnect(false);
        models(next);
      }}/>
  );
  if (screen === "models" && profile) return (
    <ModelPicker profile={profile} back={goBack}
      onRefresh={next => update({...library,profiles:library.profiles.map(p => p.id === next.id ? next : p)})}
      reconnect={() => {setReconnect(true);setScreen("connect");}}
      remove={() => remove(profile)}
      select={model => {
        if (thread && profile.id === thread.profileId && sameModel(thread.model,model)) select(thread);
        else start(profile,model);
      }} />
  );
  if (screen === "chat" && current && thread) return (
    <Chat key={thread.id} profile={current} thread={thread}
      onRecord={next => {setThread(next);update(record(library,next));}}
      history={() => setScreen("history")} start={() => start(current,thread.model)}
      models={() => models(current)} />
  );
  return (
    <Panel title="Chats" back={thread ? goBack : undefined}>
      <Text style={s.label}>CONNECTIONS</Text>
      {library.profiles.map(p => (
        <Pressable key={p.id} style={[s.item,s.row]} accessibilityRole="button" onPress={() => models(p)}>
          <View style={s.grow}>
            <Text style={s.heading}>{services[p.service].label}</Text>
            <Text style={s.hint} numberOfLines={1}>{identity(p)}</Text>
          </View>
          <Text style={[s.hint,{color:mint}]}>Models ›</Text>
        </Pressable>
      ))}
      <Button title="Add connection" icon="plus" onPress={() => {setReconnect(false);setScreen("connect");}}/>
      <Text style={[s.label,{marginTop:12}]}>ON THIS DEVICE</Text>
      {!library.threads.length && <Text style={s.hint}>Choose a model above to start chatting.</Text>}
      {library.threads.map(t => (
        <View key={t.id} style={s.row}>
          <Pressable style={s.grow} onPress={() => select(t)} accessibilityRole="button">
            <Text style={s.heading} numberOfLines={1}>{t.messages[0]?.content}</Text>
            <Text style={s.hint} numberOfLines={1}>{new Date(t.updated).toLocaleDateString()} · {t.model.display_name}</Text>
          </Pressable>
          <IconButton name="trash-2" label="Delete chat" color={danger} onPress={() => deleteChat(t)} />
        </View>
      ))}
    </Panel>
  );
}

function identity(profile: Profile) {
  return (profile.username ? profile.username + " · " : "") + new URL(profile.url).host;
}

function ModelPicker({ profile, back, onRefresh, reconnect, remove, select }: {
  profile: Profile; back: () => void; onRefresh: (p: Profile) => void;
  reconnect: () => void; remove: () => void; select: (m: Model) => void;
}) {
  const [query,setQuery] = useState("");
  const [error,setError] = useState("");
  const [loading,setLoading] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  async function refresh() {
    if (active.current) return;
    setError("");
    setLoading(true);
    const controller = new AbortController();
    active.current = controller;
    const timeout = setTimeout(() => controller.abort(),30000);
    try {
      const api = client(fetch, profile, await storage.getCredentials(profile.id),
        next => storage.setCredentials(profile.id,next));
      const models = await api.models(controller.signal);
      if (!controller.signal.aborted) onRefresh({...profile,models});
    } catch (e) {
      setError(controller.signal.aborted ? "Refresh timed out." : e instanceof Error ? e.message : "Refresh failed.");
    } finally {
      clearTimeout(timeout);
      active.current = null;
      setLoading(false);
    }
  }
  const match = query.trim().toLowerCase();
  const results = profile.models.filter(m => [m.provider,m.id,m.display_name].some(f => f.toLowerCase().includes(match)));
  return (
    <Panel title="Choose a model" back={back}>
      <View style={s.row}>
        <View style={s.grow}>
          <Text style={s.heading}>{services[profile.service].label}</Text>
          <Text style={s.hint}>{identity(profile)}</Text>
        </View>
        {loading ? <ActivityIndicator color={mint} /> :
          <IconButton name="refresh-cw" label="Refresh models" onPress={refresh}/>}
        <IconButton name="key" label="Reconnect" onPress={reconnect} disabled={loading}/>
        <IconButton name="trash-2" color={danger} label="Remove connection" onPress={remove} disabled={loading}/>
      </View>
      {error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      <Field label="Search" value={query} onChangeText={setQuery} placeholder="Model or provider"/>
      <Text style={s.hint}>Choosing a different model starts a separate chat. Existing chats stay on this device.</Text>
      {!results.length && <Text style={s.heading}>No matching models</Text>}
      {results.slice(0,50).map(model => (
        <Pressable key={JSON.stringify([model.id,model.provider_id])} accessibilityRole="button"
          disabled={loading} onPress={() => select(model)} style={({pressed}) => [s.item,{borderColor:line,borderWidth:1,opacity:pressed ? 0.65 : 1}]}>
          <Text style={[s.hint,{color:mint}]}>{model.provider}</Text>
          <Text style={s.heading}>{model.display_name}</Text>
          {model.display_name !== model.id && <Text style={s.hint}>{model.id}</Text>}
        </Pressable>
      ))}
      {results.length > 50 && <Text style={s.hint}>Showing 50 of {results.length}. Search to narrow the list.</Text>}
    </Panel>
  );
}
