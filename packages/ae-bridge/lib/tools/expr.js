export const exprTools = [
  {
    name: 'get_expression',
    group: 'expr',
    description: 'Read the expression string and enabled state of a layer property.',
    readOnly: true,
    inputSchema: {
      type: 'object',
      required: ['property'],
      properties: {
        comp: { type: 'string' },
        layer: { type: 'string' },
        layerIndex: { type: 'number' },
        property: { type: 'string' },
      },
    },
  },
  {
    name: 'set_expression',
    group: 'expr',
    description: 'Apply, update, or clear an expression on a layer property.',
    undoLabel: 'Set Expression',
    inputSchema: {
      type: 'object',
      required: ['property', 'expression'],
      properties: {
        comp: { type: 'string' },
        layer: { type: 'string' },
        layerIndex: { type: 'number' },
        property: { type: 'string' },
        expression: { type: 'string', description: 'Expression code (empty string removes it).' },
        enabled: { type: 'boolean', description: 'Enable/disable expression (default true).' },
      },
    },
  },
  {
    name: 'validate_expression',
    group: 'expr',
    description: 'Check whether a property expression currently evaluates cleanly without AE expression errors.',
    readOnly: true,
    inputSchema: {
      type: 'object',
      required: ['property'],
      properties: {
        comp: { type: 'string' },
        layer: { type: 'string' },
        layerIndex: { type: 'number' },
        property: { type: 'string' },
      },
    },
  },
]
