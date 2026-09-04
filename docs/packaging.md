# 打包与发布

日常验证可运行 `npm run package:quick`。它直接复用 `node_modules/electron/dist`，只生成当前电脑平台的未压缩应用目录，不下载 Electron，也不制作 DMG、ZIP 或 portable 安装包。

完整发布前运行一次 `npm run release:prepare-electron`。命令会按项目声明的 Electron 版本，把 macOS arm64、macOS x64 和 Windows x64 运行时放入被 Git 忽略的 `.cache/electron-dist/<version>/`。之后运行 `npm run release:cached`，完整构建不会再访问 Electron 下载源，并生成 macOS Universal、macOS arm64 和 Windows x64 三种架构产物。

升级 Electron 后需要重新执行准备命令。完整发布即使已有缓存，仍需花时间合并 macOS 通用应用并压缩各平台安装包。构建日志中的 downloaded/extracted 也可能表示正在解压本地缓存，而不是重新联网下载。
