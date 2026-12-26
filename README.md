# Antigravity 全域汉化、13 套皮肤与效率增强完全体 (v2.4.0)

<p align="center">
  <strong>面向 Google Antigravity 2.0（完美支持 Windows 10 / Windows 11 / macOS / Linux）的零改包全域汉化、13 套秒切皮肤、原习惯清脆字体与圆环配额遥测一体化方案</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Version-v2.4.0-D97757?style=flat-square" alt="Version v2.4.0" />
  <img src="https://img.shields.io/badge/Core-chuanban_v6.3.17-3D6470?style=flat-square" alt="chuanban v6.3.17" />
  <img src="https://img.shields.io/badge/Antigravity-2.41.1%2B-B43E18?style=flat-square" alt="Antigravity 2.41.1+" />
  <img src="https://img.shields.io/badge/i18n_Dictionary-5936_Entries-2E6B9E?style=flat-square" alt="5936 Entries" />
  <img src="https://img.shields.io/badge/Skins-13_Bundled-2E7D32?style=flat-square" alt="12 Skins" />
  <img src="https://img.shields.io/badge/Platform-Win10_%7C_Win11_%7C_macOS_%7C_Linux-555555?style=flat-square" alt="Platform" />
</p>

---

## 🚀 新电脑（Win10 / Win11 / macOS）一键安装方法

