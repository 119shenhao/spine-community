# 固定任务：同步帖子，从开发环境到生产环境

## 当前执行入口：由 ChatGPT 提交同步请求

- 唯一执行仓库为 `119shenhao/spine-community`。固定任务每轮在 `main` 提交一次 `.github/spine-content-sync-request.json` 更新。该文件变更触发 `.github/workflows/sync-posts.yml` 的新 GitHub Actions 运行；定时频率由原 ChatGPT 任务管理。
- 请求仅包含 `request_id`、`mode`、`source_database_id`、`destination_database_id`、`implementation_sha`、`authorization`。每轮使用唯一请求 ID。工作流比对独立开发与生产 D1、审核锁定 SHA、生产同步授权。常规运行用 `sync`，只读验收用 `inspect`。
- 每次运行使用当前 main 工作流声明的审核版本，执行自动测试、只读预检、生产 Time Travel 恢复点、逐篇核验和回执校验。单帖错误隔离；基础设施或不明写入错误中止。按请求提交 SHA 跟踪实际运行并验收批次及最终 `examined=0`，报告 `held`。
- 保留 GitHub 的手动入口，`sync` 模式要求精确确认 `spine-community-db`。升级同步实现时，先审核新版本并更新工作流锁定 SHA，再由连接器提交该版本的请求。下方旧作业和重跑指引只供历史查阅。

## 历史验收：新版语言校验同步已完成生产验收（2026-11-11，北京时间）

本节覆盖下方旧状态及旧作业入口。**不要重跑旧语言未校验版本的同步作业，也不要把旧 inspect 运行的成功当作新版验收。**

