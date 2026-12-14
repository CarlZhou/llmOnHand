# llmOnHand Desktop

The Tauri app uses the same React client and local Python server as the web app. It launches a loopback API, authenticates the shell with the local server, and retains the native tray, file pickers, browser panel and deep links. Configure hosted providers in the app. Provider requests go through the local server.

## Run a checkout

Install Node.js 24 with npm, uv, stable Rust, and the native build tools for your OS. On macOS, install the Xcode command line tools. Linux needs WebKitGTK 4.1 development libraries and Windows needs the MSVC build tools and WebView2.

Run from the repository root. On Windows use `python` for the first line.

```sh
python3 scripts/setup.py --api-only
npm ci --prefix studio/frontend
npm ci --prefix studio
npm run desktop:check --prefix studio
npm run desktop --prefix studio
```

The dev command starts Vite on port 5173. The shell looks for the CLI in the checkout's `.venv`. If no compatible server is running, the shell launches the API on 127.0.0.1, starting at port 8888. Set `LLMONHAND_DESKTOP_PORT` before launching to choose another starting port. It may try the next 20 ports if the requested port is busy.

To verify backend discovery, run `.venv/bin/llmonhand studio desktop-capabilities --json` and check that `studio_install_ok` is true. Windows uses `.venv\Scripts\llmonhand.exe`. If the check fails, rerun the setup command from the same checkout.

## Local packaging

```sh
npm run desktop:build --prefix studio
```

A release build packages the frontend and native shell. You still need to install the Python server on the machine where the app will run. To use a source checkout, complete the first setup command there and set `LLMONHAND_DESKTOP_CHECKOUT` to the absolute path of that trusted checkout in the app's launch environment. For example, launch a locally installed macOS app from the repository root with

```sh
LLMONHAND_DESKTOP_CHECKOUT="$PWD" /Applications/llmOnHand.app/Contents/MacOS/llmonhand-studio
```

The override is a directory containing executable code. Only point it at a checkout you trust. The desktop app ignores the working directory and PATH when selecting its backend. A missing or invalid explicit checkout blocks launching a child. With no override, packaged builds look under `~/.llmonhand/studio/` for a prepared `llmonhand_studio` or `.venv` environment.

This source distribution has no automatic installer, updater, app signing credentials or remote update feed. To update, review and pull the desired source revision, rerun setup, and rebuild the native app. Platform signing and notarization are separate release steps.

## Verification

```sh
npm run desktop:check --prefix studio
cargo check --manifest-path studio/src-tauri/Cargo.toml --locked --tests --no-default-features
cargo test --manifest-path studio/src-tauri/Cargo.toml --locked --no-default-features -- checkout_requires source_build_cannot no_download_or_install
```

The Node checks compare desktop identity, URI scheme, assets and Python integration. Rust tests also verify launch behavior and that source builds reject installer requests. Use `--no-default-features` to check the dev configuration before a frontend production build is available.
