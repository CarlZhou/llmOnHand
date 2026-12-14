# llmOnHand for iOS and Android

This Expo / React Native app streams text chats from your own llmOnHand server or a provider you connect directly. Inference runs on the server or provider. The phone keeps its own conversations and does not synchronize them with desktop history.

## Run the app

Use Node.js 22.13+ on the 22.x line, 24.3+ on the 24.x line, or 26+. Run from the repository root.

```sh
cd mobile
npm ci
npm start
```

Open the project with an Expo Go client compatible with SDK 58. For a native development build, use `npm run ios` on macOS with Xcode and CocoaPods, or `npm run android` with the Android SDK and a compatible JDK. Expo generates the native projects locally from [app.json](app.json). Release builds need your own signing credentials.

## Connect a server

1. Finish initial account setup in the web app. Load a local chat model or add a cloud connection and select the models to expose to your account.
2. Make the server reachable from your phone over HTTPS with a trusted certificate. For a home server, use a private network and a TLS reverse proxy. Forward the API paths and authorization header, and turn off response buffering for streaming. The phone's `localhost` refers to the phone itself.
3. Choose **llmOnHand**, enter the server root, such as `https://studio.example.org`, and sign in. Use the same username and password as the web app. For local models only, you can choose **Use a local-model API key** and supply a server-issued key.
4. Tap **Find models** and choose a model. The model picker has controls to refresh, reconnect and remove the connection.

The app reads `GET /api/mobile/models` and sends text messages to `POST /v1/chat/completions`. On a saved hosted connection, the request includes the server's provider ID and external model ID. Provider credentials stay on the server. The client exchanges the login password for a session, rotates tokens on expiry and never stores the password.

## Connect directly

Choose **OpenAI**, **Claude** or **Gemini** and enter your own provider API key. **Compatible API** accepts an OpenAI-style base URL including its API prefix, such as `https://ollama.example.org/v1`. A key is optional for a trusted private endpoint. Model discovery uses `GET /models`. Some providers include non-chat models or paginate results. Enter a chat model ID manually to skip discovery.

OpenAI, Gemini and compatible endpoints use Chat Completions. Claude uses Anthropic Messages. Use a provider account you control. Requests can incur fees. Never put a shared key in source code, app configuration or the application bundle.

## Chats and privacy

- The menu lists connections and local chats. The compose icon begins a fresh conversation. Switching models starts a separate chat so the old transcript stays with its original model and connection.
- The square stop button cancels the request. A partial answer remains in the chat. With no answer, the prompt returns to the composer.
- The device stores API keys and session tokens in Expo SecureStore. An AES-GCM key in SecureStore protects the local SQLite snapshot of connection metadata and chats. Only send text you want the selected server or provider to receive.
- Removing a connection deletes its credentials and conversations on this device. This does not revoke a provider key, sign out other devices or delete server logs. Remove the connection before uninstalling, since iOS Keychain entries can survive app removal.

## Check changes

```sh
npm run typecheck
npm test
npm run bundle
```

The tests use fake network responses and require no API keys. The bundle command exports iOS and Android JavaScript and assets into `dist/`. It does not produce signed store packages.
