# 2026-12-17 旧 Android WebView 多语言阅读修复

用户要求将戒赌论坛已实施的兼容性修复一并应用于 Spine 的开发和生产。开发提交 f3b438976cfd035652c8cf3d032e681d977337e4；本次生产仅移植对应前端、自动化测试和构建门禁，不合并其他开发功能。

- 旧 WebView 缺少 AbortSignal.timeout 时使用 AbortController + 定时器；R2、viewer、翻译缓存请求保留超时。
- 文章列表、详情、评论和贡献者分页不等待翻译缓存请求，失败保留原文；可见区域翻译、缓存检查去重、版本和权限规则不变。
- 新增八语言、两种缓存模式、翻译 CDN 故障及页面不阻塞测试。
- 开发 npm run verify、Wrangler dry-run、版本化前端检查及 Cloudflare Preview 构建已通过。完整工作流与线上页面验收见 [CI](https://github.com/119shenhao/spine-community/actions/runs/49986677056) 和 [Preview health](https://github.com/119shenhao/spine-community/actions/runs/49986677171)；真实旧安卓设备仍需复测。
- 无 SQL 或运行配置变更，不执行生产 D1 迁移或数据写入，不改采集/同步、身份中心、额度或 R2 数据。可通过恢复发布前应用版本回滚，不需要恢复数据库。
- 生产构建与实际部署以对应提交的 Cloudflare 和 GitHub 回执为准。


### 2026-12-17 翻译显示回归修复
- 实际页面绑定误将节点集合选择改为单节点，异常被兜底吞掉，导致原文可读但缓存译文及自动翻译没有正常渲染。恢复 querySelectorAll 并明确转成数组，保留旧 WebView 超时兼容和原文兜底。
- 新增真实 app 绑定函数回归：多条缓存译文与未缓存可见帖子均须完成渲染，缓存命中不重复发起翻译。开发测试已通过，生产部署及真机复测以实际结果为准。
