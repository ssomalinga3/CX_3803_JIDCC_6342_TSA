#!/usr/bin/env bash
# Shortcut for: tools/model-orbit/bake-model.sh boilerhouse (see that script for options).
exec "$(dirname "$0")/bake-model.sh" boilerhouse "$@"
