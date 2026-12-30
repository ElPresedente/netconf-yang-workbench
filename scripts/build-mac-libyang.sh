#!/bin/sh
set -eu

prefix=${1:?Pass the absolute libyang installation prefix}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
jobs=$(sysctl -n hw.logicalcpu)

fetch() {
  curl --fail --silent --show-error --location --retry 3 "$1" -o "$work/source.tar.gz"
  tar -xzf "$work/source.tar.gz" -C "$work"
}

build() {
  source_dir=$1
  shift
  build_dir="$work/$(basename "$source_dir")-build"
  cmake -S "$work/$source_dir" -B "$build_dir" -DCMAKE_BUILD_TYPE=Release \
    -DCMAKE_OSX_DEPLOYMENT_TARGET=13.0 -DCMAKE_INSTALL_PREFIX="$prefix" "$@"
  cmake --build "$build_dir" --parallel "$jobs"
  cmake --install "$build_dir"
}

# Link PCRE2 and xxHash into libyang so the app does not depend on Homebrew paths.
fetch 'https://codeload.github.com/PCRE2Project/pcre2/tar.gz/refs/tags/pcre2-10.47'
build pcre2-pcre2-10.47 -DBUILD_SHARED_LIBS=OFF -DPCRE2_BUILD_TESTS=OFF -DPCRE2_BUILD_PCRE2GREP=OFF

fetch 'https://codeload.github.com/Cyan4973/xxHash/tar.gz/refs/tags/v0.8.3'
build xxHash-0.8.3/cmake_unofficial -DBUILD_SHARED_LIBS=OFF -DXXHASH_BUILD_XXHSUM=OFF

fetch 'https://codeload.github.com/CESNET/libyang/tar.gz/refs/tags/v6.4.13'
build libyang-6.4.13 -DCMAKE_PREFIX_PATH="$prefix" -DCMAKE_INSTALL_NAME_DIR="$prefix/lib" \
  -DENABLE_TESTS=OFF -DENABLE_TOOLS=OFF
