# AGENTS.md

本项目是 Axure11 导出的 B 端 SaaS 运营/管理后台静态原型，用于 GitHub Pages。保持 Axure 目录、运行方式和菜单导航，不改造成现代前端工程。

## 版本与改动范围

- 本仓库根目录是自研版，入口 `index.html`，继续使用原 GitHub Pages 地址；`us/` 是美国版，入口 `us/index.html`，从同一站点的 `us/` 路径访问。
- 未指定版本且上下文无美国版指向时，默认修改自研版。美国版任务先读 `us/AGENTS.md`。下文通用规范中的“项目根目录”和相对路径均指目标版本目录。
- 两版各自维护页面、`data/document.js`、`files/`、`custom/`、运行资源和 `scripts/ai-menu-snapshot.json`。只改目标版本；用户要求两版同步时，分别修改和验证。
- 重新导出 Axure 时保留另一版。若自研版导出会清空目标目录，先导出到临时目录，再更新自研版文件，保留 `us/`。恢复或保存菜单快照时在目标版本目录执行脚本。

## 子代理协作

- 有两个及以上相互独立、可单独验收且没有文件或共享状态冲突的子任务时，主代理应尽量并行派发；存在依赖、共享写入或并行成本明显更高时，按依赖串行处理。复杂架构和关键决策由主代理负责。
- 子代理统一使用 gpt-6.1-sol。主代理根据任务复杂度选择推理等级：简单任务用低等级，常规任务用中等级，复杂或关键任务用高等级；拿不准时上调。
- 派发时说明目标、读写范围和文件归属、依赖与汇合点、禁止事项、验收及验证方式。子代理先读本端规则，只在授权范围内工作；遇到范围外事项或需要决策时报告 ESCALATE 并暂停相关工作，不得自行派生子代理。
- 主代理负责调度、冲突整合和最终审阅验证；并发数量服从运行环境限制。本端独立使用时本节直接生效，跨端任务遵守根目录规则并先确认工作区权限。

## 自研版操作手册任务

- 编辑 `B端后台操作手册.docx` 前先遵守 `操作手册编辑规则.md`。用户消息以“操作手册”开头时，默认只改手册；未明确要求时不改 HTML、菜单或页面 CSS/JS。
- 用户要求“按小节重建”或“新增图片后更新内容”时，整节重建：图片放 `custom/assets/manual-*/`，`scripts/manual-*.json` 明确 `module/image/caption/bullet` 顺序，`keep_existing_media=false`。
- 聊天截图是第一图源；优先级为当前会话原图、线程历史原图、Codex 日志原图、用户路径，之后才考虑旧 Word/HTML/Pillow 图。优先用 `scripts/extract_chat_images_from_codex_log.py`，失败后才做小范围日志定位。
- 原图确认后，脚本只引用该图，不保留自动示意图、HTML 截图等 fallback 分支。

## 硬性规则

- 只用静态 HTML、CSS、JS 和 Axure 页面壳；路径使用相对路径。
- 不引入 React、Vue、Angular、NextJS、Vite、Webpack、npm、TypeScript 工程化、Tailwind CLI、SPA 路由或大型 UI 框架。
- 不修改 `resources/`、Axure runtime、原有页面核心逻辑和全局 CSS，除非用户明确要求。
- 自定义资产放 `custom/`、`custom/css/`、`custom/js/`、`custom/assets/`；要进 Axure 菜单的 AI HTML 默认放项目根目录，不放 `custom/pages/`。
- 不依赖绝对路径、构建命令或外部网络资源，不为菜单调整移动 HTML，不批量改写无关文件。
- 中文文件名/内容使用 UTF-8；PowerShell 读取中文显式加 `-Encoding UTF8`。

## 新增菜单页面

先读取目标父级菜单片段、一个相近页面及所需组件，不默认全项目扫描。推荐结构：

```text
页面名.html
files/页面名/data.js
files/页面名/styles.css
custom/css/页面名.css
custom/js/页面名.js
```

HTML 引用 `resources/css/axure_rp_page.css`、`data/styles.css`、页面 styles、自有 CSS、`data/document.js`、页面 data、`custom/js/axure-custom-page-ready.js`、`resources/scripts/axure/ios.js`；有独立交互时再引自有 JS。

