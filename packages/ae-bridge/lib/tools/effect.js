export const effectTools = [
  {
    name: 'list_effects',
    group: 'effect',
    description: 'List all effects applied to a layer with their matchName, enabled state, and parameters.',
    readOnly: true,
    inputSchema: {
      type: 'object',
      properties: {
        comp: { type: 'string' },
        layer: { type: 'string' },
        layerIndex: { type: 'number' },
      },
    },
  },
  {
    name: 'add_effect',
    group: 'effect',
    description: 'Add an effect to a layer by Adobe matchName (preferred, e.g. "ADBE Gaussian Blur 2") or display name.',
    undoLabel: 'Add Effect',
    inputSchema: {
      type: 'object',
      required: ['effect'],
      properties: {
        comp: { type: 'string' },
        layer: { type: 'string' },
        layerIndex: { type: 'number' },
        effect: { type: 'string', description: 'Effect matchName or localized display name.' },
        name: { type: 'string', description: 'Optional custom name for the applied effect instance.' },
      },
    },
  },
  {
    name: 'set_effect_param',
    group: 'effect',
    description: 'Set a parameter value (or keyframe at optional time) on an applied layer effect.',
    undoLabel: 'Set Effect Parameter',
    inputSchema: {
      type: 'object',
      required: ['effect', 'param', 'value'],
      properties: {
        comp: { type: 'string' },
        layer: { type: 'string' },
        layerIndex: { type: 'number' },
        effect: { type: 'string', description: 'Effect instance name or matchName.' },
        param: { type: 'string', description: 'Parameter name or 1-based index string.' },
        value: {},
        time: { type: 'number' },
      },
    },
  },
  {
    name: 'remove_effect',
    group: 'effect',
    description: 'Remove an effect instance from a layer.',
    undoLabel: 'Remove Effect',
    inputSchema: {
      type: 'object',
      required: ['effect'],
      properties: {
        comp: { type: 'string' },
        layer: { type: 'string' },
        layerIndex: { type: 'number' },
        effect: { type: 'string' },
      },
    },
  },
  {
    name: 'apply_ffx_preset',
    group: 'effect',
    description: 'Apply an After Effects animation preset (.ffx) file to a layer.',
    undoLabel: 'Apply Preset',
    inputSchema: {
      type: 'object',
      required: ['presetPath'],
      properties: {
        comp: { type: 'string' },
        layer: { type: 'string' },
        layerIndex: { type: 'number' },
        presetPath: { type: 'string', description: 'Absolute path to the .ffx preset file.' },
      },
    },
  },
]
