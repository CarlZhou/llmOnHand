<p align="center"><img src="images/mark.svg" alt="" width="84" height="84"></p>

# llmOnHand

llmOnHand is an independent adaptation of [Unsloth](https://github.com/unslothai/unsloth), based on [commit `58bf3f6`](https://github.com/unslothai/unsloth/commit/58bf3f6a0c40cce9e3a98914254377d75da7de1a). It builds on Unsloth Studio’s web and desktop clients and adds iOS and Android apps. See [credits, licenses and changes](THIRD_PARTY_NOTICES.md).

Use a model running on your computer or connect to OpenAI, Anthropic Claude, Google Gemini and other providers. Start with the [iOS and Android app](mobile/README.md), the [web app](#quick-start), or the [desktop client](studio/src-tauri/README.md).

| Client | Where inference runs | What you need |
| --- | --- | --- |
| iOS and Android, direct | Your chosen provider or compatible server | A provider key or an HTTPS endpoint |
| iOS and Android, through llmOnHand | Your computer or a provider configured there | A reachable HTTPS server and a login |
| Web and desktop | A local GGUF model, a model server, or a hosted provider | A source checkout and a Python environment |

This is a source release. It includes the native mobile projects' Expo configuration, the Tauri desktop shell, the React web client, and the Python service. It has no prebuilt store packages. Mobile supports streaming text chat, cancellation, model switching, and encrypted device history. Inference runs off the phone. Mobile conversations stay on that device.

## Quick start

Install Git, Python 3, [uv](https://docs.astral.sh/uv/) and Node.js 24.3 or later in the 24.x series with npm.

```sh
git clone https://github.com/CarlZhou/llmOnHand.git
cd llmOnHand
python3 scripts/setup.py
.venv/bin/llmonhand studio --no-cloudflare
```

On Windows, run the last two commands in PowerShell as follows.

```powershell
py scripts/setup.py
.\.venv\Scripts\llmonhand.exe studio --no-cloudflare
```

Setup creates a Python 3.12 environment in `.venv`, installs this checkout and builds the web app. Open [127.0.0.1:8888](http://127.0.0.1:8888), follow the first-run sign-in instructions for the `llmonhand` account and set a private password. Data is stored under `~/.llmonhand` by default. The client install skips the optional GPU training stack. Training and export need their own compatible runtimes.

### Connect a provider

1. In **Settings → Connections**, choose **OpenAI**, **Anthropic** for Claude, **Google Gemini**, or another provider. **Custom** supports other compatible endpoints. Use the API base URL including the API prefix your endpoint expects.
2. Enter the provider's credentials, select the chat models you want available, and save. For an existing local service, choose Ollama, llama.cpp, vLLM or SGLang and enter the service address.
3. Open **New chat**, open the model picker, choose **Connected models**, and select a model. Requests to hosted providers send conversation content to that provider and can incur charges.

![The llmOnHand Connections screen with hosted providers, custom endpoints and local servers](images/connections.png)

### Run a local GGUF model

You can use an existing `llama-server` by setting `LLAMA_SERVER_PATH` to its executable. Alternatively, use the bundled installer to download the pinned runtime for a supported computer. Stop any running web server before starting the model on the same port.

```sh
.venv/bin/python studio/install_llama_prebuilt.py --install-dir "$HOME/.llmonhand/llama.cpp"
.venv/bin/llmonhand studio run --model "/absolute/path/to/model.gguf" --no-cloudflare
```

Choose a model that fits in memory. The model weights and their licenses come from the publisher. The web app also has a model hub and a picker for local files.

## Mobile

For direct chat you can skip the Python setup. From the checkout, run the following and open the project in an Expo Go client compatible with SDK 58.

```sh
cd mobile
npm ci
npm start
```

Choose **OpenAI**, **Claude**, **Gemini**, or **Compatible API**. For a local model running on your computer, choose **llmOnHand** and sign in to the HTTPS address of your server. The server's provider keys stay there. A server-issued API key is limited to local models in mobile discovery.

Keep the default loopback bind when using a private HTTPS reverse proxy on the same computer. Forward the authorization header and disable response buffering for streamed replies. Use a certificate trusted by your phone, keep authentication enabled, and avoid exposing the service publicly. The phone's localhost refers to the phone itself. See [mobile setup and privacy](mobile/README.md) for native builds, credentials and chat storage.

## Desktop and API

The [desktop build guide](studio/src-tauri/README.md) covers development and packaging on macOS, Linux and Windows. The desktop shell starts a local API from the checkout's Python environment. A packaged shell also requires the backend to be installed.

For backend-only development run `python3 scripts/setup.py --api-only` followed by `.venv/bin/llmonhand studio --api-only`. The mobile client discovers models with `GET /api/mobile/models` and streams chat with `POST /v1/chat/completions`. See the [editor integration guide](docs/editors.md) for additional clients.

## Updates

Stop the app and run these commands from the repository root. Restart the app after setup finishes. Rebuild native apps when their code or dependencies change.

```sh
git pull --ff-only
python3 scripts/setup.py
```

## Development

Run `python3 scripts/setup.py --test` once, then use the checks relevant to your changes. The [client workflow](.github/workflows/clients.yml) lists the full set run on pull requests. Provider tests use simulated responses and require no paid credentials.

```sh
.venv/bin/python -m pytest -q studio/backend/tests/test_mobile_models.py
npm test --prefix studio/frontend
npm run desktop:check --prefix studio
cd mobile
npm ci
npm run typecheck
npm test
npm run bundle
```

When reporting a bug, include the client, OS, model identifier, connection type and reproduction steps. Remove keys, tokens, private URLs and conversation content from logs.

## License and source

The core uses [Apache 2.0](LICENSE). Studio and the mobile client use [GNU AGPLv3](COPYING). See [third-party notices and changes](THIRD_PARTY_NOTICES.md). When hosting a modified build, make the corresponding source available to its users. The source link in **Settings → About** must be accessible to them.
