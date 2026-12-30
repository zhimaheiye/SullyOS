# 特别时光 · 来我家过年

在「特别时光」选择一位来宾。从写春联、包饺子、吃年夜饭、看春晚、画烟花到跨年倒数和回顾共七段。公开版使用随组件提供的 SVG 和 CSS 场景，暂不包含配乐。

[`EveSessionApp`](../../components/events/newYear/EveSessionApp.tsx) 在玩家操作时分四批请求文字。[`newYearEveStory`](../../utils/newYearEveStory.ts) 按角色可读范围取用聊天和记忆，使用正式角色卡、世界书与当前用户身份，检查用于节目等情节的历史引用。没有合适的历史素材时可用当晚发生的事。剧情保存在活动中，不向聊天或长期记忆追加内容。

[`newYearCourtyard`](../../utils/newYearCourtyard.ts) 继续使用当前用户的 `new_year_courtyard` 表，经 `newYearCourtyardSessions` 随整合包和文字包迁移。新记录使用 `eve.version = 1`，保存进度、选择、剧情和待生成阶段。写入时核对版本、写入标识和来宾。旧版小院记录走 `EveLegacyReplay` 重温，来宾失效的场次也可回看。
