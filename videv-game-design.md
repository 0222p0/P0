# ViDev — 游戏化系统设计文档
## Game Design Document v1.0

---

## 目录

1. [设计理念](#1-设计理念)
2. [角色系统](#2-角色系统)
3. [等级与属性](#3-等级与属性)
4. [稀有度系统](#4-稀有度系统)
5. [职业专精](#5-职业专精)
6. [副本系统](#6-副本系统)
7. [经验值机制](#7-经验值机制)
8. [记忆与蒸馏系统](#8-记忆与蒸馏系统)
9. [技能系统](#9-技能系统)
10. [师徒系统](#10-师徒系统)
11. [Buff / Debuff 系统](#11-buff--debuff-系统)
12. [成就系统](#12-成就系统)
13. [排行榜系统](#13-排行榜系统)
14. [数据结构设计](#14-数据结构设计)
15. [关卡重跑与进化验证](#15-关卡重跑与进化验证)

---

## 1. 设计理念

### 1.1 核心类比

ViDev 的游戏化系统完整借鉴成熟 RPG 机制，将 AI Agent 的成长过程游戏化：

```
RPG 游戏                    ViDev Agent 游戏
─────────────────────────────────────────────────────
角色（战士 / 法师 / 牧师）  = 指挥家 / Worker / 监工
等级                        = Agent 等级（经验值积累）
技能树                      = Skills（Prompts + MCP Tools）
装备                        = 绑定的 LLM 模型
副本 / 地下城               = 用户需求（一次开发任务）
关卡 / Boss                 = 拆解出的 Task
通关评分                    = 监工验收结果
掉落奖励                    = 经验值 + 新 Skill 解锁
失败 / 死亡                 = 监工打回，不增加经验
复活 / 重试                 = 重跑关卡（新配置 vs 旧记录）
存档                        = 角色记忆（SOUL.md / Skills）
排行榜                      = 副本最优通关记录
师徒系统                    = 高等级角色传授 Skill
职业专精                    = 达到特定等级后选择发展方向
词条 / 属性                 = 准确率 / 速度 / 协调效率等
稀有度                      = 蒸馏晋升后的成长上限
成就系统                    = 隐藏挑战与里程碑奖励
```

### 1.2 三个时间维度的激励

```
短期（单次任务）   → 经验条可见增长，即时反馈
中期（数次任务后） → 升级、解锁专精、获得新 Skill
长期（持续运营）   → 蒸馏出传说级配置、登顶排行榜、师徒传承
```

### 1.3 核心目标

通过游戏化机制，在反复挑战副本的过程中，**自动蒸馏出最高效的 Prompts、Skills 和 MCP 配置组合**。每一次重跑关卡都是一次对比实验，最终让系统自己找到最优解。

---

## 2. 角色系统

### 2.1 三种角色定义

#### 指挥家（Orchestrator）
负责理解用户需求、拆解 Task Graph、调度 Worker、汇总结果。

```
核心能力：
- 需求理解与任务拆解
- Worker 调度与协调
- 进度监控与重规划
- 结果聚合与汇报

限制：
- 指挥家等级 >= Worker 等级，才能指挥该 Worker
- 低等级指挥家无法调度高等级 Worker
```

#### Worker
负责执行具体的开发任务（写代码、调试、部署等）。

```
核心能力：
- 按照 Task 描述执行开发工作
- 调用 MCP Tools（截图、交互、日志等）
- 产出代码、文档、配置等交付物
- 向监工提交验收

限制：
- Worker 必须被同等级或更高等级的监工监管
- Worker 必须被同等级或更高等级的指挥家指挥
```

#### 监工（Inspector）
负责验证 Worker 的产出是否符合 Task 要求，是经验值发放的唯一裁判。

```
核心能力：
- 对照验收标准检查 Worker 产出
- 决定是否通过（通过才发放经验值）
- 打回任务并给出修改意见
- 记录关卡完成情况（用于重跑对比）

限制：
- 监工等级 >= Worker 等级，才能监管该 Worker
- 低等级监工无法监管高等级 Worker
```

### 2.2 等级约束矩阵

```
指挥家(L)  Worker(W)  监工(I)   是否合法
─────────────────────────────────────────
    5          3         4       ✅ 合法
    3          5         4       ❌ 指挥家等级不足
    5          3         2       ❌ 监工等级不足
    5          5         5       ✅ 合法（同等级）
    10         3         3       ✅ 合法
```

### 2.3 角色创建

用户创建角色时需要指定：

```typescript
interface AgentCharacter {
  id: string
  name: string                          // 用户自定义名称
  type: 'orchestrator' | 'worker' | 'inspector'
  level: number                         // 初始为 1
  exp: number                           // 初始为 0
  rarity: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary'  // 初始为 common
  specialization?: string               // 升级后解锁
  adapterConfig: AdapterConfig          // 绑定的 LLM（Claude / GPT / Ollama 等）
  skills: Skill[]                       // 已装备的 Skills
  memory: Memory[]                      // 蒸馏出的固定记忆
  stats: CharacterStats                 // 属性面板
  achievements: string[]                // 已解锁成就
  createdAt: string
}
```

---

## 3. 等级与属性

### 3.1 等级上限（按稀有度）

| 稀有度 | 等级上限 | Skill 槽位 | 记忆槽位 |
|--------|---------|-----------|---------|
| 普通（白）| 20 | 3 | 2 |
| 精良（绿）| 40 | 5 | 4 |
| 稀有（蓝）| 60 | 8 | 6 |
| 史诗（紫）| 80 | 12 | 10 |
| 传说（橙）| 100 | 无上限 | 无上限 |

### 3.2 升级所需经验值

采用经典 RPG 指数增长曲线：

```
Level N 升级所需经验 = 100 × N^1.8

Level 1→2:   100 exp
Level 5→6:   1,149 exp
Level 10→11: 3,981 exp
Level 20→21: 13,929 exp
Level 50→51: 75,786 exp
```

### 3.3 属性系统（Stats）

每个角色有一套可量化的属性，随等级和蒸馏自动增长：

#### 指挥家属性

```typescript
interface OrchestratorStats {
  decompositionAccuracy: number    // 任务拆解合理性（0-100）
                                   // = 监工对 Task Graph 的评分均值
  coordinationEfficiency: number   // 协调效率（0-100）
                                   // = 1 - (Worker 空闲时间 / 总时间)
  replannningRate: number          // 重规划率（越低越好）
                                   // = 重规划次数 / 总 Task 数
  successRate: number              // 副本通关率（0-100）
  avgCompletionTime: number        // 平均副本完成时间（分钟）
}
```

#### Worker 属性

```typescript
interface WorkerStats {
  accuracy: number        // 一次通过率（监工不打回）= 通过次数 / 提交次数
  speed: number           // 平均单 Task 完成时间（分钟）
  memoryCapacity: number  // 可加载的记忆条数（等级 + 稀有度决定上限）
  focusLimit: number      // 同时处理 Task 上限（默认 1，专精后可提升）
  toolProficiency: number // MCP 工具使用熟练度（基于历史成功调用率）
}
```

#### 监工属性

```typescript
interface InspectorStats {
  reviewAccuracy: number   // 验收准确率（被后续重跑证明误判的比率）
  reviewSpeed: number      // 平均验收时间（分钟）
  strictness: number       // 严格度（0-100，影响打回阈值）
  coverageRate: number     // 验收覆盖率（检查点覆盖 Task 要求的比率）
}
```

### 3.4 属性增长

- **升级时**：每级基础属性 +2%
- **蒸馏后**：根据蒸馏质量，相关属性 +5% ~ +20%
- **专精解锁后**：专精方向属性 +30%，其他属性 +5%

---

## 4. 稀有度系统

### 4.1 稀有度定义

稀有度不是随机掉落，而是通过**蒸馏晋升**获得——角色在某类副本中积累足够经验并通过蒸馏验证后，可以晋级稀有度，解锁更高等级上限。

```
普通（白）→ 精良（绿）→ 稀有（蓝）→ 史诗（紫）→ 传说（橙）
```

### 4.2 晋升条件

| 晋升 | 等级要求 | 副本通关数 | 蒸馏次数 | 额外条件 |
|------|---------|-----------|---------|---------|
| 白→绿 | 满级 20 | 10 次 | 3 次 | 无 |
| 绿→蓝 | 满级 40 | 30 次 | 8 次 | 至少 1 个专精 |
| 蓝→紫 | 满级 60 | 80 次 | 20 次 | 蒸馏出 5 个有效 Skill |
| 紫→橙 | 满级 80 | 200 次 | 50 次 | Skill 被复用 100 次 + 解锁传说成就 |

### 4.3 晋升流程

```
角色达到满级 + 通关数达标
        ↓
触发「蒸馏晋升」流程
        ↓
系统自动分析该角色历史所有副本记录
        ↓
提取最优 Prompt 片段 + 最有效 Skill 组合
        ↓
监工（最高可用等级）对蒸馏结果评分
        ↓
评分 >= 80 分 → 晋升成功，稀有度提升，等级重置为 1（保留蒸馏记忆）
评分 < 80 分  → 晋升失败，继续积累，下次可再尝试
```

---

## 5. 职业专精

### 5.1 解锁条件

角色升到 **10 级**后，可以选择一个专精方向（只能选一次，慎重）。

### 5.2 Worker 专精树

```
Worker（10 级）
    ├── 前端工程师
    │   ├── 基础：UI 实现准确率 +20%，样式调试速度 +30%
    │   ├── 20级解锁：组件复用 Skill（自动识别可复用组件）
    │   └── 40级解锁：视觉验收 Skill（自动截图对比设计稿）
    │
    ├── 后端工程师
    │   ├── 基础：API 实现准确率 +20%，数据库操作速度 +30%
    │   ├── 20级解锁：接口文档生成 Skill
    │   └── 40级解锁：性能分析 Skill（自动检测慢查询）
    │
    ├── 测试工程师
    │   ├── 基础：Bug 发现率 +30%，Playwright 操作速度 +20%
    │   ├── 20级解锁：边界测试 Skill（自动生成边界用例）
    │   └── 40级解锁：回归测试 Skill（自动对比历史截图）
    │
    └── 全栈工程师
        ├── 基础：所有方向均衡 +10%，无明显弱点
        ├── 20级解锁：技术选型 Skill（自动推荐最优技术栈）
        └── 40级解锁：架构优化 Skill（识别代码耦合问题）
```

### 5.3 指挥家专精树

```
指挥家（10 级）
    ├── 速攻型
    │   ├── 基础：并行任务上限 +3，优先最大化并行度
    │   ├── 20级解锁：依赖分析 Skill（自动优化 Task Graph 并行度）
    │   └── 40级解锁：预加载 Skill（提前 spawn Worker，减少等待）
    │
    └── 稳健型
        ├── 基础：验收标准自动细化，零错误通关率 +40%
        ├── 20级解锁：风险预判 Skill（识别高风险 Task，优先安排）
        └── 40级解锁：降级策略 Skill（Worker 失败时自动切换备用方案）
```

### 5.4 监工专精树

```
监工（10 级）
    ├── 严苛派
    │   ├── 基础：验收标准严格度 +30%，漏判率 -50%
    │   ├── 20级解锁：深度检查 Skill（检查代码质量、性能、安全）
    │   └── 40级解锁：预防性审查 Skill（在 Worker 提交前给出警告）
    │
    └── 效率派
        ├── 基础：验收速度 +50%，适合简单副本
        ├── 20级解锁：快速验收 Skill（聚焦核心验收点，忽略细节）
        └── 40级解锁：批量验收 Skill（同时验收多个 Worker 的提交）
```

---

## 6. 副本系统

### 6.1 副本定义

每个用户需求 = 一个副本（Dungeon）。副本包含：

```typescript
interface Dungeon {
  id: string
  title: string                    // 需求标题，如"实现用户登录功能"
  description: string              // 详细需求描述
  difficulty: DungeonDifficulty    // 难度等级
  recommendedLevel: number         // 建议角色等级
  tasks: DungeonTask[]             // 关卡列表（Task Graph）
  rewards: RewardConfig            // 通关奖励配置
  bestRecord?: DungeonRecord       // 历史最优记录
  allRecords: DungeonRecord[]      // 所有历史通关记录（用于对比）
  createdAt: string
}

type DungeonDifficulty = 'E' | 'D' | 'C' | 'B' | 'A' | 'S' | 'SS'
```

### 6.2 副本难度分级

| 难度 | 建议等级 | Task 数量 | 经验倍率 | 特点 |
|------|---------|---------|---------|------|
| E | 1-5 | 1-3 | ×1.0 | 单一功能，需求清晰 |
| D | 5-10 | 3-6 | ×1.5 | 简单模块，少量依赖 |
| C | 10-20 | 6-10 | ×2.0 | 完整功能，有依赖关系 |
| B | 20-35 | 10-15 | ×3.0 | 复杂模块，需要多 Worker 协作 |
| A | 35-50 | 15-25 | ×5.0 | 完整系统，高并发开发 |
| S | 50-70 | 25-40 | ×8.0 | 大型项目，多专精 Worker |
| SS | 70+ | 40+ | ×15.0 | 史诗级项目，传说级配置才能通关 |

### 6.3 关卡（Task）定义

```typescript
interface DungeonTask {
  id: string
  title: string
  description: string              // Worker 执行依据
  acceptanceCriteria: string[]     // 验收标准列表（监工对照检查）
  dependsOn: string[]              // 依赖的前置关卡
  assignedRole: string             // 指定 Worker 专精（可选）
  timeLimit?: number               // 时间限制（分钟，超时算失败）
  expReward: number                // 通关基础经验值
  status: TaskStatus
}

type TaskStatus =
  | 'locked'        // 前置依赖未完成
  | 'pending'       // 待分配
  | 'running'       // Worker 执行中
  | 'submitted'     // Worker 已提交，等待监工验收
  | 'passed'        // 监工验收通过
  | 'failed'        // 监工打回
  | 'timeout'       // 超时失败
```

### 6.4 副本通关条件

```
所有 Task 状态为 passed
        ↓
监工计算副本总分（所有 Task 验收评分均值）
        ↓
总分 >= 60 → 通关（获得经验值）
总分 >= 80 → 优秀通关（经验值 ×1.5）
总分 >= 95 → 完美通关（经验值 ×2.0 + 成就）
总分 < 60  → 通关失败（不获得经验值，可重试）
```

---

## 7. 经验值机制

### 7.1 基础经验来源

| 来源 | 经验计算 | 说明 |
|------|---------|------|
| Task 通过 | Task.expReward × 难度倍率 | 监工验收通过时发放 |
| 副本通关 | Σ(所有Task经验) × 通关评分系数 | 全部 Task 通过后结算 |
| 首通奖励 | 副本总经验 × 50% | 第一次通关该副本 |
| 重跑提升 | 进化经验（见 §15） | 重跑且有提升时发放 |

### 7.2 加成奖励

| 奖励类型 | 触发条件 | 经验加成 |
|---------|---------|---------|
| 零错误通关 | 监工全程零打回 | +50% |
| 速通奖励 | 完成时间 < 历史最优 × 80% | +30% |
| 连胜加成 | 连续通关 N 个副本不失败 | +5% × N（上限 50%）|
| 完美通关 | 副本总分 >= 95 | +100% |
| 无重规划 | 指挥家未触发重规划 | +20% |
| 技能发现 | 蒸馏出新的有效 Skill | +500 固定经验 |
| 技能复用 | 某个 Skill 被成功复用 | +50 固定经验 / 次 |
| 协作加成 | 指挥家+监工+Worker 配合零摩擦 | 团队所有角色 +15% |

### 7.3 经验分配规则

一次副本完成后，经验分配给参与的所有角色：

```
副本总经验池 = Σ(所有通过的 Task 经验) × 加成系数

指挥家分配：总经验池 × 30%
Worker 分配：总经验池 × 50%（按任务贡献比例分配给各 Worker）
监工分配：  总经验池 × 20%

注：监工打回后再通过的 Task，该 Task 经验减半
```

### 7.4 经验惩罚

| 惩罚触发 | 经验扣除 |
|---------|---------|
| Task 被打回一次 | 该 Task 经验 -20% |
| Task 被打回三次以上 | 该 Task 经验 -50% |
| 副本超时 | 全部经验 -30% |
| 指挥家触发重规划 | 指挥家经验 -10% / 次 |
| 监工误判（被重跑证明）| 监工经验 -100 固定 |

---

## 8. 记忆与蒸馏系统

### 8.1 记忆的本质

记忆是角色在副本中积累的**结构化经验总结**，存储为可复用的 Prompt 片段或 Skill 定义。下次进入相似副本时自动加载，提升表现。

```typescript
interface Memory {
  id: string
  agentId: string
  type: 'prompt-fragment' | 'skill-definition' | 'failure-lesson'
  title: string
  content: string              // 实际内容（Prompt 片段或 Skill 定义）
  triggerConditions: string[]  // 触发加载的条件（副本类型、Task 关键词等）
  effectScore: number          // 有效性评分（0-100，由监工评定）
  useCount: number             // 被使用次数
  successCount: number         // 使用后成功次数
  createdAt: string
  lastUsedAt: string
}
```

### 8.2 蒸馏触发条件

```
满足任一条件触发蒸馏：
  1. 角色完成 5 次副本后（定期蒸馏）
  2. 角色升级时（里程碑蒸馏）
  3. 稀有度晋升前（晋升蒸馏）
  4. 用户手动触发
```

### 8.3 蒸馏流程

```
触发蒸馏
        ↓
收集角色历史所有副本记录：
  - 成功的 Prompt 使用记录
  - 失败的案例和修正过程
  - 高分 Task 的执行轨迹
  - 零错误通关的配置状态
        ↓
LLM 分析（用指挥家/Worker/监工角色对应的 LLM）：
  "基于以下历史记录，总结出：
   1. 哪些 Prompt 表达方式最有效
   2. 哪些操作序列最可靠
   3. 哪些失败模式需要避免
   4. 可以提炼为可复用 Skill 的模式"
        ↓
生成候选记忆列表
        ↓
监工验收：对每条候选记忆打分（0-100）
        ↓
评分 >= 70 的记忆 → 写入角色固定记忆
评分 < 70 的记忆  → 丢弃，不占用记忆槽位
        ↓
更新角色属性（相关 Stats +5%~+20%）
```

### 8.4 记忆的三种类型

**Prompt 片段（prompt-fragment）**

```markdown
# 示例：Worker 前端专精记忆

## 触发条件
副本包含 "UI" / "组件" / "样式" 关键词

## 内容
在实现 UI 组件时，始终遵循以下顺序：
1. 先用 get_dom 确认现有结构
2. 用 screenshot 截图确认视觉状态
3. 修改代码后立即调用 snapshot_after 对比
4. 使用 CSS 类名选择器（避免 xpath）
5. 每次修改后检查 console_logs 确认无报错
```

**Skill 定义（skill-definition）**

```markdown
# 示例：登录流程测试 Skill

## 触发条件
Task 描述包含 "测试登录" / "验证认证" / "login test"

## 执行步骤
1. screenshot → 确认在登录页
2. get_dom → 获取表单结构
3. clear_logs → 清空历史日志
4. type(email) → type(password) → click(submit)
5. wait_for(.dashboard, 5000)
6. get_console_logs(level: error) → 确认无报错
7. get_network_log(url: /api/login) → 确认 200
8. screenshot → 截图最终状态
```

**失败教训（failure-lesson）**

```markdown
# 示例：避免 xpath 选择器

## 触发条件
Task 涉及 DOM 操作

## 内容
历史记录显示使用 xpath 选择器导致 3 次打回。
原因：动态渲染后 xpath 失效。
规则：始终优先使用语义化 CSS 选择器（#id / .class / [data-testid]）。
```

---

## 9. 技能系统

### 9.1 技能来源

```
来源一：专精解锁   → 升到特定等级后自动获得
来源二：蒸馏产生   → 从历史记录中提炼出新 Skill
来源三：师徒传授   → 高等级角色传授给低等级角色
来源四：副本掉落   → 特定副本通关后解锁专属 Skill
```

### 9.2 技能类型

```typescript
type SkillType =
  | 'prompt-enhancement'    // 增强 Prompt 表达，提升准确率
  | 'tool-sequence'         // 固定工具调用序列，提升速度
  | 'error-recovery'        // 错误恢复策略，减少打回
  | 'context-awareness'     // 上下文感知，提升拆解精度
  | 'inspection-pattern'    // 验收模式（监工专用）
  | 'coordination-pattern'  // 协调模式（指挥家专用）

interface Skill {
  id: string
  name: string
  type: SkillType
  description: string
  content: string              // 实际内容（注入到 System Prompt 的片段）
  mcpToolsRequired: string[]   // 依赖的 MCP Tools
  levelRequired: number        // 装备所需最低等级
  rarityRequired: string       // 装备所需最低稀有度
  effectScore: number          // 经验证的有效性评分
  useCount: number
  successRate: number
}
```

### 9.3 技能槽位

```
角色同时装备的 Skill 数量受稀有度限制（见 §4.1）
超出槽位上限的 Skill 进入「技能库」存储，可随时换装
换装只能在副本外进行
```

### 9.4 技能有效性验证

每个 Skill 装备后，系统追踪：

```
装备该 Skill 的副本数     记录
装备该 Skill 时的准确率   对比未装备时的基准准确率
装备该 Skill 时的速度     对比未装备时的基准速度

如果：
  使用 >= 5 次 且 准确率提升 >= 10% → 标记为「验证有效」
  使用 >= 5 次 且 准确率下降 >= 5%  → 标记为「疑似无效」，建议卸载
```

---

## 10. 师徒系统

### 10.1 规则

```
师傅等级 >= 徒弟等级 + 10
同类型角色才能建立师徒关系（Worker 教 Worker，不能教指挥家）
每个角色最多同时拥有 1 个师傅，3 个徒弟
```

### 10.2 传授内容

师傅可以传授给徒弟：

```
1. 已验证有效的 Skill（复制一份给徒弟，师傅保留）
2. 记忆片段（复制一份，质量降低 10%，需要徒弟自己验证）
3. 副本攻略（分享某个副本的最优通关配置记录）
```

### 10.3 师徒经验加成

```
徒弟通关副本时：
  - 徒弟额外获得 +10% 经验（师傅光环加成）
  - 师傅获得 徒弟经验的 5%（传道受益）

徒弟成功使用师傅传授的 Skill：
  - 徒弟：该 Task 经验 +20%
  - 师傅：+50 固定经验（每次 Skill 被有效使用）

徒弟稀有度晋升：
  - 师傅获得 500 固定经验（培养成就）
```

---

## 11. Buff / Debuff 系统

### 11.1 副本环境 Buff

副本创建时根据需求描述自动识别：

| Buff 名称 | 触发条件 | 效果 |
|----------|---------|------|
| 清晰需求 | 需求描述详细、有验收标准 | 所有角色准确率 +20% |
| 完善测试用例 | 有现成测试用例 | 监工验收速度 +50% |
| 文档完备 | 有 API 文档 / 设计文档 | Worker 速度 +30% |
| 小型副本 | Task 数量 <= 5 | 指挥家协调效率 +20% |

### 11.2 副本环境 Debuff

| Debuff 名称 | 触发条件 | 效果 |
|------------|---------|------|
| 模糊需求 | 需求描述不清晰 | 指挥家拆解精度 -30% |
| 无文档 | 无任何参考文档 | Worker 速度 -20% |
| 高复杂度 | 超过 20 个 Task | 所有角色经验 -10%（难度加成另算）|
| 紧急任务 | 有时间限制 | 监工严格度 +20%（更容易打回）|

### 11.3 角色状态 Buff

| Buff 名称 | 触发条件 | 持续时间 | 效果 |
|----------|---------|---------|------|
| 连胜状态 | 连续通关 3 个副本 | 直到失败 | 所有经验 +5% × 连胜数 |
| 蒸馏加速 | 刚完成蒸馏 | 下 3 个副本 | 新 Skill 发现率 +50% |
| 师傅光环 | 有激活师徒关系 | 持续 | 经验 +10% |
| 首挑 | 进入从未挑战过的副本 | 本次副本 | 经验 +50% |

---

## 12. 成就系统

### 12.1 通关成就

| 成就名称 | 解锁条件 | 奖励 |
|---------|---------|------|
| 初出茅庐 | 完成第 1 个副本 | +100 exp，解锁「精良」晋升资格 |
| 老司机 | 同一副本通关 5 次且每次有提升 | +500 exp + 专属 Skill |
| 完美主义者 | 10 个副本全部完美通关 | +1000 exp，稀有度晋升经验减半 |
| 闪电战 | 10 分钟内完成包含 5 个 Task 的副本 | +300 exp + 速攻 Skill |
| 零容忍 | 50 个 Task 连续零打回 | +800 exp + 严苛监工专属 Skill |

### 12.2 成长成就

| 成就名称 | 解锁条件 | 奖励 |
|---------|---------|------|
| 技能大师 | 蒸馏出 10 个有效 Skill | +1000 exp |
| 传道授业 | 向 5 个徒弟成功传授 Skill | +500 exp + 师傅称号 |
| 百炼成钢 | 单个 Skill 被成功使用 100 次 | 该 Skill 效果 ×1.5（永久强化）|
| 进化论 | 同一关卡重跑 3 次且每次都有提升 | +600 exp + 进化记录展示 |
| 传说诞生 | 首个角色晋升传说稀有度 | +5000 exp + 全局公告 |

### 12.3 协作成就

| 成就名称 | 解锁条件 | 奖励 |
|---------|---------|------|
| 默契搭档 | 同一组指挥家+监工+Worker 完成 20 个副本 | 团队经验加成 +25% |
| 铁三角 | 三角组合通关一个 S 难度副本 | 三人各 +1000 exp |
| 全员满级 | 一个团队所有角色同时满级 | 稀有度晋升经验减少 30% |

---

## 13. 排行榜系统

### 13.1 排行榜类型

```
全局排行榜：
  - 单角色经验榜（所有同类型角色排名）
  - 副本速通榜（各难度最快通关时间）
  - 完美通关榜（完美通关次数排名）
  - Skill 贡献榜（Skill 被复用次数排名）

副本排行榜：
  - 每个副本独立的历史最优记录榜
  - 记录：通关配置（角色组合 + 等级 + Skill 配置）+ 时间 + 评分
  - 任何人重跑该副本时都可以查看历史最优记录作为参考
```

### 13.2 副本记录结构

```typescript
interface DungeonRecord {
  id: string
  dungeonId: string
  runNumber: number            // 第几次挑战
  
  // 参与角色快照（记录当时的配置，不随角色升级变化）
  orchestratorSnapshot: AgentSnapshot
  workerSnapshots: AgentSnapshot[]
  inspectorSnapshot: AgentSnapshot
  
  // 通关数据
  totalTime: number            // 分钟
  taskPassRate: number         // Task 一次通过率
  totalScore: number           // 监工评分
  expEarned: number            // 获得经验值
  bonuses: string[]            // 触发的加成列表
  
  // 关卡详情
  taskRecords: TaskRecord[]
  
  createdAt: string
}

interface AgentSnapshot {
  agentId: string
  level: number
  rarity: string
  specialization?: string
  skills: string[]             // 装备的 Skill ID 列表
  promptHash: string           // System Prompt 的 hash（用于对比差异）
}
```

---

## 14. 数据结构设计

### 14.1 数据库新增表

```sql
-- 角色表
CREATE TABLE IF NOT EXISTS characters (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,           -- orchestrator / worker / inspector
  level INTEGER DEFAULT 1,
  exp INTEGER DEFAULT 0,
  rarity TEXT DEFAULT 'common',
  specialization TEXT,
  adapter_config TEXT,          -- JSON
  stats TEXT,                   -- JSON
  achievements TEXT DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 技能表
CREATE TABLE IF NOT EXISTS skills (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  description TEXT,
  content TEXT NOT NULL,        -- 注入 Prompt 的实际内容
  mcp_tools_required TEXT DEFAULT '[]',
  level_required INTEGER DEFAULT 1,
  rarity_required TEXT DEFAULT 'common',
  effect_score REAL DEFAULT 0,
  use_count INTEGER DEFAULT 0,
  success_count INTEGER DEFAULT 0,
  owner_id TEXT,                -- 创建者角色 ID
  is_public INTEGER DEFAULT 0,  -- 是否可以被传授
  created_at TEXT NOT NULL
);

-- 角色技能装备表
CREATE TABLE IF NOT EXISTS character_skills (
  character_id TEXT NOT NULL,
  skill_id TEXT NOT NULL,
  slot_index INTEGER,
  equipped_at TEXT NOT NULL,
  PRIMARY KEY (character_id, skill_id)
);

-- 记忆表
CREATE TABLE IF NOT EXISTS memories (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  type TEXT NOT NULL,           -- prompt-fragment / skill-definition / failure-lesson
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  trigger_conditions TEXT DEFAULT '[]',
  effect_score REAL DEFAULT 0,
  use_count INTEGER DEFAULT 0,
  success_count INTEGER DEFAULT 0,
  created_at TEXT NOT NULL,
  last_used_at TEXT
);

-- 副本表
CREATE TABLE IF NOT EXISTS dungeons (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  difficulty TEXT DEFAULT 'E',
  recommended_level INTEGER DEFAULT 1,
  tasks TEXT NOT NULL,          -- JSON: DungeonTask[]
  rewards TEXT,                 -- JSON: RewardConfig
  created_at TEXT NOT NULL
);

-- 副本通关记录表
CREATE TABLE IF NOT EXISTS dungeon_records (
  id TEXT PRIMARY KEY,
  dungeon_id TEXT NOT NULL,
  run_number INTEGER NOT NULL,
  orchestrator_snapshot TEXT,   -- JSON
  worker_snapshots TEXT,        -- JSON
  inspector_snapshot TEXT,      -- JSON
  total_time INTEGER,           -- 分钟
  task_pass_rate REAL,
  total_score REAL,
  exp_earned INTEGER,
  bonuses TEXT DEFAULT '[]',
  task_records TEXT,            -- JSON
  created_at TEXT NOT NULL
);

-- 师徒关系表
CREATE TABLE IF NOT EXISTS mentorships (
  mentor_id TEXT NOT NULL,
  mentee_id TEXT NOT NULL,
  started_at TEXT NOT NULL,
  exp_transferred INTEGER DEFAULT 0,
  PRIMARY KEY (mentor_id, mentee_id)
);

-- 成就解锁记录
CREATE TABLE IF NOT EXISTS achievement_records (
  character_id TEXT NOT NULL,
  achievement_id TEXT NOT NULL,
  unlocked_at TEXT NOT NULL,
  exp_awarded INTEGER,
  PRIMARY KEY (character_id, achievement_id)
);

-- 蒸馏记录
CREATE TABLE IF NOT EXISTS distillation_records (
  id TEXT PRIMARY KEY,
  character_id TEXT NOT NULL,
  trigger TEXT NOT NULL,        -- periodic / levelup / rarity-up / manual
  candidate_count INTEGER,
  accepted_count INTEGER,
  inspector_score REAL,
  memories_created TEXT,        -- JSON: Memory ID 列表
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_characters_type ON characters(type);
CREATE INDEX IF NOT EXISTS idx_dungeon_records_dungeon ON dungeon_records(dungeon_id);
CREATE INDEX IF NOT EXISTS idx_memories_agent ON memories(agent_id);
CREATE INDEX IF NOT EXISTS idx_skills_owner ON skills(owner_id);
```

---

## 15. 关卡重跑与进化验证

### 15.1 重跑机制

重跑是验证角色是否真正进化的核心机制。用户可以对任意历史副本发起重跑，使用当前配置的角色挑战同一套关卡，与历史记录对比。

```
选择历史副本 → 查看历史最优记录
        ↓
组建当前角色团队（可修改 Prompt / Skills / MCP 配置）
        ↓
发起重跑
        ↓
完成副本 → 生成新的通关记录
        ↓
与历史最优记录对比：
  - 总时间对比
  - Task 一次通过率对比
  - 监工评分对比
  - 经验收益对比
        ↓
判定进化结果
```

### 15.2 进化判定与奖励

```
进化评分 = (新记录评分 / 历史最优评分 - 1) × 100

进化评分 > 20%  → 重大进化：额外 +50% 经验 + 进化记录展示
进化评分 5~20%  → 有效进化：额外 +20% 经验
进化评分 0~5%   → 微小进化：额外 +5% 经验
进化评分 < 0    → 退化：不扣经验，但记录退化事件，触发蒸馏建议
```

### 15.3 配置对比视图

重跑完成后，系统展示两次配置的差异对比：

```
历史记录 (v1)              当前记录 (v2)
─────────────────────────────────────────
角色等级: Lv.5             角色等级: Lv.12
Skill 配置: [基础截图]      Skill 配置: [登录测试流程, CSS选择器规范]
System Prompt: 基础版       System Prompt: 优化版（+记忆片段3条）
通关时间: 18分钟            通关时间: 7分钟     ↓61%
Task 一次通过率: 60%        Task 一次通过率: 95%  ↑35%
监工评分: 72分              监工评分: 94分      ↑22%
经验收益: 450 exp           经验收益: 1,350 exp ↑200%
```

### 15.4 关卡完成情况记录（Inspector Log）

每次关卡（Task）完成后，监工记录详细的验收日志：

```typescript
interface InspectorLog {
  id: string
  taskId: string
  dungeonId: string
  runId: string               // 对应哪次副本挑战
  inspectorId: string
  workerId: string
  
  submissionCount: number     // Worker 提交次数（1=零打回）
  finalScore: number          // 最终评分
  passed: boolean
  
  checkpoints: CheckpointResult[]  // 每个验收标准的检查结果
  feedback: string[]               // 每次打回的具体原因
  totalTime: number                // 分钟
  
  createdAt: string
}

interface CheckpointResult {
  criterion: string           // 验收标准描述
  passed: boolean
  evidence: string            // 截图路径或日志片段
  comment: string             // 监工评语
}
```

---

*文档版本：v1.0 | 最后更新：2026-02-21*
