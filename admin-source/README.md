# Redbook GitHub 运营后台

GitHub Pages 静态后台；访客只读取 `yuki52.com/redbook-config.json`，不再直接依赖 GPT 配置和统计接口。保留主站显隐、项目排序、复制/编辑/停用展示方案、独立分享链接、配置备份和托管切换。

## 入口与权限

入口 `https://yuki52.com/admin/`。未连接时是只读模式，不能保存。点击「连接 GitHub」，使用 GitHub 的 fine-grained personal access token：只选 `wuyuqing52-gif/yuki-edition-3` 仓库，Repository permissions 只需 `Contents: Read and write`。不要授权全部仓库，不要把凭据发到聊天或写进源码。

默认管理凭据只存在当前页面的内存中。可选「记住此设备」会在当前浏览器 localStorage 持续保存，不设本地期限，刷新自动连接；未勾选时不保存。凭据只发送到固定的 `https://api.github.com/repos/wuyuqing52-gif/yuki-edition-3/contents/redbook-config.json`，不存 Cookie/sessionStorage；本机记住使用 localStorage，不是加密保险箱，同源脚本、扩展或能访问浏览器的人可能读取。不要在共享电脑使用。可通过「断开并忘记此设备」清除，401 失效也自动清除；网络失败不清除。GitHub Token 原有效期仍生效。可在 GitHub 撤销 token。网页和接口都不能替代 GitHub 权限检查；公开访问后台不意味着有保存权限。GitHub API 在部分网络仍可能受限，访客读取同域配置不受这个管理接口依赖影响。

保存以文件 SHA 做乐观锁，只更新一个配置文件；原 Git 树中的项目内容、媒体和其他版本不修改。GitHub Pages 自动发布通常约 1–3 分钟，排队/缓存/失败时可更久。同步面板只有实际读取主站新版本后才显示完成；新的分享链接等待同步完成后再复制。

## 公开数据与本机备注

`redbook-config.json` 是公开展示配置：包含项目显隐、顺序、方案 ID、分享令牌、启停状态与版本。不包含管理员凭据、方案名称、个人受众名称或统计事件。分享链接可转发，配置可被查看，隐藏不能用于保密，详情页仍可直接访问。

方案名称作为当前浏览器的本机备注，保存在 `redbook-profile-labels`。换设备用「托管与同步」中的导出/导入备份迁移备注。备注不写入公开仓库。第一次迁移的原方案名称单独保存于本地忽略的私有备注文件，不发布。已有分享令牌保持不变。

## 统计与切回

GitHub 模式不提交浏览量/点击统计。原 GPT 后台与历史数据保留，不被删除。配置中的 `provider` 可为 `github` 或 `gpt`，后台托管页面可提交切换；仍需等待 Pages 同步。切回读取原 GPT 后台设置，GitHub 期间修改不会自动写回 GPT，必须先备份并迁移最新配置。原 GPT 网络问题也不会因切回而消失。

## 构建

Node 22+；`npm install`，`npm run check`，`npm run build`。把 `dist/` 发布到根站的 `admin/`，源代码放 `admin-source/`。项目没有额外服务器和数据库。

前台脚本在 `integration/redbook-runtime.js`；仅接入根首页、简历、work 详情。其他版本不改。先读取同域配置，再按明确 provider 选择数据源；分享配置失败/停用/无效不回退到默认项目。主页每 30 秒前台轮询。主站离线缓存和分享 URL 隔离。

后续完整网站发布必须保留线上最新 `redbook-config.json`、`admin/`、`admin-source/`，不能用旧构建覆盖运营修改。源码发布脚本增加对应保护。新增项目时更新后台注册表和配置字段，已有分享方案默认不展示新项目。

## Redbook 首页业务分组
首页按「抖音游戏直播」「抖音世界书」「团队提效与视觉设计」及按需显示的「其他项目」组织。默认归属见 `lib/grouping.ts`。项目标签跟随卡片，不固定左右位置。

`Settings.grouping` 是可选的增量字段：`{order: GroupId[], projects: Record<ProjectId, GroupId>}`。旧配置不需要重写，读取时使用默认归属并在组内保留原 `order`。主站和每个分享方案均可独立保存分组顺序、项目归属与组内顺序；创建/复制方案会复制这些设置。隐藏项目保留排序位置，首页不渲染空组。原项目 ID、详情 URL、分享 token、设备凭据与显隐均不变。

后台可展开/收起分组，拖动分组标题、项目行，也可用上移/下移和归属下拉框；移动到新组不改变显隐。任何排序/分组更改都需点击「保存更改」，旧版客户端未提交 grouping 时保留已有 grouping。备份可导出与恢复分组。只有 GitHub 提供独立分组管理；切回旧 GPT 数据源时使用默认业务归属与旧服务的组内顺序。

世界书板块的「游戏设计」「AI Native」「WEB设计」分别绑定 `ai-game`、`ai-editor`、`worldbook-growth`。标签按当前主站或分享方案的组内项目顺序排列，颜色跟随项目。项目隐藏或移出世界书分组时，对应标签同步隐藏。停用或无效的分享不显示标签。
