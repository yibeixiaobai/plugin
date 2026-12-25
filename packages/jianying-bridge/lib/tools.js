import { BridgeError, ERROR_CODES, formatSuccess } from './protocol.js'
import {
  backupDraft,
  cloneTemplateDraft,
  listDrafts,
  readDraftSummary,
  resolveDraftsDir,
  runPythonWorker,
} from './runtime.js'

const TOOLS = [
  {
    name: 'check_jianying_env',
    group: 'system',
    description: 'Check local Jianying/CapCut drafts folder and pyJianYingDraft/pyCapCut availability.',
    readOnly: true,
    inputSchema: { type: 'object', properties: { drafts_dir: { type: 'string' } } },
  },
  {
    name: 'list_drafts',
    group: 'draft',
    description: 'List local Jianying/CapCut drafts sorted by most recently modified.',
    readOnly: true,
    inputSchema: {
      type: 'object',
      properties: {
        drafts_dir: { type: 'string', description: 'Optional override drafts folder' },
      },
    },
  },
  {
    name: 'inspect_draft',
    group: 'draft',
    description: 'Inspect a draft structure (duration, fps, canvas, tracks, material counts).',
    readOnly: true,
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Draft folder name or absolute path' },
        drafts_dir: { type: 'string' },
      },
      required: ['name'],
    },
  },
  {
    name: 'backup_draft',
    group: 'draft',
    description: 'Create a timestamped backup of a local draft under ~/.jianying-bridge/backups/.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        drafts_dir: { type: 'string' },
      },
      required: ['name'],
    },
  },
  {
    name: 'clone_template_draft',
    group: 'template',
    description: 'Clone an existing template draft and optionally replace placeholder strings in draft JSON.',
    inputSchema: {
      type: 'object',
      properties: {
        template_name: { type: 'string' },
        new_name: { type: 'string' },
        replacements: { type: 'object', description: 'Map of placeholder -> replacement string' },
        drafts_dir: { type: 'string' },
      },
      required: ['template_name', 'new_name'],
    },
  },
  {
    name: 'create_draft_from_spec',
    group: 'authoring',
    description: 'Generate a multi-track Jianying/CapCut draft using pyJianYingDraft / pyCapCut from a JSON spec (video, audio, text, optional SRT subtitles).',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'New draft name' },
        width: { type: 'number', description: 'Canvas width (default 1080)' },
        height: { type: 'number', description: 'Canvas height (default 1920)' },
        fps: { type: 'number', description: 'Frame rate (default 30)' },
        videos: { type: 'array', items: { type: 'object' }, description: 'Array of { path, start_sec?, duration_sec? }' },
        audios: { type: 'array', items: { type: 'object' }, description: 'Array of { path, start_sec?, volume? }' },
        texts: { type: 'array', items: { type: 'object' }, description: 'Array of { text, start_sec, duration_sec }' },
        srt_path: { type: 'string', description: 'Optional SRT subtitle file path to import' },
        drafts_dir: { type: 'string' },
        overwrite: { type: 'boolean', description: 'Back up and overwrite if draft exists' },
        confirm: { type: 'boolean' },
      },
      required: ['name'],
    },
  },
  {
    name: 'import_srt_to_draft',
    group: 'subtitle',
    description: 'Create or append an SRT subtitle track into a Jianying/CapCut draft using pyJianYingDraft / pyCapCut.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Target draft name' },
        srt_path: { type: 'string', description: 'Absolute path to .srt file' },
        drafts_dir: { type: 'string' },
      },
      required: ['name', 'srt_path'],
    },
  },
]

const TOOL_MAP = new Map(TOOLS.map(t => [t.name, t]))

export function listTools(group) {
  if (!group) return [...TOOLS]
  return TOOLS.filter(t => t.group === group)
}

export function getTool(name) {
  return TOOL_MAP.get(name) || null
}

export async function executeTool(name, args = {}, ctx = {}) {
  const tool = getTool(name)
  if (!tool) {
    throw new BridgeError(ERROR_CODES.UNKNOWN_TOOL, `Unknown Jianying tool: ${name}`)
  }

  if (ctx.safety) ctx.safety.checkToolCall(tool, args)

  const startedAt = Date.now()
  try {
    let result
    if (name === 'check_jianying_env') {
      const listing = await listDrafts(args.drafts_dir)
      const deps = await runPythonWorker('check_deps', {}).catch(err => ({ ok: false, error: err.message }))
      result = { draftsDir: listing.draftsDir, exists: listing.exists, draftCount: listing.drafts.length, deps }
    } else if (name === 'list_drafts') {
      result = await listDrafts(args.drafts_dir)
    } else if (name === 'inspect_draft') {
      result = await readDraftSummary(args.name, args.drafts_dir)
    } else if (name === 'backup_draft') {
      result = await backupDraft(args.name, args.drafts_dir, ctx.safety?.paths)
    } else if (name === 'clone_template_draft') {
      result = await cloneTemplateDraft({
        templateName: args.template_name,
        newName: args.new_name,
        draftsDir: args.drafts_dir,
        replacements: args.replacements || {},
      })
    } else if (name === 'create_draft_from_spec') {
      const draftsDir = await resolveDraftsDir(args.drafts_dir)
      result = await runPythonWorker('create_draft', { ...args, drafts_dir: draftsDir })
    } else if (name === 'import_srt_to_draft') {
      const draftsDir = await resolveDraftsDir(args.drafts_dir)
      result = await runPythonWorker('import_srt', { ...args, drafts_dir: draftsDir })
    } else {
      throw new BridgeError(ERROR_CODES.UNKNOWN_TOOL, `Unhandled tool: ${name}`)
    }

    await ctx.safety?.logAudit?.({ tool: tool.name, ok: true, durationMs: Date.now() - startedAt })
    return formatSuccess(result, { tool: tool.name, durationMs: Date.now() - startedAt })
  } catch (error) {
    await ctx.safety?.logAudit?.({ tool: tool.name, ok: false, error: error?.code || error?.message, durationMs: Date.now() - startedAt })
    throw error
  }
}
