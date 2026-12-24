export const macroTools = [
  {
    name: 'create_lower_third',
    group: 'macro',
    description: 'Create an animated lower-third package (background bar + title + subtitle) with smooth slide-in/out.',
    undoLabel: 'Create Lower Third',
    inputSchema: {
      type: 'object',
      required: ['title'],
      properties: {
        comp: { type: 'string' },
        title: { type: 'string' },
        subtitle: { type: 'string' },
        accentColor: { type: 'array', items: { type: 'number' }, description: 'RGB [0..1].' },
        startTime: { type: 'number' },
        duration: { type: 'number', description: 'Default 5s.' },
      },
    },
  },
  {
    name: 'create_title_card',
    group: 'macro',
    description: 'Create a centered animated title card with optional background solid and fade/scale entrance.',
    undoLabel: 'Create Title Card',
    inputSchema: {
      type: 'object',
      required: ['title'],
      properties: {
        comp: { type: 'string' },
        title: { type: 'string' },
        subtitle: { type: 'string' },
        bgColor: { type: 'array', items: { type: 'number' } },
        textColor: { type: 'array', items: { type: 'number' } },
        startTime: { type: 'number' },
        duration: { type: 'number', description: 'Default 4s.' },
      },
    },
  },
  {
    name: 'apply_transition_macro',
    group: 'macro',
    description: 'Apply a clean entrance/exit motion macro (fade, slideUp, slideLeft, popScale, blurReveal) to a layer.',
    undoLabel: 'Apply Transition Macro',
    inputSchema: {
      type: 'object',
      required: ['preset'],
      properties: {
        comp: { type: 'string' },
        layer: { type: 'string' },
        layerIndex: { type: 'number' },
        preset: { type: 'string', enum: ['fade', 'slideUp', 'slideLeft', 'popScale', 'blurReveal'] },
        inDuration: { type: 'number', description: 'Seconds (default 0.5).' },
        outDuration: { type: 'number', description: 'Seconds (default 0.4).' },
      },
    },
  },
  {
    name: 'add_marker',
    group: 'macro',
    description: 'Add a timeline marker to a composition or layer with comment, duration, and label color.',
    undoLabel: 'Add Marker',
    inputSchema: {
      type: 'object',
      required: ['time', 'comment'],
      properties: {
        comp: { type: 'string' },
        layer: { type: 'string' },
        layerIndex: { type: 'number' },
        time: { type: 'number', description: 'Time in seconds.' },
        comment: { type: 'string' },
        duration: { type: 'number' },
        label: { type: 'number' },
      },
    },
  },
  {
    name: 'analyze_audio_keyframes',
    group: 'macro',
    description: 'Run AE "Convert Audio to Keyframes" command on the active composition to generate Audio Amplitude sliders.',
    undoLabel: 'Analyze Audio Keyframes',
    inputSchema: {
      type: 'object',
      properties: {
        comp: { type: 'string' },
      },
    },
  },
  {
    name: 'capture_frame',
    group: 'macro',
    description: 'Render a single frame of a composition to a PNG file for visual inspection.',
    readOnly: true,
    inputSchema: {
      type: 'object',
      properties: {
        comp: { type: 'string' },
        time: { type: 'number', description: 'Time in seconds (defaults to current comp time).' },
        outputPath: { type: 'string', description: 'Absolute destination PNG path (defaults to temp dir).' },
      },
    },
  },
  {
    name: 'execute_jsx',
    group: 'macro',
    description: 'Execute arbitrary ExtendScript (ES3) code inside After Effects wrapped in an Undo group. Escape hatch for advanced operations.',
    dangerous: true,
    undoLabel: 'Execute JSX',
    inputSchema: {
      type: 'object',
      required: ['code'],
      properties: {
        code: { type: 'string', description: 'ExtendScript ES3 code. Return a JSON-serializable value.' },
        undoLabel: { type: 'string', description: 'Custom undo step label.' },
        confirm: { type: 'boolean', description: 'Required when destructive calls are detected or strict mode is enabled.' },
      },
    },
  },
]
