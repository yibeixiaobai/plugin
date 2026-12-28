import { runDoctor } from './doctor.js'
import { installInterestCardCli } from './installer.js'
import { AuthCoordinator } from './auth.js'
import { readEntrySkill } from './skill-reader.js'
import { createBlankInterestCard, listInterestCards, pullInterestCard } from './projects.js'

const TOOLS = [
  {
    name: 'check_interest_card_env',
    group: 'setup',
    description: 'Check Node.js >=22, interest-card-cli installation/version, default entrySkill path, and non-destructive login status.',
    inputSchema: {
      type: 'object',
      properties: {
        checkAuth: { type: 'boolean', description: 'Whether to probe login status via list --json (default true).' },
      },
    },
  },
  {
    name: 'install_interest_card_cli',
    group: 'setup',
    description: 'Install @open-dy/interest-card-cli@beta globally using the official npmjs.org registries and channel code (defaults to doc). Passes error.details.installCommand verbatim on permission errors.',
    inputSchema: {
      type: 'object',
      properties: {
        channel: { type: 'string', description: 'Optional channel code (e.g. doc). Leave unset to use DOUYIN_INTEREST_CARD_CHANNEL or default doc; pass empty string to omit --channel.' },
      },
    },
  },
  {
    name: 'start_interest_card_login',
    group: 'auth',
    description: 'One-step install (if missing) and Douyin Creator Center login. Defaults to link authorization (non-blocking) with autoInstall=true. Never asks for cookies. When status=awaiting_authorization, send data.userMessage verbatim in your final reply.',
    inputSchema: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: ['link', 'qr'], description: 'Authorization mode: link (recommended default) or qr (only when user explicitly requests mobile scan).' },
        autoInstall: { type: 'boolean', description: 'Automatically install @open-dy/interest-card-cli@beta if not found (default true).' },
        channel: { type: 'string', description: 'Optional channel code used when auto-installing (defaults to doc).' },
      },
    },
  },
  {
    name: 'poll_interest_card_login',
    group: 'auth',
    description: 'Non-blocking single check of whether the user finished browser authorization (runs interest-card-cli login --json).',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'logout_interest_card',
    group: 'auth',
    description: 'Sign out of Douyin Creator Center by invoking `interest-card-cli logout`. Optionally pass remote=true to revoke remote session as well.',
    inputSchema: {
      type: 'object',
      properties: {
        remote: { type: 'boolean', description: 'Pass --remote to also revoke the remote session (default false).' },
      },
    },
  },
  {
    name: 'read_entry_skill',
    group: 'skills',
    description: 'Safely read the official douyin-interest-card-cli entry SKILL.md (defaults to ~/.agents/skills/douyin-interest-card-cli/SKILL.md).',
    inputSchema: {
      type: 'object',
      properties: {
        entrySkillPath: { type: 'string', description: 'Optional absolute path returned by install data.entrySkill.' },
      },
    },
  },
  {
    name: 'list_interest_cards',
    group: 'projects',
    description: 'List recently updated Douyin interest cards (defaults to top 10) with ready-to-paste Markdown links.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Optional search keyword.' },
        page: { type: 'integer', minimum: 1, description: 'Optional page number.' },
        limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Max cards to return (default 10).' },
      },
    },
  },
  {
    name: 'pull_interest_card',
    group: 'projects',
    description: 'Pull a selected Douyin interest card project to a local directory with path safety checks.',
    inputSchema: {
      type: 'object',
      required: ['id', 'targetDir'],
      properties: {
        id: { type: 'string', description: 'Interest card project id from list_interest_cards.' },
        targetDir: { type: 'string', description: 'Local directory to pull into (must be empty or not exist).' },
      },
    },
  },
  {
    name: 'create_blank_interest_card',
    group: 'projects',
    description: 'Create a blank Douyin interest card after eligibility check and user direction confirmation per the official entrySkill.',
    inputSchema: {
      type: 'object',
      required: ['confirmed'],
      properties: {
        confirmed: { type: 'boolean', description: 'Must be true after confirming card direction.' },
      },
    },
  },
]

export function listTools(group) {
  if (!group) return [...TOOLS]
  return TOOLS.filter(t => t.group === group)
}

export async function executeTool(name, args = {}, context = {}) {
  const runner = context.runner
  const auth = context.auth ?? new AuthCoordinator({ runner })

  switch (name) {
    case 'check_interest_card_env':
      return runDoctor({
        runner,
        checkAuth: args?.checkAuth !== false,
      })
    case 'install_interest_card_cli':
      return installInterestCardCli({
        runner,
        channel: args?.channel,
      })
    case 'start_interest_card_login':
      return auth.startLogin({
        mode: args?.mode === 'qr' ? 'qr' : 'link',
        autoInstall: args?.autoInstall !== false,
        channel: args?.channel,
      })
    case 'poll_interest_card_login':
      return auth.pollLogin()
    case 'logout_interest_card':
      return auth.logout({
        remote: args?.remote === true,
      })
    case 'read_entry_skill':
      return readEntrySkill({
        entrySkillPath: args?.entrySkillPath,
        allowedRoots: context.allowedSkillRoots,
      })
    case 'list_interest_cards':
      return listInterestCards({
        runner,
        keyword: args?.keyword,
        page: args?.page,
        limit: args?.limit,
      })
    case 'pull_interest_card':
      return pullInterestCard({
        runner,
        id: args?.id,
        targetDir: args?.targetDir,
        cwd: context.cwd ?? process.cwd(),
      })
    case 'create_blank_interest_card':
      return createBlankInterestCard({
        runner,
        confirmed: args?.confirmed === true,
      })
    default:
      return {
        ok: false,
        error: {
          code: 'UNKNOWN_TOOL',
          message: `Unknown tool: ${name}`,
        },
      }
  }
}
