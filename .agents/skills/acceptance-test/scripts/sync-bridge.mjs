#!/usr/bin/env node
/**
 * Writes the current Antigravity ConversationService connection info (address, CSRF token, projectId)
 * into the gitignored local file `server/.acceptance-sessions/antigravity-bridge.json`.
 * Invoked automatically by `.agents/hooks.json` on SessionStart so an externally-started Dashboard
 * always talks to the live Antigravity instance.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = resolve(__dirname, '../../../..')
const SESSIONS_DIR = resolve(REPO_ROOT, 'server/.acceptance-sessions')
const BRIDGE_FILE = resolve(SESSIONS_DIR, 'antigravity-bridge.json')

const lsAddress = String(process.env.ANTIGRAVITY_LS_ADDRESS || '').trim()
const csrfToken = String(process.env.ANTIGRAVITY_CSRF_TOKEN || '').trim()
const projectId = String(process.env.ANTIGRAVITY_PROJECT_ID || '').trim()

if (lsAddress && csrfToken) {
  if (!existsSync(SESSIONS_DIR)) mkdirSync(SESSIONS_DIR, { recursive: true })
  writeFileSync(
    BRIDGE_FILE,
    JSON.stringify(
      {
        lsAddress,
        csrfToken,
        projectId,
        updatedAt: new Date().toISOString(),
      },
      null,
      2
    ),
    'utf8'
  )
}