- Axure 脚本按相近稳定页面的顺序完整加载，保持正常同步脚本；不对 Axure runtime 使用 `defer`/`async`，不以轻量桥接代替 runtime。页面 data 和 Axure ready 初始化完成后再加载页面自有 JS，优先放在 `</body>` 前。

- `#base` 保持 Axure 空容器，自定义布局放内部容器；JS 渲染表格、Tab、弹窗或编辑态时，HTML 先有首屏静态内容/空态，JS 等 DOM 就绪并保护关键节点。
- 多 Tab 按截图顺序准备完整数据；编辑、保存、取消、确认弹窗应能回到正确状态。
- `files/页面名/styles.css` 即使为空也必须存在并引用。
- `files/页面名/data.js` 调用 `$axure.loadCurrentPage(...)`，保证 `url`、`page.packageId`、`page.name`、`variables`、`diagram.objects` 正确。通过 `index.html?id=...` 进入时，对齐稳定页面的完整最小结构，包含 `defaultAdaptiveView`、`adaptiveViews`、`sketchKeys`、annotations/style、masters/objectPaths 等必要字段。

## 组件库

- 先查 `custom/component-library/component-map.json`，再复用 `snippets/*.html`；按业务替换字段、列名、按钮和默认数据。
- 使用组件库样式时引用 `css/tokens.css`、`css/components.css`；只有 Tabs、弹窗、筛选重置、批量选择等交互才引 `js/components.js`。
- 组件类名保持 `cl-`，交互属性保持 `data-cl-*`；无匹配组件时先在目标页实现，确认可复用后再补组件库。不自动迁移旧页面或改无关页面。
- 页面自行实现样式时使用页面作用域类名，不仅为复用 `cl-` 命名而加载组件库 CSS。

## 菜单与快照

- 只改 `data/document.js` 的 `sitemap.rootNodes`，保留 `$axure.loadDocument(...)` 外壳；用 Node 解析对象后修改回写，不手拼压缩长行。
- 页面 id 唯一，`pageName`/`url` 与文件一致；复用节点时保留 `id/pageName/url/children`。按稳定 id 找父级和重复项，只插入/覆盖目标节点；例如 `用户管理` 常用 id 为 `user_management`。
- 写入后校验 sitemap id、`packageId`、页面 `url/name`、父级归属和文件存在；中文验证用稳定 id/url 或 Unicode 转义，不打印完整 sitemap。
- 菜单基准为 `scripts/ai-menu-snapshot.json`；Axure 重导出后执行 `.\restore-ai-menu.cmd`。调整目录或确认当前结构为新基准后执行 `.\restore-ai-menu.cmd save`；恢复时保留快照中没有的新导出节点。
- 新增 AI 节点 id 必须唯一。菜单中文码点异常时先修复，不保存 `????` 快照。

## 活动通用配置：人群限制

- 活动模板的基础通用配置包含以下人群限制项：代理限制、用户标签限制、参与活动 APP、同设备参与限制、APP 类型限制。新增或优化活动模板时按本规范配置；按参考页面保持字段顺序和紧凑布局。不要把“是否可见 / 前台显示”开关误当成人群限制的通用字段。
- 代理限制提供“不限 / 排除渠道 / 包含渠道”；选择排除或包含后才显示渠道多选器，渠道选项读取渠道管理的共享数据，支持搜索。选择了限制模式时至少选一个渠道；排除模式下所选渠道不可参与，包含模式下仅所选渠道可参与。
- 用户标签限制提供“不限 / 排除标签 / 包含标签”；选择排除或包含后才显示用户标签多选器，标签选项读取共享用户标签数据，支持搜索。选择了限制模式时至少选一个标签；包含模式命中任一标签即可参与，排除模式命中任一标签不可参与。
- “参与活动 APP”提供 iOS、Android、PC 三个复选项，默认全选；各端状态表达该端能否参与，至少保留一个可参与端。
- “同设备参与限制”按参考样式提供独立启用开关，默认关闭。未有统一产品字段约定时，不自行增加阈值、次数或设备数输入项。
- “APP 类型限制”使用共享 APP 类型选项的下拉框，默认空值“不限制”；有具体 APP 类型约束时再选择。除参考明确要求外不把单选下拉改成多选。
- 人群限制选择器的显示、搜索、选择摘要及必填校验在各活动间保持一致；限制模式切回“不限”时隐藏选择器，保留或清空草稿应与相近稳定页面保持一致。它属于活动通用配置，不替代活动自身的游戏范围、奖励或参与条件。

