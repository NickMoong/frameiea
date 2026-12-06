#!/usr/bin/env node
/**
 * Frameiea Social Command Center CLI
 * Usage:
 *   node social/cli.mjs status
 *   node social/cli.mjs check-handles [--handle frameiea]
 *   node social/cli.mjs assets
 *   node social/cli.mjs account set <channelId> --status active --url https://...
 *   node social/cli.mjs test-conn <channelId|all>
 *   node social/cli.mjs publish --post <id> [--channels x,bluesky] [--live] [--force]
 *   node social/cli.mjs schedule-run [--dry-run]
 *   node social/cli.mjs sync-site
 *   node social/cli.mjs studio [--port 4174]
 */
import { checkAllHandles } from './lib/handleChecker.mjs'
import { publishPost, runScheduledQueue, testChannelConnection } from './lib/publishers/index.mjs'
import { getEnrichedChannels, loadPosts, loadPublishLog, saveAccountState } from './lib/store.mjs'
import { generateAllBrandAssets } from './scripts/generate-brand-assets.mjs'
import { syncSiteSocialMetadata } from './scripts/sync-site.mjs'
import { startSocialStudioServer } from './studio/server.mjs'

function parseArgs(argv) {
  const positionals = []
  const flags = {}
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]
    if (token.startsWith('--')) {
      const key = token.slice(2)
      const next = argv[i + 1]
      if (!next || next.startsWith('--')) {
        flags[key] = true
      } else {
        flags[key] = next
        i++
      }
    } else {
      positionals.push(token)
    }
  }
  return { positionals, flags }
}

function printStatus() {
  const channels = getEnrichedChannels()
  const posts = loadPosts()
  const logs = loadPublishLog()

  console.log('\n=== Frameiea Social Command Center ===\n')
  const createdCount = channels.filter((c) => c.state.status !== 'not_created').length
  const apiReadyCount = channels.filter((c) => c.credentials.configured).length
  console.log(`Accounts: ${createdCount}/${channels.length} started | API Ready: ${apiReadyCount}/${channels.filter((c) => c.publishMode === 'api').length} | Posts: ${posts.length} | Publish Logs: ${logs.length}\n`)

  console.log('CHANNELS:')
  for (const ch of channels) {
    const apiLabel =
      ch.publishMode === 'api'
        ? ch.credentials.configured
          ? 'API:READY'
          : `API:MISSING(${ch.credentials.missing.length})`
        : 'MANUAL'
    const avail = ch.state.handleCheck?.status || 'unchecked'
    console.log(
      `  [T${ch.tier}] ${ch.id.padEnd(12)} | ${ch.state.status.padEnd(14)} | ${avail.padEnd(15)} | ${apiLabel.padEnd(15)} | ${ch.state.profileUrl}`,
    )
  }

  console.log('\nCONTENT QUEUE:')
  for (const post of posts) {
    const liveBoard = post.shareBoardSpec ? ' [#share]' : ''
    console.log(
      `  - ${post.id.padEnd(28)} | ${post.status.padEnd(9)} | ${post.locale.padEnd(5)} | ${post.channels.join(', ')}${liveBoard}`,
    )
  }
  console.log('')
}

async function main() {
  const { positionals, flags } = parseArgs(process.argv.slice(2))
  const cmd = positionals[0] || 'status'

  switch (cmd) {
    case 'status':
      printStatus()
      return

    case 'check-handles': {
      const handle = typeof flags.handle === 'string' ? flags.handle : 'frameiea'
      console.log(`Checking handle availability for "${handle}" across channels...`)
      const results = await checkAllHandles({ handle, persist: true })
      for (const r of results) {
        const icon = r.status === 'available' ? 'OK ' : r.status === 'taken' ? 'NO ' : 'MAN'
        console.log(`  [${icon}] ${r.channelId.padEnd(12)} ${r.handle.padEnd(32)} -> ${r.status} (${r.detail})`)
      }
      return
    }

    case 'assets': {
      const items = await generateAllBrandAssets()
      console.log(`Generated ${items.length} brand assets:`)
      for (const item of items) {
        console.log(`  - ${item.file} (${item.width}x${item.height}, ${(item.bytes / 1024).toFixed(1)} KB)`)
      }
      return
    }

    case 'account': {
      const action = positionals[1]
      const channelId = positionals[2]
      if (action !== 'set' || !channelId) {
        console.error('Usage: node social/cli.mjs account set <channelId> [--status active] [--handle @frameiea] [--url https://...] [--email ...] [--2fa true] [--notes "..."]')
        process.exit(1)
      }
      const patch = {}
      if (typeof flags.status === 'string') patch.status = flags.status
      if (typeof flags.handle === 'string') patch.handle = flags.handle
      if (typeof flags.url === 'string') patch.profileUrl = flags.url
      if (typeof flags.email === 'string') patch.emailUsed = flags.email
      if (typeof flags.notes === 'string') patch.notes = flags.notes
      if (flags['2fa'] !== undefined) patch.twoFactorEnabled = flags['2fa'] === true || flags['2fa'] === 'true'
      const saved = saveAccountState(channelId, patch)
      console.log(`Updated account "${channelId}":`, saved)
      return
    }

    case 'test-conn': {
      const target = positionals[1] || 'all'
      const channels = getEnrichedChannels()
      const list = target === 'all' ? channels.filter((c) => c.publishMode === 'api') : channels.filter((c) => c.id === target)
      if (list.length === 0) {
        console.error(`No matching API channel for "${target}"`)
        process.exit(1)
      }
      for (const ch of list) {
        const res = await testChannelConnection(ch.id)
        console.log(`  [${res.ok ? 'OK' : 'FAIL'}] ${ch.id.padEnd(12)} -> ${res.message}`)
      }
      return
    }

    case 'publish': {
      const postId = typeof flags.post === 'string' ? flags.post : positionals[1]
      if (!postId) {
        console.error('Usage: node social/cli.mjs publish --post <postId> [--channels x,bluesky] [--live] [--force]')
        process.exit(1)
      }
      const channelIds =
        typeof flags.channels === 'string'
          ? flags.channels.split(',').map((s) => s.trim()).filter(Boolean)
          : null
      const dryRun = !flags.live
      const force = Boolean(flags.force)
      const outcome = await publishPost({ postId, channelIds, dryRun, force })
      console.log(JSON.stringify(outcome, null, 2))
      return
    }

    case 'schedule-run': {
      const dryRun = Boolean(flags['dry-run'])
      const res = await runScheduledQueue({ dryRun })
      console.log(JSON.stringify(res, null, 2))
      return
    }

    case 'sync-site': {
      const res = syncSiteSocialMetadata()
      console.log('Site social metadata synced:', res)
      return
    }

    case 'studio': {
      const port = Number(flags.port || process.env.SOCIAL_STUDIO_PORT || 4174)
      await startSocialStudioServer({ port })
      return
    }

    default:
      console.error(`Unknown command: ${cmd}`)
      process.exit(1)
  }
}

main().catch((err) => {
  console.error('Social CLI error:', err?.message || err)
  process.exit(1)
})
