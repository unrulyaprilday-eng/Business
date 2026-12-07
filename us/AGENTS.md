# AGENTS.md

本目录是 B 端美国版 Axure11 静态原型，与自研版同属 `Business` 仓库。入口为本目录的 `index.html`，发布后从 B 端站点的 `us/` 路径访问。

## 规则继承与改动范围

- 继承 [B 端通用规则](../AGENTS.md)中的子代理协作、Axure 页面、菜单、组件库、UI、编码和验证要求。上级文件的自研版操作手册规则不适用于本版。
- 美国版任务以本目录为项目根目录。页面、`data/document.js`、`files/`、`custom/`、运行资源和菜单快照都在本目录维护；只使用本版的相对路径，不引用上级自研版文件。
- 美国版的菜单、字段、语言、币种和流程按本版需求与参考页面确认。用户要求两版同步时，分别在两版目录实施和验证。

## 导出与验证

- Axure 重新导出只更新本版。菜单快照使用本版的 `scripts/ai-menu-snapshot.json`；在本目录运行 `restore-ai-menu.cmd` 恢复，运行 `restore-ai-menu.cmd save` 保存。
- 默认做静态检查。在本目录运行 `node --check data/document.js` 和相关页面脚本检查；修改菜单时确认页面 ID、文件路径和页面资源均归属本版。
