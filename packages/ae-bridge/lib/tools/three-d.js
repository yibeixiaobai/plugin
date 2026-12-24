export const threeDTools = [
  {
    name: 'enable_3d_layer',
    group: 'threeD',
    description: 'Enable or disable 3D mode on one or all layers in a composition.',
    undoLabel: 'Toggle 3D Layer',
    inputSchema: {
      type: 'object',
      properties: {
        comp: { type: 'string' },
        layer: { type: 'string' },
        layerIndex: { type: 'number' },
        enabled: { type: 'boolean', description: 'Default true.' },
      },
    },
  },
  {
    name: 'add_camera',
    group: 'threeD',
    description: 'Add a 1-node or 2-node 3D camera to a composition.',
    undoLabel: 'Add Camera',
    inputSchema: {
      type: 'object',
      properties: {
        comp: { type: 'string' },
        name: { type: 'string', description: 'Default Camera 1.' },
        centerPoint: { type: 'array', items: { type: 'number' }, description: '[x, y].' },
        focalLength: { type: 'number', description: 'Focal length / zoom value.' },
        position: { type: 'array', items: { type: 'number' }, description: '[x, y, z].' },
      },
    },
  },
  {
    name: 'add_light',
    group: 'threeD',
    description: 'Add a 3D light (Point, Spot, Parallel, Ambient) to a composition.',
    undoLabel: 'Add Light',
    inputSchema: {
      type: 'object',
      properties: {
        comp: { type: 'string' },
        name: { type: 'string', description: 'Default Light 1.' },
        lightType: { type: 'string', enum: ['point', 'spot', 'parallel', 'ambient'] },
        color: { type: 'array', items: { type: 'number' }, description: 'RGB [0..1].' },
        intensity: { type: 'number' },
        position: { type: 'array', items: { type: 'number' } },
      },
    },
  },
  {
    name: 'set_camera_or_light',
    group: 'threeD',
    description: 'Adjust properties on an existing camera or light (zoom, depthOfField, intensity, color, coneAngle, position).',
    undoLabel: 'Update Camera/Light',
    inputSchema: {
      type: 'object',
      properties: {
        comp: { type: 'string' },
        layer: { type: 'string' },
        layerIndex: { type: 'number' },
        position: { type: 'array', items: { type: 'number' } },
        pointOfInterest: { type: 'array', items: { type: 'number' } },
        zoom: { type: 'number' },
        depthOfField: { type: 'boolean' },
        intensity: { type: 'number' },
        color: { type: 'array', items: { type: 'number' } },
        coneAngle: { type: 'number' },
      },
    },
  },
]
