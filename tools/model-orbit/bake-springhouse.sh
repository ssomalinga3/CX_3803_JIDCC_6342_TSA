#!/usr/bin/env bash
# Shortcut for: tools/model-orbit/bake-model.sh springhouse (see that script for options).
exec "$(dirname "$0")/bake-model.sh" springhouse "$@"
