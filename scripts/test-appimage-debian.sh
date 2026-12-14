#!/bin/sh
set -eu

artifact=${1:?Pass the path to the AppImage}
test -f "$artifact"
docker build -f packaging/Dockerfile.smoke -t netconf-smoke:bookworm .
docker run --rm --init --network none \
  -v "$PWD/node_modules:/home/node/node_modules:ro" \
  -v "$PWD/scripts:/home/node/scripts:ro" \
  -v "$(realpath "$artifact"):/client.AppImage:ro" \
  netconf-smoke:bookworm /client.AppImage
