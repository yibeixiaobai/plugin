export const systemTools = [
  {
    name: 'ping_ae',
    group: 'system',
    description: 'Ping running After Effects instance and report active transport (CEP HTTP or File IPC), AE version, and uptime.',
    readOnly: true,
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_ae_status',
    group: 'system',
    description: 'Get detailed AE runtime status including active project, active comp, render queue count, and memory/version info.',
    readOnly: true,
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_project_info',
    group: 'system',
    description: 'Inspect the current After Effects project: file path, bit depth, items summary, folders, and compositions.',
    readOnly: true,
    inputSchema: {
      type: 'object',
      properties: {
        includeItems: { type: 'boolean', description: 'Include flat item summary list (default true).' },
      },
    },
  },
  {
    name: 'new_project',
    group: 'system',
    description: 'Create a new empty After Effects project (optionally saving the current project first).',
    dangerous: true,
    undoLabel: 'New Project',
    inputSchema: {
      type: 'object',
      properties: {
        saveCurrent: { type: 'boolean', description: 'Save current project if it has a path.' },
        confirm: { type: 'boolean', description: 'Required in strict safety mode.' },
      },
    },
  },
  {
    name: 'open_project',
    group: 'system',
    description: 'Open an existing .aep / .aet project file in After Effects.',
    undoLabel: 'Open Project',
    inputSchema: {
      type: 'object',
      required: ['path'],
      properties: {
        path: { type: 'string', description: 'Absolute path to the .aep or .aet file.' },
      },
    },
  },
  {
    name: 'save_project',
    group: 'system',
    description: 'Save the active After Effects project in place or to a new target path.',
    undoLabel: 'Save Project',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Optional destination .aep path (Save As).' },
      },
    },
  },
  {
    name: 'backup_project',
    group: 'system',
    description: 'Save a timestamped backup copy of the active project into ~/.ae-bridge/backups/.',
    readOnly: true,
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Optional custom backup destination path.' },
      },
    },
  },
]
