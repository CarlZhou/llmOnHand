// SPDX-License-Identifier: AGPL-3.0-only

import Feather from "@expo/vector-icons/Feather";
import { fetch } from "expo/fetch";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { client, type Message } from "./client";
import type { Profile, Thread } from "./history";
import { getCredentials, setCredentials } from "./storage";
import { IconButton, line, mint, muted, paper, styles as s, surface } from "./ui";

export function Chat({ profile, thread, onRecord, history, models, start }: {
  profile: Profile;
  thread: Thread;
  onRecord: (thread: Thread) => void;
  history: () => void;
  models: () => void;
  start: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState("");
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  const timeline = useRef<ComponentRef<typeof ScrollView>>(null);
  const follow = useRef(true);
  const busy = !!pending;
  useEffect(() => () => active.current?.abort(), []);

  async function submit() {
    const question = draft.trim();
    if (!question || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    follow.current = true;
    setPending(question);
    setDraft("");
    setError("");
    let text = "";
    let expired = false;
    const timeout = setTimeout(() => { expired = true; controller.abort(); }, 300_000);
    const messages: Message[] = [...thread.messages, { role: "user", content: question }];
    function recordTurn() {
      onRecord({ ...thread, updated: Date.now(), messages: [...messages, {role:"assistant",content:text}] });
    }
    try {
      const api = client(fetch, profile, await getCredentials(profile.id), next => setCredentials(profile.id, next));
      await api.chat(thread.model, messages, controller.signal, chunk => {
        text += chunk;
        setReply(text);
      });
      recordTurn();
    } catch (e) {
      const reason = expired ? "Reply timed out." : controller.signal.aborted ? "Reply stopped." :
        e instanceof Error ? e.message : "Could not finish this reply.";
      if (text) recordTurn();
      else setDraft(question);
      setError(reason);
    } finally {
      clearTimeout(timeout);
      active.current = null;
      setPending("");
      setReply("");
    }
  }

  const scrollToEnd = () => {
    if (follow.current) timeline.current?.scrollToEnd({animated:false});
  };

  return (
    <SafeAreaView style={s.page}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={s.frame}>
        <View style={s.bar}>
          <IconButton name="menu" label="Chats and connections" onPress={history} disabled={busy} />
          <Pressable accessibilityRole="button" accessibilityLabel="Select model" disabled={busy}
            style={[s.grow,{ alignItems:"center",gap:3 }]} onPress={models}>
            <View style={s.row}>
              <Text numberOfLines={1} style={[s.heading,{flexShrink:1}]}>{thread.model.display_name}</Text>
              <Feather name="chevron-down" color={mint} size={16} />
            </View>
            <Text style={s.hint} numberOfLines={1}>{thread.model.provider} · {new URL(profile.url).hostname}</Text>
          </Pressable>
          <IconButton name="edit" label="New chat" onPress={start} disabled={busy} />
        </View>
        <ScrollView ref={timeline} style={s.grow} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled"
          contentContainerStyle={[s.scroll,{flexGrow:1,gap:24}]} onContentSizeChange={scrollToEnd}
          onLayout={scrollToEnd} scrollEventThrottle={64} onScroll={({nativeEvent:e}) => {
            follow.current = e.contentSize.height - e.contentOffset.y - e.layoutMeasurement.height < 80;
          }}>
          {!thread.messages.length && !pending && (
            <View style={{flex:1, justifyContent:"center", gap:18}}>
              <Text style={s.label}>llmOnHand</Text>
              <Text style={s.title}>What’s on your mind?</Text>
              <Text style={s.hint}>Start with a question or try one of these prompts.</Text>
              {[
                ["outline","Help me outline a project plan."],
                ["ideas","Suggest five creative ideas for a weekend."],
                ["explain","Explain how local language models work."],
              ].map(([key, prompt]) => (
                <Pressable key={key} accessibilityRole="button" onPress={() => setDraft(prompt)}
                  style={({pressed}) => [s.item,s.row,{ opacity:pressed ? 0.65 : 1 }]}>
                  <Text style={[s.hint,s.grow,{color:paper}]}>{prompt}</Text>
                  <Feather name="arrow-down-left" size={16} color={mint}/>
                </Pressable>
              ))}
            </View>
          )}
          {thread.messages.map((message,index) => <Turn key={index} {...message}/>)}
          {!!pending && (
            <>
              <Turn role="user" content={pending}/>
              {reply ? <Turn role="assistant" content={reply}/> :
                <View style={s.row}><ActivityIndicator color={mint}/><Text style={s.hint}>Waiting for a reply…</Text></View>}
            </>
          )}
          {error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
        </ScrollView>
        <View style={[s.row,{ backgroundColor:surface, borderColor:line,borderWidth:1,borderRadius:27,
          marginHorizontal:14,marginVertical:10,padding:7,alignItems:"flex-end"}]}>
          <TextInput accessibilityLabel="Message" placeholder="Message your model" placeholderTextColor={muted}
            value={draft} onChangeText={setDraft} editable={!busy} multiline style={[s.grow,s.body,{
              padding:10,maxHeight:146,minHeight:44}]} selectionColor={mint}/>
          {busy
            ? <IconButton name="square" label="Stop reply" onPress={() => active.current?.abort()} filled />
            : <IconButton name="arrow-up" label="Send" disabled={!draft.trim()} onPress={submit} filled />}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Turn({ role, content }: Message) {
  return role === "user"
    ? <View style={[s.item,{alignSelf:"flex-end",maxWidth:"88%",borderBottomRightRadius:5}]}>
        <Text selectable style={s.body}>{content}</Text>
      </View>
    : <View style={{gap:7}}>
        <Text style={s.label}>llmOnHand</Text>
        <Text selectable style={s.body}>{content}</Text>
      </View>;
}
