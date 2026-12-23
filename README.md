# 小星 X-01

V0.9 Windows 桌面伙伴，支持三维模型、本地中文对话、语音交互、视觉识别、长期记忆、本地唤醒、主动陪伴和学习助手。

按 **L** 打开学习助手，在「计划」设任务和专注时长，在「周报」看近七天统计。也可按 **C** 点学士帽，使用本地 AI 辅导、错题本和知识卡片。已部署 V0.8 的电脑无需新增组件。学习库保存在本机 `data/study.sqlite`。操作、隐私及复测方法见[使用说明](使用说明.md)。

按 **S** →「唤醒与陪伴」。默认安静，麦克风唤醒单独授权，每次启动默认关闭。开启后说“小星小星”，等「正在听」亮起再提问。朗读时说“小星停下”打断。点麦克风标志关闭唤醒。

已安装 V0.7 组件的电脑只需补装唤醒模型，命令为 `python.exe -B .\tools\voice_runtime.py --wake-only`。不使用唤醒功能时可跳过。退出旧版后双击 `启动小星.bat`，按 **C**，点书本图标进入「记忆与成长」。长期记忆默认关闭，开启后能跨对话使用已确认的资料。记忆和成长统计以明文保存在本机 `data/memory.sqlite`，与聊天记录分开管理。

## 运行

已有运行组件和模型时，双击 `启动小星.bat`。升级后先退出原来的窗口。按 **C** 打开对话，点喇叭图标可试听和设置语音。按 **V** 打开视觉面板。麦克风与摄像头独立授权，每次启动都关闭。

从源码首次部署时，在 Windows x64 项目目录使用 PowerShell 和 Python 3.11 或更高版本运行以下命令。第 2、3 条安装对话模型和运行组件，第 4 条安装本地语音。需要网络，建议至少留出 6 GB 空间。下载中断后可重新运行。从 V0.5 升级只需最后一条。

```powershell
python.exe -B .\tools\runtime.py
python.exe -B .\tools\ai_runtime.py
python.exe -B .\tools\model.py
python.exe -B .\tools\voice_runtime.py
```

对话使用 [Qwen3-4B-Instruct-2507 的 Q4_K_M 量化版](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF) 和 [llama.cpp b13599](https://github.com/ggml-org/llama.cpp/releases/tag/b13599)。安装脚本按 SHA-256 校验文件。模型和运行组件位于 `local-ai/`。正常使用不需要 API 密钥或联网。

唤醒使用 [sherpa-onnx 中英双语关键词模型](https://k2-fsa.github.io/sherpa/onnx/kws/pretrained_models/) Zipformer 3M，压缩包约 33 MB，已纳入语音安装脚本。详见 [唤醒与陪伴测试记录](唤醒与陪伴测试记录.md)。

语音用 [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 2.0.4 的 Windows x64 Node 组件加载 [SenseVoice Small INT8](https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models) 和 [Kokoro 中英双语 INT8 v1.1](https://k2-fsa.github.io/sherpa/onnx/tts/pretrained_models/kokoro.html)。文件在 `local-ai/voice/`，基础组件与唤醒模型含压缩包约 900 MB。日常使用 Electron 自带的 Node 运行环境，Windows 中文语音可备用。分发前请核对各模型及运行组件的许可。

可选的「小星 · 专属 B（本机）」采用 ZipVoice；仅在已配置本地模型和授权参考音频时可用。参考录音、试听和模型不随仓库分发，新电脑可继续选择原有可安装声线。

查看 [使用说明](使用说明.md)、[记忆测试记录](记忆测试记录.md)、[语音测试记录](语音测试记录.md) 和 [视觉测试记录](视觉测试记录.md)。

本仓库不包含本机快捷方式、模型、运行时、聊天记录、个人存档、备份或测试输出。视觉集成测试用到的样例图也未上传；纯逻辑测试可直接用 Node.js 运行 `node .\tests\behavior.mjs` 和 `node .\tests\vision-logic.mjs`。对话逻辑测试使用 `node .\tests\chat-logic.cjs`，另加 `--real` 可使用已安装的模型测试多轮对话。
