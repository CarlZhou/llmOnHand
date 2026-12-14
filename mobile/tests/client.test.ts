// SPDX-License-Identifier: AGPL-3.0-only

import test from "node:test";
import assert from "node:assert/strict";
import { authenticate, client, endpoint, type Connection, type Credentials, type Model, type Message, type Transport } from "../src/client.ts";
import { forget, record, sameModel, type Library, type Thread } from "../src/history.ts";

const server: Connection = { id:"home", username:"llmonhand", service:"studio", url:"https://local.example.org" };
const remote: Model = { id:"twin", display_name:"Twin", provider:"OpenAI", provider_id:"remote-1" };
const local: Model = { ...remote, provider:"Local", provider_id:null };
const messages: Message[] = [{role:"user",content:"Hi"}];
const key = {token:"test-key"};
const signal = new AbortController().signal;
const noRefresh = async () => { throw new Error("unexpected refresh"); };
const delta = (content:string) => "data: " + JSON.stringify({ choices:[{delta:{content}}] }) + "\r\n\r\n";
const success = () => new Response(delta("yes")+"data: [DONE]\n\n");

test("HTTPS only, without user info or credential-bearing queries, and fixed provider hosts", () => {
  for (const input of ["http://host:1234", "https://user:p@host", "https://host?key=foo", "https://host/#a", "https://h\\other", "https://a b"]) {
    assert.throws(() => endpoint("custom",input));
  }
  assert.throws(() => endpoint("studio","https://host/v1"));
  assert.equal(endpoint("custom"," https://host:443/llm/v1/// "), "https://host/llm/v1");
  assert.equal(endpoint("openai","https://elsewhere"),"https://api.openai.com/v1");
});

test("sign-in exchanges the password once and only returns session credentials", async () => {
  const transport: Transport = async (url, init) => {
    assert.equal(url,server.url + "/api/auth/login");
    assert.equal(init.redirect,"error");
    assert.equal(init.credentials,"omit");
    assert.deepEqual(JSON.parse(String(init.body)),{username:"llmonhand",password:"example"});
    return Response.json({access_token:"abc",refresh_token:"xyz",extra:"sensitive"});
  };
  assert.deepEqual(await authenticate(transport,server,"example",signal),{token:"abc",refresh:"xyz"});
  await assert.rejects(authenticate(async () => Response.json({must_change_password:true}),server,"example",signal),/web app/);
});

test("single-use refresh rotates before one retry and does not leak a Bearer token to login", async () => {
  const calls:string[] = [];
  let saved:Credentials|undefined;
  const transport: Transport = async (url,init) => {
    const headers = new Headers(init.headers);
    calls.push(url);
    if (calls.length === 1) {
      assert.equal(headers.get("authorization"),"Bearer old");
      return new Response(null,{status:401});
    }
    if (calls.length === 2) {
      assert.equal(headers.has("authorization"),false);
      assert.deepEqual(JSON.parse(String(init.body)),{refresh_token:"once"});
      return Response.json({access_token:"new",refresh_token:"again"});
    }
    assert.deepEqual(saved,{token:"new",refresh:"again"});
    assert.equal(headers.get("authorization"),"Bearer new");
    return Response.json({data:[local,remote,{id:"invalid"}]});
  };
  const api = client(transport,server,{token:"old",refresh:"once"},async next => {saved=next;});
  assert.deepEqual(await api.models(signal),[local,remote]);
  assert.deepEqual(calls,["/api/mobile/models","/api/auth/refresh","/api/mobile/models"].map(p=>server.url+p));
});

test("unauthorized key requests never refresh or surface a response containing a secret", async () => {
  let calls = 0;
  const api = client(async () => {
    calls++;
    return new Response("your secret",{status:401});
  },server,key,noRefresh);
  await assert.rejects(api.models(signal),e => e instanceof Error && e.message.includes("expired") && !e.message.includes("secret"));
  assert.equal(calls,1);
});

test("one model ID can target local inference or one specific Studio connection", async () => {
  assert.equal(sameModel(local,remote),false);
  for (const model of [local,remote]) {
    let payload:unknown;
    const api = client(async (url,init) => {
      assert.equal(url,server.url+"/v1/chat/completions");
      payload = JSON.parse(String(init.body));
      return success();
    },server,key,noRefresh);
    await api.chat(model,messages,signal,()=>{});
    assert.deepEqual(payload,{model:"twin",messages,stream:true,
      ...(model === remote ? {provider_id:"remote-1",external_model:"twin"} : {})});
  }
});

