export const renderTools = [
  {
    name: 'add_to_render_queue',
    group: 'render',
    description: 'Add a composition to the AE Render Queue with optional output path, render settings, and output module template.',
    undoLabel: 'Add to Render Queue',
    inputSchema: {
      type: 'object',
      properties: {
        comp: { type: 'string' },
        outputPath: { type: 'string', description: 'Absolute output file path.' },
        renderTemplate: { type: 'string', description: 'Render settings template name.' },
        outputModuleTemplate: { type: 'string', description: 'Output module template name.' },
      },
    },
  },
  {
    name: 'list_render_queue',
    group: 'render',
    description: 'List all items currently in the AE Render Queue with their status and output paths.',
    readOnly: true,
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'start_render',
    group: 'render',
    description: 'Start rendering queued items in the AE Render Queue.',
    undoLabel: 'Start Render',
    inputSchema: {
      type: 'object',
      properties: {
        timeoutMs: { type: 'number', description: 'Override timeout for longer renders (default 120000ms).' },
      },
    },
  },
  {
    name: 'export_project_json',
    group: 'render',
    description: 'Export a structured JSON snapshot of the project (comps, layers, footage metadata) for backup or auditing.',
    readOnly: true,
    inputSchema: {
      type: 'object',
      properties: {
        outputPath: { type: 'string', description: 'Optional file path to write JSON snapshot.' },
      },
    },
  },
]
