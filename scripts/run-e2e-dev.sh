#!/usr/bin/env bash
# Starts `next dev` on port 3100 against the throwaway E2E Neon branch,
# using the committed E2E fixture passwords (tests/e2e/fixtures.ts) —
# NODE_ENV=test means the app never even looks at .env.local, and reading
# only .env.e2e (not .env.local) means this script can't be tripped up by
# whatever else lives in .env.local. The explicit overrides below make
# sure only fixture values are in play.
#
# NEXT_DIST_DIR points this server at its own `.next-e2e` build directory
# (see next.config.ts) — Next 16's "one dev server per project directory"
# lock is keyed off distDir, not port, so without this a normal
# `npm run dev` already running on port 3000 would block this one from
# starting at all. With it, both run at the same time.
#
# Intended for interactively browsing/driving the app against a safe,
# disposable database (e.g. for an agent to verify a feature in a real
# browser without ever touching real credentials or real site content —
# see CLAUDE.md's "Browser/manual testing" note). Run from the repo root.
set -euo pipefail
if [ ! -f .env.e2e ]; then
  echo "Run this from the repo root (japan-site/) — .env.e2e not found here." >&2
  exit 1
fi

E2E_DATABASE_URL=$(grep '^E2E_DATABASE_URL=' .env.e2e | head -1 | cut -d '=' -f2-)
# Strip optional surrounding quotes (dotenv files commonly quote values).
E2E_DATABASE_URL="${E2E_DATABASE_URL%\"}"
E2E_DATABASE_URL="${E2E_DATABASE_URL#\"}"
E2E_DATABASE_URL="${E2E_DATABASE_URL%\'}"
E2E_DATABASE_URL="${E2E_DATABASE_URL#\'}"
if [ -z "$E2E_DATABASE_URL" ]; then
  echo "E2E_DATABASE_URL not found in .env.e2e." >&2
  exit 1
fi

NODE_ENV=test DATABASE_URL="$E2E_DATABASE_URL" \
  NEXT_DIST_DIR=.next-e2e \
  E2E_ENABLE_THROW_PAGE=1 \
  READER_PASSWORD_HASH='$2b$11$IZAiCVKakFDuvQzYMnVBGOuMs9a4VZWLuzxQ/e2q.aNHV7yLUGrfa' \
  AUTHOR_PASSWORD_HASH='$2b$11$LI1eGJTwVHMN8B/sRBUbCORThGx0VXANlqv5yrBJK6agY5YagBgG.' \
  SESSION_SECRET='e2e-test-session-secret-not-real-just-a-fixture-32ch' \
  SCHEDULED_PUBLISH_SECRET='e2e-test-scheduled-publish-secret' \
  npm run dev -- -p 3100
