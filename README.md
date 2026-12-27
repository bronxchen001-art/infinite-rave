# INFINITE RAVE

**在浏览器里，即兴演奏一场永不停歇的电子音乐现场。**

按下播放，鼓组、贝斯和主音从第一小节开始生成。让引擎沿着相近的 Techno 分支慢慢变化，或自己接管节奏，切到下一段。碰到喜欢的瞬间，即使没按录音，也能把刚才的声音保存下来。

[单文件播放器](INFINITE%20RAVE.html) · [14 张实机图解](docs/GALLERY.md) · [51 秒风格试听](docs/techno-14.m4a) · [使用手册](docs/MANUAL.md) · [引擎设计](TECHNO-UNIVERSE.md)

![INFINITE RAVE 演奏界面。日落山脊随音乐变化，Hypnotic 正以 136 BPM 漂移，下一站为 Raw。](docs/screenshots/01-overview.webp)

## 第一次演奏

1. 打开 [INFINITE RAVE.html](INFINITE%20RAVE.html)，在 GitHub 文件页点击 **Download raw file**，用桌面 Chrome 打开下载的 HTML。字体、合成器和视觉效果都在文件里。播放无需账户、服务器或 API 密钥。
2. 按空格，听 Hypnotic 开场。默认每 8 小节转向一个相近的分支。想快速比较声音，在「Techno 宇宙」选「探索」，调成 4 小节，输入 **132 BPM**。
3. 进入「现场」，点 **BUILD**。下一小节开始蓄力，四小节后进入 **DROP**。想留住刚才的过渡，点右上角「导出」→「最近 30 秒」。

下载完整项目后，还可以打开 [docs/tour.html](docs/tour.html)，一边看图一边点选 14 段试听。GitHub 网页上直接查看[图文版](docs/GALLERY.md)。

## 让 Techno 自己变换

| 想怎么听 | 模式 | 会听到什么 |
| --- | --- | --- |
| 只听一种 | 锁定 · LOCK | 分支保持不变，旋律、鼓点和段落继续变化。 |
| 慢慢换 | 漂移 · DRIFT | 优先选择最近没听过的相邻分支。每站可设 4 至 128 小节。 |
| 都听一遍 | 探索 · EXPLORE | 每轮走完 14 个分支。同一种子和设置可重现路线。 |
| 听一整场 | 旅程 · JOURNEY | 30、60 或 120 分钟，从 Deep 推向 Hard，再经 Melodic 回到开场。点击时间轴可跳站。 |
| 自己配比 | 融合 · FUSION | 选多个分支，共同决定同一套声部的节奏、音色和效果。 |

![60 分钟旅程的八个站点，当前为 Acid，下一站是 Industrial](docs/screenshots/02-journey.webp)

**试一组混合音色。** 选「融合」，保留 Hypnotic 40%、Industrial 30%、Acid 20% 和 Melodic 10%。把 Acid 拉高，听低音的重音和滑音如何变化。想专注比较音色，先固定 BPM。打开「跟随速度」即可恢复自动变速。

![四种分支的相对权重滑杆和实时换算的百分比](docs/screenshots/03-fusion.webp)

[试听全部 14 个分支](docs/techno-14.m4a) · 立体声 · 132 BPM · 每种两小节。试着从 21.82 秒开始听 Acid，再听 Industrial 和 Hard，比较底鼓尾音与金属打击的变化。

## 边听边改

![在霓虹隧道场景中编辑六行十六步音序器，当前段落为 DROP](docs/screenshots/04-live.webp)

| 工作区 | 可以这样试 |
| --- | --- |
| 现场 | 点格子改写某一步，右击或长按交还给引擎。FREEZE 循环当前小节，MUTATE 保留主题并改变音色。 |
| 调音台 | 在八个声部之间分配音量，切换 303 Acid 或 FM，微调截止频率、共振、混响、延迟和侧链。 |
| 双盘 DJ | 从 Acid Techno 混入 Melodic House。手动推交叉推子，或让两盘在 1、2、4、8 小节内自动交接。 |
| 演化 | 选择段落走向，再用手绘曲线让滤波器每四小节开合一次。 |
| 音乐 DNA | 捕获两组参数，调整融合比例。用「喜欢」「跳过」改变本机的推荐偏好。 |
| 智能指令 | 试试「135 BPM 柏林工业 Techno，加入 Acid Bass」。默认使用本地规则，设备端模型可选。 |
| 工程 | 收藏小节、保存版本，导出 JSON 后可在另一台电脑继续编辑。 |
| MIDI | 学习硬件旋钮的 CC 信号，接收或发送时钟，也能把生成的音符送到外部合成器。 |

![双盘把 Acid Techno 混进 Melodic House，可控制过渡长度、扫频和节拍重复](docs/screenshots/06-dj.webp)

六种主风格涵盖 **Techno、Psytrance、Hardstyle、Dubstep、Melodic House、Drum & Bass**。Techno 内部还有 Detroit、Minimal、Dub、Hypnotic、Deep、Melodic、Acid、Industrial、Hard、Raw、Peak Time、Schranz、Psy、Ambient。

## 录音、分轨与演出画面

- **保存刚才听到的声音**　回溯最近 15、30、60 秒，或按 R 实时录成 WAV。双盘过渡和现场操作会录进去。
- **带到 DAW 继续做**　从当前小节渲染 4、8、16 或 32 小节的主盘。可选混音 WAV、鼓组 WAV、八分轨 ZIP 和带速度变化的多轨 MIDI。
- **录下画面**　按 F 进入沉浸模式，或把独立视觉窗口拖到投影屏。「录制音画」只捕捉视觉与音乐。单次实时音频、视频录制上限均为 10 分钟。

![九种实时视觉中的四种。引力黑洞、霓虹隧道、粒子海洋与迷幻分形。](docs/screenshots/14-visuals.webp)

## 本地运行与开发

双击 `index.html` 直接运行源码。使用近期版本的 Node.js 可做以下检查和构建，无需安装 npm 包。

```sh
node test.mjs
node bundle.mjs
```

第一条检查编曲、风格路线、变速时长、指令和 MIDI。第二条把脚本、样式、字体和字体许可合并为可离线分发的 `INFINITE RAVE.html`。

项目使用 Web Audio 合成声音，WebGL 绘制视觉，缺少 GPU 加速时退回简化的 Canvas 画面。MIDI、设备端模型和视频编码取决于浏览器及本机设备。Unbounded 字体采用 [SIL Open Font License 1.1](fonts/OFL.txt)。

[查看全部截图](docs/GALLERY.md) · [快捷键、录音限制与工程备份](docs/MANUAL.md) · [路线和声音设计](TECHNO-UNIVERSE.md)
