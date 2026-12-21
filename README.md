# 小星 X-01

Windows 桌面伙伴，支持三维模型、表情互动和可选的本地摄像头识别。

## 运行

1. 在 Windows x64 的项目目录中运行 `python .\tools\runtime.py`，下载并校验项目所需的 Electron。
2. 双击 `启动小星.bat`。
3. 查看 [使用说明](使用说明.md) 和 [视觉测试记录](视觉测试记录.md)。

本仓库不包含本机快捷方式、运行时、个人存档、备份或测试输出。视觉集成测试用到的样例图也未上传；纯逻辑测试可直接用 Node.js 运行 `node .\tests\behavior.mjs` 和 `node .\tests\vision-logic.mjs`。
