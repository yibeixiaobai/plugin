export const COPY = {
  title: {
    zh: 'After Effects 本地桥接',
    en: 'After Effects Local Bridge',
  },
  hint: {
    zh: '默认通过零签名 File IPC 连接本地 AE；安装可选 CEP 扩展后自动切换为低延迟 HTTP 通道。',
    en: 'Connects to local AE via signature-free File IPC by default, automatically upgrading to low-latency HTTP when the optional CEP panel is running.',
  },
  activation: {
    title: {
      zh: '启用 AE 桥接',
      en: 'Enable AE Bridge',
    },
    description: {
      zh: '运行 `ae-cli setup jsx` 安装后台轮询脚本，并在 AE 中开启「允许脚本写入文件和访问网络」。',
      en: 'Run `ae-cli setup jsx` to install the startup worker and enable "Allow Scripts to Write Files and Access Network" in AE.',
    },
  },
  connect: {
    zh: '检测连接',
    en: 'Check connection',
  },
  notice: {
    installedJsx: {
      zh: '已安装 AE JSX 桥接脚本，请重启 After Effects 或在文件→脚本中运行。',
      en: 'Installed AE JSX bridge scripts. Restart After Effects or run them from File > Scripts.',
    },
    installedCep: {
      zh: '已安装可选 CEP 扩展面板，请在 AE 菜单「窗口 → 扩展 → AE Bridge」中打开。',
      en: 'Installed optional CEP panel. Open it via Window > Extensions > AE Bridge.',
    },
    checked: {
      zh: '已完成连接状态检测。',
      en: 'Connection check completed.',
    },
  },
}
