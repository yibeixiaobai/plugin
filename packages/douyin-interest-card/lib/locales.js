export const COPY = {
  title: {
    zh: '抖音兴趣卡',
    en: 'Douyin Interest Card',
  },
  hint: {
    zh: '通过官方 @open-dy/interest-card-cli 完成登录与兴趣卡协作；插件不读取或保存 Cookie。',
    en: 'Connects via the official @open-dy/interest-card-cli. The plugin never reads or stores cookies.',
  },
  activation: {
    title: {
      zh: '启用抖音兴趣卡',
      en: 'Enable Douyin Interest Card',
    },
    description: {
      zh: '先安装官方兴趣卡 CLI（固定 npm 官方源与渠道码），再在浏览器中完成抖音创作者中心授权，即可拉取或创建兴趣卡。',
      en: 'Install the official Interest Card CLI from npmjs.org and authorize in Douyin Creator Center to list, pull, or create cards.',
    },
  },
  connect: {
    zh: '连接抖音创作者中心',
    en: 'Connect Douyin Creator',
  },
  install: {
    zh: '一键安装兴趣卡 CLI',
    en: 'Install Interest Card CLI',
  },
  check: {
    zh: '检测环境',
    en: 'Check environment',
  },
  openBrowser: {
    zh: '打开授权页面',
    en: 'Open authorization page',
  },
  cancel: {
    zh: '取消',
    en: 'Cancel',
  },
  relogin: {
    zh: '重新登录',
    en: 'Sign in again',
  },
  signOut: {
    zh: '退出登录',
    en: 'Sign out',
  },
  signOutConfirm: {
    title: {
      zh: '退出抖音创作者中心登录？',
      en: 'Sign out of Douyin Creator Center?',
    },
    body: {
      zh: '将清除本机 interest-card-cli 保存的登录态（~/.douyin-ai-cli/config-creator.json）。之后拉取或创建兴趣卡需要重新授权。',
      en: 'This clears the local interest-card-cli session. You will need to authorize again to list, pull, or create interest cards.',
    },
    confirmLabel: {
      zh: '退出登录',
      en: 'Sign out',
    },
  },
  retry: {
    zh: '重试',
    en: 'Retry',
  },
  notice: {
    installed: {
      zh: '已完成兴趣卡 CLI 安装检测。',
      en: 'Interest Card CLI installation finished.',
    },
    connected: {
      zh: '抖音创作者中心已授权。',
      en: 'Douyin Creator Center authorized.',
    },
    signedOut: {
      zh: '已退出抖音创作者中心登录。',
      en: 'Signed out of Douyin Creator Center.',
    },
    checked: {
      zh: '已完成兴趣卡环境检测。',
      en: 'Interest Card environment check completed.',
    },
  },
}
