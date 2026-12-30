#!/usr/bin/env bash
# Compatibility entry point for existing cron jobs.
exec node "$(dirname "$0")/keepalive-local.mjs" "$@"
