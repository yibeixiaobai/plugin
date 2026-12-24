export const footageTools = [
  {
    name: 'import_footage',
    group: 'footage',
    description: 'Import a media file (video, image, audio, or PSD/AI) into the project panel.',
    undoLabel: 'Import Footage',
    inputSchema: {
      type: 'object',
      required: ['path'],
      properties: {
        path: { type: 'string', description: 'Absolute file path to import.' },
        importAs: { type: 'string', enum: ['footage', 'comp', 'compCropped'], description: 'Import mode (default footage).' },
        sequence: { type: 'boolean', description: 'Import as image sequence.' },
      },
    },
  },
  {
    name: 'list_footage',
    group: 'footage',
    description: 'List all footage items in the project with path, dimensions, duration, and missing status.',
    readOnly: true,
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'add_footage_to_comp',
    group: 'footage',
    description: 'Place an imported footage item or pre-comp as a layer inside a target composition.',
    undoLabel: 'Add Footage to Comp',
    inputSchema: {
      type: 'object',
      required: ['item'],
      properties: {
        comp: { type: 'string' },
        item: { type: 'string', description: 'Project item name (footage or composition).' },
        itemId: { type: 'number' },
        startTime: { type: 'number' },
        fitToComp: { type: 'boolean', description: 'Scale to fit comp dimensions.' },
      },
    },
  },
  {
    name: 'replace_footage',
    group: 'footage',
    description: 'Replace the source file of an existing footage item without breaking layer references.',
    undoLabel: 'Replace Footage',
    inputSchema: {
      type: 'object',
      required: ['item', 'path'],
      properties: {
        item: { type: 'string', description: 'Footage item name.' },
        path: { type: 'string', description: 'New absolute file path.' },
      },
    },
  },
]
