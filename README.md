# Winkoo 自建插件市场

这是一个基于 GitHub 托管的 Winkoo 插件市场模板仓库。你可以把自己的插件放在 `packages/` 下，也可以在 `plugins.txt` 中收录其他 npm 包或 Git 仓库，生成根目录的 `index.json` 后推送到 GitHub 即可作为 Winkoo「发现」页的插件市场源。

## 目录结构

```text
.
├── index.json                  # 插件市场索引文件（Winkoo 直接读取此文件）
├── plugins.txt                 # 索引来源列表（供生成器读取）
├── pnpm-workspace.yaml         # 声明 packages/* 为 workspace 包
├── package.json
├── scripts/
│   └── generate-index.sh       # 调用 Winkoo 生成器更新 index.json
└── packages/
    └── _template/              # 插件组合包（bundle）模板
        ├── package.json        # 声明 dsh.bundle、exports、icon 等
        ├── cordis.patch.yml    # 挂载到 Winkoo 的 Cordis 补丁
        ├── icon.svg
        ├── locale/
        │   ├── en.json
        │   └── zh.json
        ├── src/
        │   └── index.ts
        ├── README.md
        └── README.zh.md
```

## 快速开始

### 1. 添加你的插件

复制 `packages/_template` 为新目录，例如 `packages/my-plugin`：

1. 修改 `package.json`：
   - 设置唯一的 `name`（如 `@your-name/winkoo-my-plugin`）和 `version`
   - **删除 `"private": true`**（模板默认设为私有，避免被意外收录）
   - 保持 `dsh.bundle.patch` 指向 `./cordis.patch.yml`
2. 修改 `cordis.patch.yml` 中的 `id` 和 `name` 与你的包名一致。
3. 在 `src/index.ts` 实现插件逻辑，并更新 `locale/en.json`、`locale/zh.json`、`icon.svg`、`README.md` / `README.zh.md`。

### 2. 推送到 GitHub

```sh
git init
git add .
git commit -m "init plugin market"
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

### 3. 自动同步到 Gitee

仓库包含 `.github/workflows/sync-to-gitee.yml`，每次推送到 GitHub 的 `main` 分支都会同步提交和标签到 Gitee。

在 GitHub 仓库的 **Settings > Secrets and variables > Actions** 中配置：

- Secret `GITEE_USERNAME`：Gitee 用户名
- Secret `GITEE_TOKEN`：具有目标仓库写入权限的 Gitee 私人令牌
- Variable `GITEE_REPOSITORY`：目标仓库的 `owner/repo`，例如 `yibeixiaobai/plugin`

配置后手动运行一次 **Sync to Gitee** 工作流，或者推送一次提交到 `main`。

### 4. 生成 `index.json`

编辑 `plugins.txt`，填入你的 GitHub 仓库地址（以及其他想收录的 npm 包或 Git 仓库），然后运行：

```sh
pnpm run generate:index
```

生成器会扫描仓库中的 `packages/*`（通过 `pnpm-workspace.yaml`）以及每个发布的 tag / 默认分支，自动生成并校验根目录的 `index.json`（过大的图标会输出到 `icons/` 目录）。之后提交并推送 `index.json`：

```sh
git add index.json icons/ 2>/dev/null || git add index.json
git commit -m "chore: update plugin market index"
git push
```

> 提示：你也可以不运行生成器，直接手动维护根目录的 `index.json`。

### 5. 在 Winkoo 中使用

1. 打开 Winkoo 的 **插件 → 发现**。
2. 点击 **添加索引源**，输入你的 GitHub 仓库地址：
   - `https://github.com/<your-username>/<your-repo>`
   - 如果是私有仓库，请先在运行 Winkoo Host 的机器上配置好 Git 凭据或 SSH 密钥，并使用 `git+ssh://git@github.com/<your-username>/<your-repo>.git`。
3. 添加后，该市场会保存在当前 profile 中，并作为「发现」页的默认展示源。
