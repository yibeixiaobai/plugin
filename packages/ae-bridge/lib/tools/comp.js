export const compTools = [
  {
    name: 'list_comps',
    group: 'comp',
    description: 'List all compositions in the current AE project with dimensions, fps, duration, and layer counts.',
    readOnly: true,
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_comp_info',
    group: 'comp',
    description: 'Get full metadata and layer summary for a composition by name or item id.',
    readOnly: true,
    inputSchema: {
      type: 'object',
      properties: {
        comp: { type: 'string', description: 'Composition name (defaults to active comp if omitted).' },
        compId: { type: 'number', description: 'Composition project item ID.' },
        includeLayers: { type: 'boolean', description: 'Include layer list summary (default true).' },
      },
    },
  },
  {
    name: 'create_comp',
    group: 'comp',
    description: 'Create a new composition in the current project.',
    undoLabel: 'Create Composition',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string', description: 'Composition name.' },
        width: { type: 'number', description: 'Width in pixels (default 1920).' },
        height: { type: 'number', description: 'Height in pixels (default 1080).' },
        pixelAspect: { type: 'number', description: 'Pixel aspect ratio (default 1).' },
        duration: { type: 'number', description: 'Duration in seconds (default 10).' },
        fps: { type: 'number', description: 'Frame rate (default 30).' },
        bgColor: { type: 'array', items: { type: 'number' }, description: 'RGB array [0..1, 0..1, 0..1].' },
        openInViewer: { type: 'boolean', description: 'Open comp in viewer (default true).' },
      },
    },
  },
  {
    name: 'update_comp',
    group: 'comp',
    description: 'Update settings of an existing composition (name, size, fps, duration, background color, work area).',
    undoLabel: 'Update Composition',
    inputSchema: {
      type: 'object',
      properties: {
        comp: { type: 'string', description: 'Target composition name.' },
        name: { type: 'string', description: 'New composition name.' },
        width: { type: 'number' },
        height: { type: 'number' },
        duration: { type: 'number' },
        fps: { type: 'number' },
        bgColor: { type: 'array', items: { type: 'number' } },
        workAreaStart: { type: 'number' },
        workAreaDuration: { type: 'number' },
      },
    },
  },
  {
    name: 'duplicate_comp',
    group: 'comp',
    description: 'Duplicate an existing composition and optionally rename the copy.',
    undoLabel: 'Duplicate Composition',
    inputSchema: {
      type: 'object',
      required: ['comp'],
      properties: {
        comp: { type: 'string', description: 'Source composition name.' },
        newName: { type: 'string', description: 'Name for the duplicated composition.' },
      },
    },
  },
  {
    name: 'delete_comp',
    group: 'comp',
    description: 'Delete a composition from the project.',
    dangerous: true,
    undoLabel: 'Delete Composition',
    inputSchema: {
      type: 'object',
      required: ['comp'],
      properties: {
        comp: { type: 'string', description: 'Composition name to delete.' },
        confirm: { type: 'boolean', description: 'Required in strict safety mode.' },
      },
    },
  },
]
