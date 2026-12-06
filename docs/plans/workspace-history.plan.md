# 作品历史：多文档管理

## 产品形态

采用**文档模型**：当前正在编辑的那一份本身就是列表里的一个文档，自动保存，无需「保存」按钮。

```
新建 ──> 新文档入列表 + 切换过去（旧文档已自动存好）
切换 ──> 加载目标文档（当前文档已自动存好，不丢）
改名 ──> 只改 name
删除 ──> 从列表移除；删的是当前文档则自动落到最近的一份
复制 ──> 以「xxx 副本」新建一份，用于 A/B 两版
```

没有「保存」动作。加它反而是开倒车：现在每敲一个字都落盘，一旦有保存按钮，用户会以为不点就会丢。

## 数据模型

新增 `src/app/workspace.ts`，与 `state.ts` 的 `AppState` 解耦。

```ts
export interface Doc {
  id: string
  /** 显示名，可重命名。新建时自动生成，见 naming。 */
  name: string
  /** 自动命名是否已被用户手动改过；改过就不再跟随标题。 */
  nameLocked: boolean
  createdAt: number
  updatedAt: number
  state: AppState
}
```

**存储分两层**：

| 键 | 内容 | 用途 |
|---|---|---|
| `banner.docs.v1` | `{ version, activeId, docs: DocMeta[] }` | 索引（不含 state 正文） |
| `banner.doc.v1.<id>` | 单个 `AppState` | 正文，每份独立键 |

索引和正文分开是必需的：列表页只需要名字和时间，若把几十份完整 state 塞进一个键，每次改一个字都要把全部作品重写一遍。

`DocMeta` = `Omit<Doc, 'state'>`。

## 自动命名

规则：`MMDD_标题前 N 字`，标题为空则 `MMDD_未命名<序号>`。

```ts
/** 0812_把每一天  /  0812_未命名3 */
function autoName(copy: CopyModel, existing: DocMeta[], now = new Date()): string {
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  const stem = stripAccentMarkers(copy.title).replace(/\s+/g, '').slice(0, 8)
  if (stem) return `${mm}${dd}_${stem}`
  // 同名不叠加数字，只有真的重名才递增
  const base = `${mm}${dd}_未命名`
  let n = 1
  while (existing.some((d) => d.name === `${base}${n}`)) n += 1
  return `${base}${n}`
}
```

`stripAccentMarkers` 复用 `src/poster/primitives.ts` 已有的实现，去掉 `[AI]` 的方括号。

**名称跟随标题**：只要 `nameLocked === false`，每次改动标题就重算一次 name。这是「自动命名」的真正含义——用户不需要起名，名字自然反映内容。一旦手动重命名，`nameLocked` 置 true，此后不再跟随。

## 需要改的地方

### 1. 新模块 `src/app/workspace.ts`

```ts
listDocs(): DocMeta[]                 // 按 updatedAt 倒序
loadDoc(id): AppState | null
saveDoc(state): void                  // 写入当前 activeId 的正文 + 更新 updatedAt + 必要时重算 name
createDoc(from?: AppState): DocMeta   // 新建，返回新文档元信息
duplicateDoc(id): DocMeta | null
renameDoc(id, name): void             // 同时置 nameLocked
deleteDoc(id): DocMeta | null         // 返回应切换到的下一份
getActiveId(): string
setActiveId(id): void
migrateLegacy(legacy: AppState): void // 见下
```

### 2. `src/app/state.ts`

`Store` 的持久化目标从单一 `STORAGE_KEY` 换成 workspace：

```ts
persist(): void {
  // 只写当前文档的正文，索引里的 updatedAt 与 name 一并刷新
  saveDoc(this.state)
}

static restore(assets: BrandAsset[]): AppState {
  // 1. 迁移旧数据（若有 banner.project.v1）
  // 2. 读取 activeId 对应的文档；没有则新建一份
}
```

**迁移逻辑**（关键，不能丢已有用户的内容）：

```ts
// 旧键存在 && 新索引不存在 -> 把旧的那一份转成第一条文档
const legacy = localStorage.getItem('banner.project.v1')
if (legacy && !localStorage.getItem('banner.docs.v1')) {
  const state = parseLegacy(legacy)       // 复用现有 mergeCopy 等归一化
  const doc = createDoc(state)
  setActiveId(doc.id)
}
```

迁移完成后**保留**旧键不删，作为一份隐性备份；确认新版稳定后可以再加一次清理。

### 3. UI：左栏顶部一个文档条

左栏现在是「文案 / 清单与数据 / 价格与日期 / 当前画幅」，在最前面加一条：

```
┌────────────────────────────────┐
│ 0812_把每一天        [切换] [⋯] │
└────────────────────────────────┘
```

- 点击文档名区域 → 展开历史列表抽屉
- `[⋯]` → 新建 / 复制 / 重命名 / 删除

历史列表抽屉复用现有 `.drawer` 结构（`src/app/ui.css:1354` `.drawer__panel`），与「选择画幅」抽屉同构。每项显示：名称、更新时间、当前标记。

**为什么放左栏顶部而不是顶栏**：顶栏已被预设 + 导出按钮占满，再加文档管理会挤；且文档是「我在编什么」这个层级的上下文，放在内容面板头部更贴切。预设是「快速套一套」，属于工具栏操作，两者层级不同。

### 4. 删除的兜底

```ts
deleteDoc(id) {
  // 删掉的若是当前文档，切到 updatedAt 最新的另一份
  // 若一份都不剩，自动新建一份空白，避免进入「没有文档」的空状态
}
```

不能允许「零文档」状态：画布必须始终有一份在编辑，否则所有渲染逻辑都要处理 null。

**不连带删图片**：素材是跨文档共享的（同一张 logo 可能几份都在用）。删文档只删引用，图片留在 IndexedDB。将来若需要回收，再按引用计数做。

## 不需要做的

- **版本快照**：用户选择了文档模型，不是版本模型。真要追溯，现在已有「导出项目 JSON」。
- **云端同步**：全本地，不引入后端。
- **撤销栈**：浏览器的 `Ctrl+Z` 在输入框内已生效；跨操作的历史撤销是另一个量级的需求。

## 需要同步的回归

新增 `scripts/check-workspace.mjs`：

1. 新建三份文档，切换任意一份，刷新页面后仍停在最后的那份
2. 改标题 → 名称自动跟随；手动重命名后 → 不再跟随
3. 删除当前文档 → 自动落到另一份，画布非空
4. 删除到只剩一份 → 不允许再删（或删后自动新建）
5. 迁移：预置一条旧格式 `banner.project.v1`，启动后它出现在列表首位且内容完整
6. 复制文档 → 新文档的 state 与源不同引用（改其中一份不影响另一份）

`scripts/check-editor.mjs` 现有断言不受影响（它只测输入框与预设），但需确认左栏新增文档条后，输入框的焦点/滚动断言仍通过。

## 实施顺序

1. `workspace.ts` 数据层 + 迁移 + 单元测试（纯逻辑，不碰 UI）
2. `state.ts` 接线，验证旧数据能迁移、刷新能停在同一份
3. 左栏文档条 + 历史抽屉 + 新建/复制/重命名/删除
4. `check-workspace.mjs` 回归
5. 文档更新