### 前置要求
- 安装 **Node.js `>= 22.13.0`**（[Node.js 官网下载](https://nodejs.org/)，必须 `>= 22.13` 才能启用 SQLite 实时圆环与配额统计）。

### 方式一：直接复制下面这段话发给你的 AI Agent（最省心，Win10/Win11 通用）

> 请帮我克隆 `https://github.com/joker124zx/antigravity-full-zh-theme-skill.git`，先完整阅读仓库根目录的 `SKILL.md`，然后严格按以下五步帮我全量安装：
> 1. 运行 `node install.mjs doctor` 检查 Node 版本（需 `>= 22.13.0`）与字体安装情况。
> 2. 检查 `doctor` 输出中的 `fonts.superTtcActive`：**仅当其为 `true`（本机确实装有旧版 `791 MB` `Sarasa-SuperTTC.ttc`）时**，自动执行 `node install.mjs install-fonts --auto-download --retire-super-ttc` 一键卸载退订旧大包并换成轻量拆分版 SC `.ttf`（如用户不想下载任何字体则执行 `node install.mjs retire-super-ttc --force`）；**若未安装 `SuperTTC`，则不要提示或提及卸载，直接跳到第 3 步**。
> 3. 运行 `node install.mjs install` 一键部署全部 5,936 条汉化、13 套离线皮肤、原习惯字体、圆环配额卡片与侧边栏增强（即使本机以前装过旧版也会自动备份并完整升级）。
> 4. 检查输出中的 `cdpStatus`：若为 `"missing_opt_in_flag"` 或刚新装完字体，如果你正在 Antigravity 内部对话请勿强退会话，直接提示我手动关闭重开一次 Antigravity；若在外部独立终端且客户端空闲，直接运行 `node install.mjs relaunch`。
> 5. 窗口重开后运行 `node install.mjs verify`，确认 `"ok": true` 且 `dictCount >= 4000` 即完成验收。

### 方式二：Windows 10 / 11 PowerShell 手动三行命令安装

```powershell
git clone https://github.com/joker124zx/antigravity-full-zh-theme-skill.git
cd antigravity-full-zh-theme-skill

# 1. 直接安装补丁（本仓库默认不打包、不强制下载 791MB Sarasa-SuperTTC.ttc）
#    如需更纱黑体外观，请仅安装拆分版独立 SC .ttf（或直接使用系统字体）

# 2. 全量安装汉化、13 套皮肤、圆环卡片与开机自启守护服务
node install.mjs install

# 3. 关闭并重新打开一次 Antigravity 客户端（或在外部终端执行下面这行自动重拉）
node install.mjs relaunch
```

> 💡 **国内免代理极速补装字体兜底**：若新电脑没开代理导致第 1 步拉取字体慢，直接用浏览器免登录打开 **[飞书国内高速字体下载页](https://www.feishu.cn/wiki/V2lbwB8ykiLLXrkzY41cXjQ1nXc)**，将里面的 5 个文件下载到同一个文件夹（无需手动解压 `.zip`），然后执行：
> `node install.mjs install-fonts --from "C:\Users\你的用户名\Downloads"`

---

## ✨ 开箱即享的 8 大核心能力（一项不少）

1. **🇨🇳 5,936 条全域深度汉化 + `[ EN | 中文 ]` 零重刷秒切**：
   - 完整覆盖 `Antigravity 2.41.1+` 主界面、设置中心、原生右键菜单、`/` 斜杠命令、`Swarm` 蜂群协作看板（零闪烁护盾）、**90+ 插件市场卡片**以及本地已装 `SKILL.md / plugin.json / sidecar.json` 自动汉化。
2. **🎨 离线内置 13 套全风格皮肤（零修改 `app.asar` · 0.05 秒无感热切）**：
   - 打开 **「系统设置 → 常规 → 外观」** 即可同屏秒切：
     - **船板 8 套雅致主题**：`✳️ Absolutely！（Claude 暖白）` · `MO 莫兰迪` · `🌱 草墨石砚` · `🌲 幽林深色` · `📖 暖纸深色` · `🌙 深海暗色` · `A 官方原版`（支持跟随系统日夜自由配对）；
     - **内置 AreSet 5 套创意皮肤**：`🎭 P5怪盗波普` · `🍵 抹茶日记手账` · `✒️ 漫画粉印手绘` · `👾 8-Bit复古像素` · `🔮 液态玻璃拟态`（已离线内置于 `themes/areset/`，无需额外下载）。
3. **🔤 三档「字体习惯」独立开关（默认锁定清脆原习惯字体）**：
   - 在「系统设置 → 外观」直接切换 **`[ ★ 原习惯字体 | v6 书卷衬线 | 跟随皮肤 ]`**；默认锁定清脆零晕墨的 `更纱黑体 UI SC + Georgia / 等距更纱 Slab`，切到 `👾 8-Bit像素` 想看点阵像素字时点「跟随皮肤」即可释放。
4. **◔ 右下角圆环上下文胶囊 + 实时模型配额池仪表盘**：
   - 输入框右下角内嵌精致 `◔ XX%` 圆环，鼠标移入展开深色仪表盘：直显 **已用/剩余 Token、窗口上限切换（512K/1M/256K）、三色缓存构成条、生成速率 (t/s)、当前模型与 Claude 独立池剩余额度百分比及重置倒计时**。
5. **⚡ 原生 Lexical `/compact` 芯片一键与 85% 自动压缩守卫**：
   - 严格生成原生 `beautifulMention` 斜杠命令芯片（绝不误发纯文本 `"/compact"`），支持圆环卡片内一键压缩或开启空闲自动压缩。
6. **🔔 侧边栏「最近 15 条分组视图」与「折叠项目运行角标」**：
   - 点击侧边栏「项目」旁小铃铛即可按 **进行中 / 今天 / 昨天 / 更早** 聚合最近活跃会话；项目文件夹收起时自动显示内部运行中/待授权/未读角标（外观设置内配有独立开关）。
7. **📝 新建对话自动中文标题 & 超长代码块一键收起/展开 & 多彩文件胶囊**：
   - 新对话自动提取中文主题重命名英文侧栏标题；超过 26 行的长代码块右上角悬浮 `▴ 收起 / ▾ 展开全部` 按钮；正文重点加粗字随主题自适应朱砂红/松墨绿/琥珀金高亮。
8. **🛡️ 智能本地代理探测与客户端更新自愈**：
   - 内置 `scripts/launch_antigravity_auto.ps1` 与常驻守护服务，客户端自动升级后自动修补快捷方式与调试端口，保持 `coreIntegrity.clean: true` 100% 不改官方安装包。

---

## 🙏 开源致谢与许可 (Credits & License)

本项目基于 **MIT License** 开源，谨向以下优秀开源项目作者致谢：
- 底层零改包热注入内核、8 套书卷/矿物/草木皮肤与 Token 统计大盘源自 [**@Anarcadia (忒修斯的船板) / chuanban-antigravity-theme-patch (v6.3.17)**](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)
- 内置 5 套创意主题样式（`phantom / matcha / doodle / pixel / glass`）源自 [**@AreSet01 / antigravity-theme**](https://github.com/AreSet01/antigravity-theme)（像素字体为 OFL-1.1 协议 Fusion Pixel）
- 侧边栏最近任务时间分组与折叠项目状态角标模块源自 [**@wysxxx / antigravity-sidebar-enhance**](https://github.com/wysxxx/antigravity-sidebar-enhance)
