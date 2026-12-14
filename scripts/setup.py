# SPDX-License-Identifier: AGPL-3.0-only
"""Build this checkout with uv and npm. Never install a published app package."""

import argparse
import os
from pathlib import Path
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[1]
ENV = ROOT / ".venv"
BIN = ENV / ("Scripts" if os.name == "nt" else "bin")
PYTHON = BIN / ("python.exe" if os.name == "nt" else "python")


def run(*command, cwd=ROOT):
    subprocess.run([str(part) for part in command], cwd=cwd, check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--api-only", action="store_true", help="Skip the React build")
    parser.add_argument("--test", action="store_true", help="Include backend test dependencies")
    args = parser.parse_args()
    uv = shutil.which("uv")
    npm = shutil.which("npm")
    if not uv or (not args.api_only and not npm):
        parser.error("Install uv and Node.js 24 with npm, then run setup again.")
    if not PYTHON.is_file():
        run(uv, "venv", "--python", "3.12", ENV)
    deps = ["pytest", "pytest-asyncio"] if args.test else []
    run(uv, "pip", "install", "--python", PYTHON, "-r",
        "studio/backend/requirements/client.txt", "-e", ".", *deps)
    if not args.api_only:
        frontend = ROOT / "studio" / "frontend"
        run(npm, "ci", "--no-audit", cwd=frontend)
        run(npm, "run", "build", cwd=frontend)
    run(PYTHON, "-c", """
from importlib.util import find_spec
from studio.install_manifest import write_manifest, verify_install
if not write_manifest(no_torch=find_spec("torch") is None, extra={"source_build": True}):
    raise SystemExit("Cannot record the installation in the virtual environment.")
state = verify_install()
if not state["ok"]:
    raise SystemExit(f"Failed installation check: {state}")
""")
    print("Ready. Run", BIN.relative_to(ROOT) / "llmonhand", "studio",
          "--api-only" if args.api_only else "")


if __name__ == "__main__":
    main()
