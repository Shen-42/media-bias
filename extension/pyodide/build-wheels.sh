#!/usr/bin/env bash
# Cross-compiles spaCy and its compiled dependencies to WebAssembly wheels for Pyodide
# (D-105). Pyodide does not ship them and PyPI has no wasm wheels. Output:
# extension/pyodide/wheels/*.whl, read by scripts/prepare-pyodide.mjs.
#
# Needs Python 3.14 (same minor version as the Pyodide release): python3.14 on PATH, or
# set PYTHON to its path.
# Downloads the Pyodide cross-build environment and Emscripten (about 1 GB, cached).
set -euo pipefail

PYODIDE_VERSION=314.0.8        # must match "pyodide" in extension/package.json
PYODIDE_BUILD_VERSION=0.39.4
# Versions match requirements-lock.txt (spacy) and spaCy 3.8.18's pins for the rest.
PACKAGES=(cymem==2.0.16 murmurhash==1.0.16 srsly==2.5.6 preshed==3.0.15 blis==1.3.4 thinc==8.3.14 spacy==3.8.18)

HERE=$(cd "$(dirname "$0")" && pwd)
WORK=${WHEEL_BUILD_DIR:-$HERE/.build}
OUT=$HERE/wheels
mkdir -p "$WORK/src" "$OUT"

if [ ! -x "$WORK/venv/bin/pyodide" ]; then
  "${PYTHON:-python3.14}" -m venv "$WORK/venv"
  "$WORK/venv/bin/pip" install -q "pyodide-build==$PYODIDE_BUILD_VERSION"
fi
PYODIDE="$WORK/venv/bin/pyodide"
"$PYODIDE" xbuildenv install "$PYODIDE_VERSION"
"$PYODIDE" xbuildenv install-emscripten
# shellcheck disable=SC1091
source "$("$PYODIDE" config get emsdk_dir)/emsdk_env.sh" >/dev/null 2>&1

for spec in "${PACKAGES[@]}"; do
  name=${spec%%==*}; version=${spec##*==}
  if ls "$OUT/$name-$version-"*.whl >/dev/null 2>&1; then echo "$name $version: already built"; continue; fi
  src="$WORK/src/$name-$version"
  rm -rf "$src"
  if [ ! -f "$WORK/src/$name-$version.tar.gz" ]; then
    url=$("$WORK/venv/bin/python" -c "import json,urllib.request as u;d=json.load(u.urlopen('https://pypi.org/pypi/$name/$version/json'));print([f['url'] for f in d['urls'] if f['packagetype']=='sdist'][0])")
    curl -sSL -o "$WORK/src/$name-$version.tar.gz" "$url"
  fi
  tar xzf "$WORK/src/$name-$version.tar.gz" -C "$WORK/src"

  case $name in
    srsly)
      # ujson's C99 `inline` functions emit no symbol when not inlined; Pyodide's dynamic
      # linker then fails on `strreverse`. Make them static inline.
      sed -i.bak 's/^#define INLINE_PREFIX inline$/#define INLINE_PREFIX static inline/' \
        "$src/srsly/ujson/lib/ultrajson.h" ;;
    blis)
      # Use BLIS's linux-generic kernels (portable C, threading off) instead of the host
      # platform's; with BLIS_ARCH=generic this builds with emcc.
      sed -i.bak 's/            platform_name = "darwin"/            platform_name = "linux"/' "$src/setup.py"
      export BLIS_ARCH=generic BLIS_COMPILER=emcc ;;
  esac
  "$PYODIDE" build "$src" -o "$OUT"
  unset BLIS_ARCH BLIS_COMPILER
done
ls -l "$OUT"