## B 端 UI 规则

- 白色科技感、低饱和蓝、圆角通常不超过 8px；高信息密度、紧凑可读。优先筛选区、工具栏、表格、状态、分页和行内操作，配置/报表/管理流程优先弹窗。
- 不要仅为填满父容器或页面而拉伸组件；按字段数量、内容长度和操作需要设置合理宽度，表格等组件优先贴合内容并保持易读。只有确实适合通栏的内容才占满可用宽度；列多导致超宽时再使用横向滚动。
- 避免营销 Hero、过度渐变/动画/插画/留白、霓虹风；无需求不加顶部“保存/操作日志”，行内修改默认弹窗。
- 默认不加统计卡、KPI、数据概览或摘要横条；仅用户/参考明确要求，或看板、分析、经营报表确实需要时使用。列表、配置、审核、操作、普通查询页默认不用，疑问时不加。
- 单选框不得只靠 `accent-color`：在页面或 `cl-` 作用域内用 `appearance:none`，默认 16px 白底浅边框，选中蓝框蓝点，`:focus-visible` 用浅蓝轮廓；不混用原生与自定义外观。
- 弹窗包含标题、关闭、表单、取消/确定；遮罩默认 `hidden`，自定义 CSS 必须有 `[hidden] { display: none !important; }`。
- 金额、余额等数值字段默认不显示“元”等单位；单位通过字段上下文或独立币种字段表达。多币种页面必须单独展示币种。
- 独立配置页面按常驻配置页设计，展示清晰的配置标题、分组和已保存值，不沿用“新增活动”的录入态。配置页及审批中的规则配置默认只读，点击“编辑”后才允许修改，并显示“保存 / 取消”；保存校验通过且持久化成功后返回只读，取消恢复上次保存值，保存失败保留编辑态。开关、金额等字段不得在编辑过程中即时生效，未保存草稿不得影响业务处理；只读态不常驻“保存”按钮。此规则仅适用于配置编辑，不替代申请列表的通过、拒绝等审批操作。
- 独立主配置页的“编辑”放在配置区右上角；进入编辑态后，在视口底部显示悬浮“取消 / 保存”操作栏，滚动时保持可用，并为页面底部预留空间避免遮挡内容；只读态、保存成功或取消后隐藏悬浮栏。局部小型规则配置可在自身区域内完成编辑保存。“规则文本配置”等入口本身即为编辑入口，弹窗打开后直接编辑，底部提供取消与保存，不再增加一层只读态和“编辑”按钮；保存成功关闭，取消或关闭丢弃弹窗草稿。

## 编码与验证

- 中文显示为 `?` 不等于损坏；实际码点为 `0x3f` 才需恢复。写入中文 HTML、`data/document.js`、页面 data 或快照后做码点检查。
- 不用 PowerShell here-string/长 `node -e` 传递中文、正则、`$axure` 或多层引号；优先 `apply_patch` 或固定 `scripts/*.js`，命令行只传 ASCII/码点参数。失败后不要反复调同一条 inline 命令。
- 中文页面静态校验优先用 `node scripts/verify-static-page.js --page-cp <码点> --custom-js --custom-css`；新建 AI 菜单页追加 `--strict-page-data`。
- 默认只做相关静态验证，不启动服务、不截图、不跑 Playwright，除非用户明确要求。按需执行 `node -c data/document.js`、`node -c scripts/restore-ai-menu.js`、`node -c custom/js/页面名.js`，并检查文件、菜单子树、中文码点、首屏数据、关键按钮/弹窗和 ready 初始化。
- 页面靠 JS 显示数据/Tab 时确认 HTML 有兜底内容。若编码、脚本或 sitemap 写坏，先停止写入，从备份/快照/Git 恢复后只重跑必要检查。

## 默认流程与输出

新页面按“相近页面/组件 -> 父级菜单 -> HTML/data/styles/CSS/JS -> sitemap -> id/url/ready/交互 -> 中文码点 -> 必要时保存快照 -> 静态验证”执行。Axure 重导出后先恢复菜单，再检查新页面并做最小验证。

回复只说明实际改动、页面/菜单位置和关键验证结果；默认不输出 git 信息。
