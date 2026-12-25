import { BridgeError, ERROR_CODES, formatSuccess } from './protocol.js'

const TOOLS = [
  {
    name: 'ping_resolve',
    group: 'system',
    description: 'Check connectivity to the local DaVinci Resolve instance.',
    readOnly: true,
    inputSchema: { type: 'object', properties: {} },
    command: 'ping',
  },
  {
    name: 'get_project_info',
    group: 'project',
    description: 'Get active DaVinci Resolve project name, settings, current page, and timeline list.',
    readOnly: true,
    inputSchema: { type: 'object', properties: {} },
    command: 'get_project_info',
  },
  {
    name: 'list_projects',
    group: 'project',
    description: 'List projects in the current DaVinci Resolve project folder.',
    readOnly: true,
    inputSchema: { type: 'object', properties: {} },
    command: 'list_projects',
  },
  {
    name: 'create_project',
    group: 'project',
    description: 'Create and open a new DaVinci Resolve project.',
    inputSchema: {
      type: 'object',
      properties: { name: { type: 'string' } },
      required: ['name'],
    },
    command: 'create_project',
  },
  {
    name: 'open_project',
    group: 'project',
    description: 'Load an existing DaVinci Resolve project by name.',
    inputSchema: {
      type: 'object',
      properties: { name: { type: 'string' } },
      required: ['name'],
    },
    command: 'open_project',
  },
  {
    name: 'save_project',
    group: 'project',
    description: 'Save the currently open DaVinci Resolve project.',
    inputSchema: { type: 'object', properties: {} },
    command: 'save_project',
  },
  {
    name: 'import_media',
    group: 'media',
    description: 'Import one or more local media files into the current Media Pool bin.',
    inputSchema: {
      type: 'object',
      properties: {
        paths: { type: 'array', items: { type: 'string' }, description: 'Absolute file paths to import' },
      },
      required: ['paths'],
    },
    command: 'import_media',
  },
  {
    name: 'list_media_pool',
    group: 'media',
    description: 'List clips and subfolders in the current Media Pool bin.',
    readOnly: true,
    inputSchema: { type: 'object', properties: {} },
    command: 'list_media_pool',
  },
  {
    name: 'create_timeline',
    group: 'timeline',
    description: 'Create a new empty timeline in the active project.',
    inputSchema: {
      type: 'object',
      properties: { name: { type: 'string' } },
      required: ['name'],
    },
    command: 'create_timeline',
  },
  {
    name: 'get_timeline_info',
    group: 'timeline',
    description: 'Get active timeline tracks, items, duration, frame rate, and markers.',
    readOnly: true,
    inputSchema: { type: 'object', properties: {} },
    command: 'get_timeline_info',
  },
  {
    name: 'append_to_timeline',
    group: 'timeline',
    description: 'Append Media Pool clips by name to the current timeline.',
    inputSchema: {
      type: 'object',
      properties: {
        clip_names: { type: 'array', items: { type: 'string' } },
      },
      required: ['clip_names'],
    },
    command: 'append_to_timeline',
  },
  {
    name: 'add_marker',
    group: 'marker',
    description: 'Add a timeline marker at a frame ID.',
    inputSchema: {
      type: 'object',
      properties: {
        frame_id: { type: 'number' },
        color: { type: 'string', description: 'Blue, Cyan, Green, Yellow, Red, Pink, Purple, etc.' },
        name: { type: 'string' },
        note: { type: 'string' },
        duration: { type: 'number' },
      },
      required: ['frame_id'],
    },
    command: 'add_marker',
  },
  {
    name: 'apply_lut',
    group: 'color',
    description: 'Apply a LUT file to a node on the current timeline item.',
    inputSchema: {
      type: 'object',
      properties: {
        lut_path: { type: 'string' },
        node_index: { type: 'number', description: '1-based node index (default 1)' },
      },
      required: ['lut_path'],
    },
    command: 'apply_lut',
  },
  {
    name: 'export_still',
    group: 'color',
    description: 'Export the current frame as a still image for visual verification.',
    readOnly: true,
    inputSchema: {
      type: 'object',
      properties: {
        filepath: { type: 'string' },
      },
    },
    command: 'export_still',
  },
  {
    name: 'add_render_job',
    group: 'render',
    description: 'Add a render job for the current timeline using target directory and optional preset.',
    inputSchema: {
      type: 'object',
      properties: {
        target_dir: { type: 'string' },
        custom_name: { type: 'string' },
        preset_name: { type: 'string' },
      },
      required: ['target_dir'],
    },
    command: 'add_render_job',
  },
  {
    name: 'start_rendering',
    group: 'render',
    description: 'Start rendering queued jobs in DaVinci Resolve.',
    dangerous: true,
    inputSchema: {
      type: 'object',
      properties: {
        confirm: { type: 'boolean' },
      },
    },
    command: 'start_rendering',
  },
  {
    name: 'execute_python',
    group: 'script',
    description: 'Execute Python code with `resolve`, `project`, `media_pool`, and `timeline` in scope.',
    dangerous: true,
    inputSchema: {
      type: 'object',
      properties: {
        code: { type: 'string' },
        confirm: { type: 'boolean' },
      },
      required: ['code'],
    },
    command: 'execute_python',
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
    throw new BridgeError(ERROR_CODES.UNKNOWN_TOOL, `Unknown DaVinci Resolve tool: ${name}`)
  }

  if (ctx.safety) ctx.safety.checkToolCall(tool, args)

  const params = { ...args }
  delete params.confirm

  const startedAt = Date.now()
  try {
    const result = await ctx.transport.send(tool.command, params)
    await ctx.safety?.logAudit?.({ tool: tool.name, ok: true, durationMs: Date.now() - startedAt })
    return formatSuccess(result, { tool: tool.name, durationMs: Date.now() - startedAt })
  } catch (error) {
    await ctx.safety?.logAudit?.({ tool: tool.name, ok: false, error: error?.code || error?.message, durationMs: Date.now() - startedAt })
    throw error
  }
}