- 现有 `main/.github/workflows/sync-posts.yml` 已通过 [PR #22](https://github.com/119shenhao/spine-community/pull/22) 受控升级，锁定实现 SHA：`f529f3b3ac913a409577de96a68c56f0811b7e8b`；未重写同步脚本或工作流。
- 新版只读验收：[运行 #42913429987](https://github.com/119shenhao/spine-community/actions/runs/42913429987)，**Success**；实际 checkout 为上述锁定 SHA，Node 测试 **124/124** 通过，预检查 examined=82、new=82、existing=0、comments=360、marked=0，无生产写入。
- 用户明确授权并手动派发的新版正式同步：[运行 #42914905237](https://github.com/119shenhao/spine-community/actions/runs/42914905237)，作业 ID **130174740986**，**Success**；北京时间 2026-11-11 06:45 完成。实际 mode=sync，确认字段为精确的生产 D1 名称，124/124 测试、只读预检查、生产 Time Travel 恢复点步骤全部通过。
- 正式日志第一批：`examined=82,new=82,existing=0,comments=360,marked=82`；第二批：`examined=0,new=0,existing=0,comments=0,marked=0`。因此确认本轮新增 **82 篇主帖、360 条回复、82 条源端回执**，本轮结束时符合条件的待同步主帖为 **0**。
- 写入后沿用脚本对正文、作者映射、回复父子关系、原文语言模式和适用的当前版本语言证明进行回读校验，成功后才写回执。已有回执的主帖永久跳过；已有生产指纹不补回复；生产端人工语言修正不覆盖。没有执行历史语言修复、结构迁移或发布新版本。
- **今后 ChatGPT 的默认入口：**先核对本文、工作流和锁定实现是否有变化及本次授权，再用 GitHub 连接器 `rerun_workflow_job` 重跑已验证的新版同步作业 **130174740986**（运行 **42914905237**），无需用户每次点击 Run workflow。重跑使用远程 D1 当前的无回执队列，不会重播旧帖子。触发接受不代表完成，仍需检查实际最新 attempt 的作业及日志，核对每批 `marked=examined` 和最终 `examined=0`。
- 若版本升级、权限变化、GitHub 重跑期限/限制导致该入口不可用，应说明实际阻碍并重新完成受控验收，不能回退重跑旧 SHA。连接器当前没有首次 `workflow_dispatch` 派发工具；本次用户手动启动的是新版首次正式同步，并不表示以后每次都需手动启动。
- 一个失败的 sync [#42914673637](https://github.com/119shenhao/spine-community/actions/runs/42914673637) 因 confirmation 前导空格在第一道检查处退出，所有数据步骤均跳过；不要重跑这个参数错误的记录。后续以成功的 **42914905237** 为准。

## 以下为历史流程与验收演进记录

> **固定名称（2026-11-07 用户确认）：同步帖子，从开发环境到生产环境**
> 与 [发布新版本，从开发环境到生产环境](release-version-workflow.md) **严格区分**：本任务只同步论坛内容，不发布程序代码、数据库结构或系统基础数据。
> 任务实现状态：重复执行工作流已经通过 [PR #4](https://github.com/119shenhao/spine-community/pull/4) 合并到 `main`；Cloudflare 构建排除路径 `.github/workflows/sync-posts.yml` 已由用户配置并提供截图。**在 ChatGPT 中执行本任务不要求用户每次打开 GitHub 点击 Run workflow：优先使用已连接的 GitHub 工具重跑上次成功的同步作业。**

## 2026-11-10 新增：语言校验版待切换，不得误用旧 SHA

- 新开发逻辑已在 `feature/v1-community-build-20261106` 的 `scripts/sync-preview-to-production.mjs` 实现：仅按当前版本人工确认／可靠语言验证决定主帖和回复 `source_lang`，同步 `source_lang_mode` 及相应验证证明，写入后校验证明才写回执；未经证实仍为 `und`。
- **本文件下方的旧自动执行方案、旧成功作业重跑和锁定 SHA `4580263f1ec66feed1d1f2d2722873068455f2bb` 仍描述历史实现，并不包含新版语言校验。** 在新版完成全套验证和受控工作流更新前，任何要求“按新版语言规则同步帖子”的生产写操作**必须停止**；不得悄悄重跑旧 job，更不得把开发分支代码直接当作已验收版本。
- 先读取 [语言入库与同步阶段验收记录](开发需求/原文语言入口校验与历史审计阶段验收-2026-11-10.md)，完成 GitHub Actions 全套测试、只读远程语言审计、预览验收和锁定 SHA 的受控升级评审。之后仍需用户当次明确授权生产数据同步。已同步帖子及生产端手动修订不受新同步任务覆盖，历史数据修复是另一项独立审批任务。

## 从 ChatGPT 发起任务时的含义

用户说“**执行同步帖子，从开发环境到生产环境**”，就表示请求使用本文定义的已有同步流程：

1. 读取 `main` 分支的本文及 [帖子去重与同步规范](topic-dedup-and-sync.md)，核对最新同步历史与预览/生产 D1 配置。
2. 先完成自动测试和**只读预检查**，查看待同步主帖数。如果是零，报告无须同步，不写生产库。
3. 确认本次生产写操作已获明确授权，记录生产 D1 Time Travel 恢复点，然后按批次运行**已验证**的脚本 `scripts/sync-preview-to-production.mjs`。
4. 只同步预览库**尚无同步回执的 published 主帖**，在主帖首次同步时一次性带上当前可公开的回复、楼中楼和楼主进展。原作者不限；写入生产时一律映射至“未知用户”，保留正文原文和合法回复层级。隐藏或待审核内容不进入生产。
5. 生产已有相同主帖指纹时跳过，不为已有主帖增量补回帖；完成的开发主帖有回执后永远不再重复处理。任何批次失败，保留成功记录并核对，不清空生产库。
6. 按 GitHub Actions 实际结果核对：每批的主帖、回复数量及回执均匹配，最后一轮 examined=0，才报告“本次符合条件内容全部同步完成”。

**ChatGPT 无需用户手动点 Run workflow 的固定执行方式：**

- 先确认用户本次明确说了“执行同步帖子，从开发环境到生产环境”，核实生产 D1、脚本和 GitHub 权限；如未授权正式同步，则只做检查。
- 已有成功作业 ID：`128412889102`，运行 [#42375764551](https://github.com/119shenhao/spine-community/actions/runs/42375764551)，使用固定、已验证的版本。GitHub 连接器提供 `rerun_workflow_job`，可以从 ChatGPT 直接重新执行该作业，无需网页手动点击。这个运行会重新从远程预览 D1 查找尚无回执的帖子，而非重播旧内容；前置测试、预检查、恢复点、幂等同步与逐项验收依旧生效。
- 触发成功后要获取**实际执行状态和日志**，按批次统计核对；触发接口接受请求不等于同步完成。不得在无实际运行记录时声称已经执行。
- 如果 GitHub 拒绝重跑已完成的作业、达到重跑限制，或连接器权限发生变化，可以改用之前已验证的开发分支 `.github/workflows/approved-preview-to-production-20261107.yml` 推送触发机制（须单独核对该分支目前代码及权限）；若这些方式都不可用，再解释阻碍，绝不谎称任务已启动。
- 固定任务名称不等于授权任何未来的生产写入；每次正式同步仍以用户当前明确指令为准。

## 成功执行过的历史任务

- [第一次任务 #42372655830](https://github.com/119shenhao/spine-community/actions/runs/42372655830)：第一批成功 100 篇主帖、657 条评论；后续遇到非“未知用户”评论而停止。
- [修复后的成功任务 #42375764551](https://github.com/119shenhao/spine-community/actions/runs/42375764551)：新增 31 篇主帖、153 条回复（含楼中楼），记录 31 条回执，最后一批 examined=0，工作流结论为 Success。
- 两批累计确认 **131 篇主帖、810 条回复**；这是当时的已确认完成量，不代表今后开发环境不会继续产生新内容。

## 已安装的 GitHub Actions（网页上的备用入口）

工作流文件：`.github/workflows/sync-posts.yml`（[PR #4 已合并](https://github.com/119shenhao/spine-community/pull/4)）。它同时提供网页手动触发入口，但用户从 ChatGPT 发指令时**不必使用此网页按钮**；上面的重跑方式基于已成功验证的现有作业。

- 固定名称：**同步帖子，从开发环境到生产环境**。
- 仅允许 **手动触发**（`workflow_dispatch`），没有定时或推送自动写生产；只允许从 `main` 派发。
- `mode=inspect` 为默认选项：运行测试和只读 D1 预检查，不写生产库。
- `mode=sync`：需要填写确认 `spine-community-db`；运行前测试、只读检查、记录 Time Travel 恢复点，然后批量应用。
- 使用 SHA `4580263f1ec66feed1d1f2d2722873068455f2bb` 锁定 [成功运行 #42375764551](https://github.com/119shenhao/spine-community/actions/runs/42375764551) 中已验证的同步脚本，不会盲目执行后来开发分支新提交。未来若要升级同步代码，需先测试新候选再修改锁定 SHA。
- 保留旧的一次性工作流运行历史，不重新运行历史脚本，也不改变去重规则。

**安装状态：** 用户已在 Cloudflare 生产 Worker 的构建排除路径添加 `.github/workflows/sync-posts.yml`，并通过截图确认；PR #4 已合并到 `main`。这个工作流没有自动定时同步，也不会因为普通代码推送而同步。

**验证状态：** 上次正式同步作业 [#42375764551](https://github.com/119shenhao/spine-community/actions/runs/42375764551) 已成功。新增的 `sync-posts.yml` 还没有单独运行过一次 `inspect`；不要把“旧任务运行成功”和“新工作流已单独验收”混为一谈。网页可手动运行 `inspect` 或 `sync` 作为备用渠道，但语音/ChatGPT 触发的默认方式为重跑已经验证过的同步作业；它与“发布新版本”任务完全独立。