test("OpenAI and compatible endpoints handle split UTF-8, comments, CRLF and [DONE]",async () => {
  const bytes = new TextEncoder().encode(": hello\r\n\r\n"+delta("你好")+delta(" 👋")+"data: [DONE]");
  for (const service of ["openai","custom"] as const) {
    const url = endpoint(service,"https://host/v1");
    const api = client(async (target,init) => {
      assert.equal(target,url+"/chat/completions");
      assert.equal(new Headers(init.headers).get("authorization"),service === "custom" ? null : "Bearer test-key");
      assert.deepEqual(JSON.parse(String(init.body)),{model:"twin",messages,stream:true});
      return new Response(new ReadableStream({start(controller){
        for(const b of bytes) controller.enqueue(Uint8Array.of(b));
        controller.close();
      }}));
    },{id:"direct",service,url},{token:service === "custom" ? "" : "test-key"},noRefresh);
    const parts:string[] = [];
    await api.chat(remote,messages,signal,part => parts.push(part));
    assert.deepEqual(parts,["你好"," 👋"]);
  }
});

test("Gemini uses its compatibility endpoint and normalizes models/ IDs",async () => {
  const url = "https://generativelanguage.googleapis.com/v1beta/openai";
  const api = client(async (target,init) => {
    if(target === url+"/models") return Response.json({data:[{id:"models/chat-model"}]});
    assert.equal(target,url+"/chat/completions");
    assert.equal(JSON.parse(String(init.body)).model,"chat-model");
    return Response.json({choices:[{message:{content:"hello"}}]});
  },{id:"google",service:"gemini",url:endpoint("gemini","")},key,noRefresh);
  const [model] = await api.models(signal);
  let reply = "";
  await api.chat(model,messages,signal,t => reply+=t);
  assert.equal(reply,"hello");
});

test("Claude Messages API uses native authentication and emits only visible text",async () => {
  const api = client(async (target,init) => {
    assert.equal(target,"https://api.anthropic.com/v1/messages");
    const headers = new Headers(init.headers);
    assert.equal(headers.get("x-api-key"),"test-key");
    assert.equal(headers.get("anthropic-version"),"2023-06-01");
    assert.ok(!headers.has("authorization"));
    assert.deepEqual(JSON.parse(String(init.body)),{model:"twin",messages,stream:true,max_tokens:4096});
    const events = [{type:"message_start"},{type:"content_block_delta",delta:{type:"thinking_delta",thinking:"hidden"}},
      {type:"content_block_delta",delta:{type:"text_delta",text:"visible"}},{type:"message_stop"}];
    return new Response(events.map(e => "event: "+e.type+"\ndata: "+JSON.stringify(e)+"\n\n").join(""));
  },{id:"anthropic",service:"claude",url:endpoint("claude","")},key,noRefresh);
  let reply = "";
  await api.chat(remote,messages,signal,t => reply+=t);
  assert.equal(reply,"visible");
});

test("server errors, malformed frames and truncated replies fail explicitly",async () => {
  for(const [body,pattern] of [
    ['data: {"error":{"message":"secret"}}\n\n',/model reported/],
    ["data: invalid\n\n",/invalid stream/],
    [delta("unfinished"),/before the reply finished/],
    ["data: [DONE]\n\n",/no text/],
  ] as const) {
    const api = client(async () => new Response(body),server,key,noRefresh);
    await assert.rejects(api.chat(local,messages,signal,()=>{}),pattern);
  }
});

test("cancellation stops a response midstream",async () => {
  const controller = new AbortController();
  let step=0;
  const api = client(async (_url,init) => {
    assert.equal(init.signal,controller.signal);
    return new Response(new ReadableStream({pull(s){
      s.enqueue(new TextEncoder().encode(delta(step++ ? "later" : "first")));
    }}));
  },server,key,noRefresh);
  const parts:string[] = [];
  await assert.rejects(api.chat(local,messages,controller.signal,part => {
    parts.push(part);controller.abort();
  }),/Stopped/);
  assert.deepEqual(parts,["first"]);
});

test("recording replaces a thread, and removing one profile retains other chats", () => {
  const first:Thread = {id:"one",profileId:"home",model:local,messages,updated:1};
  const second:Thread = {...first,id:"two",profileId:"work"};
  const data:Library = {profiles:[{...server,models:[local]},{...server,id:"work",models:[local]}],threads:[second,first]};
  const updated = record(data,{...first,updated:2});
  assert.deepEqual(updated.threads,[{...first,updated:2},second]);
  assert.deepEqual(forget(updated,"home"),{profiles:[data.profiles[1]],threads:[second]});
});
