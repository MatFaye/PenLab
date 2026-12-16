#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
mkdir -p datasets
curl -fsSL 'https://archive.ics.uci.edu/static/public/177/uji+pen+characters+version+2.zip' -o datasets/uji.zip
curl -fsSL 'https://archive.ics.uci.edu/static/public/175/character+trajectories.zip' -o datasets/uci175.zip
sha256sum -c sources.sha256
