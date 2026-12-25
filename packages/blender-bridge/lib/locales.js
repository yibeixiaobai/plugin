export const COPY = {
  title: {
    zh: 'Blender 本地桥接',
    en: 'Blender Local Bridge',
  },
  hint: {
    zh: '通过本地 TCP Socket（默认 127.0.0.1:9876）连接 Blender Add-on，兼容开源 mcp-for-blender 协议。',
    en: 'Connects to the Blender Add-on over TCP Socket (default 127.0.0.1:9876), compatible with mcp-for-blender.',
  },
  activation: {
    title: {
      zh: '启用 Blender 桥接',
      en: 'Enable Blender Bridge',
    },
    description: {
      zh: '点击「一键安装 Add-on」后，在 Blender 偏好设置 → 插件中启用 Blender Bridge (MCP)，并在 3D 视口 N 面板点击 Start Server。',
      en: 'Install the add-on, enable "Blender Bridge (MCP)" in Blender Preferences > Add-ons, and click Start Server in the 3D Viewport N-panel.',
    },
  },
  connect: {
    zh: '检测连接',
    en: 'Check connection',
  },
  notice: {
    installedAddon: {
      zh: '已安装 Blender Add-on，请在 Blender 中启用并启动服务。',
      en: 'Installed Blender Add-on. Enable it in Blender and start the server.',
    },
    checked: {
      zh: '已完成 Blender 连接检测。',
      en: 'Blender connection check completed.',
    },
  },
}
