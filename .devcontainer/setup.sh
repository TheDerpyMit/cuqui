#!/usr/bin/env bash
set -euo pipefail

sudo apt-get update
sudo apt-get install -y --no-install-recommends \
  autoconf2.13 \
  build-essential \
  clang \
  curl \
  libasound2-dev \
  libdbus-glib-1-dev \
  libdrm-dev \
  libgtk-3-dev \
  libpulse-dev \
  libx11-xcb-dev \
  libxt-dev \
  lld \
  m4 \
  nasm \
  pkg-config \
  python3-pip \
  unzip \
  xvfb \
  yasm \
  zip \
  zstd

python3 -m pip install --break-system-packages pillow || true
cargo install --locked cbindgen || true

echo "Codespaces environment ready. Run:"
echo "  python3 gecko/scripts/build.py --mode artifact --package   # fast ~1m build"
echo "  python3 gecko/scripts/build.py --mode release --package    # full C++ + Rust ThinLTO build"
