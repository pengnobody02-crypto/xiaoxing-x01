# 小星 X-01

V0.5 Windows 桌面伙伴，支持三维模型、表情互动、本地中文对话和可选的摄像头识别。

## 运行

已有运行组件和模型时，双击 `启动小星.bat`。按 **C** 打开对话，按 **V** 打开视觉面板。摄像头每次启动时都处于关闭状态。

从源码首次部署时，在 Windows x64 项目目录使用 PowerShell 和 Python 3.11 或更高版本运行以下命令。后两条仅用于对话功能，需要网络和大约 5 GB 临时磁盘空间。下载中断后可重新运行。

```powershell
python.exe -B .\tools\runtime.py
python.exe -B .\tools\ai_runtime.py
python.exe -B .\tools\model.py
```

对话使用 [Qwen3-4B-Instruct-2507 的 Q4_K_M 量化版](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF) 和 [llama.cpp b13599](https://github.com/ggml-org/llama.cpp/releases/tag/b13599)。安装脚本按 SHA-256 校验文件。模型和运行组件位于 `local-ai/`。正常使用不需要 API 密钥或联网。

查看 [使用说明](使用说明.md) 和 [视觉测试记录](视觉测试记录.md)。

本仓库不包含本机快捷方式、模型、运行时、聊天记录、个人存档、备份或测试输出。视觉集成测试用到的样例图也未上传；纯逻辑测试可直接用 Node.js 运行 `node .\tests\behavior.mjs` 和 `node .\tests\vision-logic.mjs`。对话逻辑测试使用 `node .\tests\chat-logic.cjs`，另加 `--real` 可使用已安装的模型测试多轮对话。
