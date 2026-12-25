import { BridgeError, ERROR_CODES, formatSuccess } from './protocol.js'

const TOOLS = [
  {
    name: 'ping_blender',
    group: 'system',
    description: 'Check connectivity to the local Blender Bridge Add-on.',
    readOnly: true,
    inputSchema: { type: 'object', properties: {} },
    command: 'ping',
  },
  {
    name: 'get_scene_info',
    group: 'scene',
    description: 'Get active Blender scene metadata, render engine, frame range, and object summary.',
    readOnly: true,
    inputSchema: { type: 'object', properties: {} },
    command: 'get_scene_info',
  },
  {
    name: 'get_object_info',
    group: 'object',
    description: 'Inspect a specific Blender object by name (transform, type, materials, modifiers).',
    readOnly: true,
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Object name in Blender scene' },
      },
      required: ['name'],
    },
    command: 'get_object_info',
  },
  {
    name: 'create_object',
    group: 'object',
    description: 'Create a primitive mesh object (cube, sphere, cylinder, plane, cone, torus, camera, light).',
    inputSchema: {
      type: 'object',
      properties: {
        type: { type: 'string', description: 'Object type (e.g. cube, sphere, cylinder, plane, cone, torus, camera, light)' },
        name: { type: 'string', description: 'Optional object name' },
        location: { type: 'array', items: { type: 'number' }, description: '[x, y, z] location' },
        rotation: { type: 'array', items: { type: 'number' }, description: '[rx, ry, rz] Euler rotation in radians' },
        scale: { type: 'array', items: { type: 'number' }, description: '[sx, sy, sz] scale' },
      },
      required: ['type'],
    },
    command: 'create_object',
  },
  {
    name: 'modify_object',
    group: 'object',
    description: 'Update an object transform, visibility, or rename it.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        new_name: { type: 'string' },
        location: { type: 'array', items: { type: 'number' } },
        rotation: { type: 'array', items: { type: 'number' } },
        scale: { type: 'array', items: { type: 'number' } },
        visible: { type: 'boolean' },
      },
      required: ['name'],
    },
    command: 'modify_object',
  },
  {
    name: 'delete_object',
    group: 'object',
    description: 'Delete an object from the Blender scene.',
    dangerous: true,
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        confirm: { type: 'boolean', description: 'Required in strict mode' },
      },
      required: ['name'],
    },
    command: 'delete_object',
  },
  {
    name: 'set_material',
    group: 'material',
    description: 'Assign or create a Principled BSDF material on a mesh object.',
    inputSchema: {
      type: 'object',
      properties: {
        object_name: { type: 'string' },
        material_name: { type: 'string' },
        color: { type: 'array', items: { type: 'number' }, description: 'RGBA [r, g, b, a] in 0..1' },
        metallic: { type: 'number' },
        roughness: { type: 'number' },
      },
      required: ['object_name'],
    },
    command: 'set_material',
  },
  {
    name: 'add_modifier',
    group: 'modifier',
    description: 'Add a modifier (SUBSURF, BEVEL, BOOLEAN, ARRAY, SOLIDIFY, etc.) to an object.',
    inputSchema: {
      type: 'object',
      properties: {
        object_name: { type: 'string' },
        modifier_type: { type: 'string' },
        modifier_name: { type: 'string' },
        settings: { type: 'object' },
      },
      required: ['object_name', 'modifier_type'],
    },
    command: 'add_modifier',
  },
  {
    name: 'set_keyframe',
    group: 'anim',
    description: 'Insert a transform keyframe on an object at a given frame.',
    inputSchema: {
      type: 'object',
      properties: {
        object_name: { type: 'string' },
        data_path: { type: 'string', description: 'location, rotation_euler, or scale' },
        frame: { type: 'number' },
        value: { type: 'array', items: { type: 'number' } },
      },
      required: ['object_name', 'frame'],
    },
    command: 'set_keyframe',
  },
  {
    name: 'get_viewport_screenshot',
    group: 'render',
    description: 'Capture the current 3D viewport to a PNG file for visual verification.',
    readOnly: true,
    inputSchema: {
      type: 'object',
      properties: {
        filepath: { type: 'string', description: 'Optional output PNG path' },
        max_size: { type: 'number', description: 'Optional max dimension in pixels' },
      },
    },
    command: 'get_viewport_screenshot',
  },
  {
    name: 'render_image',
    group: 'render',
    description: 'Render the active scene camera to an image file.',
    inputSchema: {
      type: 'object',
      properties: {
        filepath: { type: 'string' },
        resolution_x: { type: 'number' },
        resolution_y: { type: 'number' },
        samples: { type: 'number' },
      },
    },
    command: 'render_image',
  },
  {
    name: 'save_blend',
    group: 'scene',
    description: 'Save the current .blend file.',
    inputSchema: {
      type: 'object',
      properties: {
        filepath: { type: 'string', description: 'Optional path to save as' },
      },
    },
    command: 'save_blend',
  },
  {
    name: 'execute_code',
    group: 'script',
    description: 'Execute arbitrary bpy Python code inside Blender (mcp-for-blender compatible alias).',
    dangerous: true,
    inputSchema: {
      type: 'object',
      properties: {
        code: { type: 'string', description: 'Python code to execute inside Blender' },
        confirm: { type: 'boolean', description: 'Set true to approve potentially destructive code' },
      },
      required: ['code'],
    },
    command: 'execute_code',
    safetyAlias: 'execute_python',
  },
  {
    name: 'execute_python',
    group: 'script',
    description: 'Execute bpy Python code inside Blender with safety guardrails and undo push.',
    dangerous: true,
    inputSchema: {
      type: 'object',
      properties: {
        code: { type: 'string', description: 'Python code to execute inside Blender' },
        confirm: { type: 'boolean', description: 'Set true to approve potentially destructive code' },
      },
      required: ['code'],
    },
    command: 'execute_code',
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
    throw new BridgeError(ERROR_CODES.UNKNOWN_TOOL, `Unknown Blender tool: ${name}`)
  }

  const safetyTool = tool.safetyAlias ? { ...tool, name: tool.safetyAlias } : tool
  if (ctx.safety) {
    ctx.safety.checkToolCall(safetyTool, args)
  }

  const params = { ...args }
  delete params.confirm

  const startedAt = Date.now()
  try {
    const result = await ctx.transport.send(tool.command, params)
    await ctx.safety?.logAudit?.({
      tool: tool.name,
      ok: true,
      durationMs: Date.now() - startedAt,
    })
    return formatSuccess(result, { tool: tool.name, durationMs: Date.now() - startedAt })
  } catch (error) {
    await ctx.safety?.logAudit?.({
      tool: tool.name,
      ok: false,
      error: error?.code || error?.message,
      durationMs: Date.now() - startedAt,
    })
    throw error
  }
}
