# 文案字色自定义

每个文案字段的标签右侧有一个小色盘，点开可以单独改这个字段的文字颜色。颜色按「角色」存储，与版式和主题解耦。

---

## 为什么不能直接写内联样式

文字颜色原本写死在 CSS 里：

```css
.t-title  { color: var(--ink); }
.t-body   { color: var(--muted); }
```

和五个版式直接覆盖了它（`duotone` / `fullbleed` / `plain-*` 把标题改成 `paper`，`editorial` 把正文改成 `ink`）。

如果只用内联 `style="color:..."`，版式自己的 CSS 规则优先级更高，会把用户的选择盖掉。所以颜色必须先收敛成可解析的**角色变量**。

## 三层解析

```mermaid
flowchart LR
  Theme["主题默认<br/>title → ink<br/>body → muted"] --> Resolve
  Layout["版式声明<br/>duotone: title → paper"] --> Resolve
  User["用户覆盖<br/>colorOverrides.title"] --> Resolve
  Resolve["resolveTextColors()"] --> Vars["--c-title / --c-body ..."]
```

优先级：用户覆盖 → 版式声明 → 主题默认。

解析结果展开成 `--c-<role>` 变量写进画布元素，`base.css` 里每个文字角色读对应变量，并保留原 token 作为 fallback：

```css
.t-title { color: var(--c-title, var(--ink)); }
```

fallback 保证「从没用过色盘」的海报与改动前逐像素一致。

## 14 个角色

| 角色 | 默认 | 字段 |
|---|---|---|
| `eyebrow` | muted | 小标题 / 眉题 |
| `title` | ink | 大标题主体 |
| `titleAccent` | accent | 大标题内 `[ ]` 标记的词 |
| `subtitle` | ink | 副标题 |
| `body` | muted | 辅助文案 |
| `cta` | accent_on | 行动按钮文字 |
| `footer` | muted | 落款 / 页脚 |
| `bullets` | ink | 要点列表 |
| `data` | ink | 数据项数值 |
| `price` | accent | 价格 |
| `priceCurrency` | accent | 币种符号（默认 ¥） |
| `priceWas` | muted | 原价（划线价） |
| `priceUnit` | accent | 价格单位（如 `/件`） |
| `date` | muted | 日期 / 时间 |

`titleAccent` 只在标题里出现 `[ ]` 时才显示第二个色盘——给一个不可能生效的颜色配按钮是噪音。

## 色盘图标的位置

两种摆放，按字段宽度决定：

| 位置 | 用于 | 顺序 |
|---|---|---|
| 最右 | 文案区 6 个字段、要点列表、数据项 | `标签` → `字数` → `色盘` |
| 紧跟标签 | 币种、价格、原价、单位、日期 | `标签` → `色盘` |

价格区是四等分窄列，标签只有两三个字。所以那五个字段的色盘紧跟在标签后面（间距 4px，同一行）。日期虽然在单独一行，但为了和价格四兄弟保持一致，也用紧跟式。

实现细节：`.field__label` 默认是 `justify-content: space-between`，文字用 `flex: 1 1 auto` 吃掉所有剩余空间，色盘会被推到行尾。紧跟式需要叠加 `.field--inline-swatch`，把文字改成 `flex: 0 0 auto` 并让整行 `justify-content: flex-start`。

---

## 取色面板

```
主题色      7 列 × 6 行 = 42 格
标准色      10 个固定色
最近使用    20 格（全局，跨项目）
自定义      HSV 方块 + H/S/V 滑杆 + hex 输入 + 吸管
恢复默认
```

### 七列是怎么定的

依据是 20 套主题的实测对比度（对 `paper` 计算）：

| 列 | 来源 | 说明 |
|---|---|---|
| 墨 | `ink` | 20 套主题 10.8–18.1，永远可读 |
| 次要 | `muted` | 5 套低于 AA（最低 3.1），已知偏弱色 |
| 强调 | `accent` | 5 套低于 AA（最低 3.0），但品牌色必须给 |
| **强调2** | `accent` 经校正 | 可读时等于 `accent`；不可读时自动混到 4.5:1，保留色相 |
| **白** | `#FFFFFF` | 暗色主题上 17.4–19.7，dark 模式的最优解 |
| **黑** | `#000000` | 亮色主题上 17.6–21.0，light 模式的最优解 |
| **反白** | 动态选白/黑 | 自动取对比度更高的那个，永远有一列 AAA 中性色 |

`accent_soft` 与 `accent_on` **不进色板**：它们对 paper 的对比度只有 1.0–1.3（一个是浅底，一个是压在强调色上的字），当文字色没有意义。

### 色阶方向：tint 向白，shade 向黑

六行分别是 base / tint 30% / tint 60% / shade 25% / shade 50% / shade 72%。

这里是绝对方向，不是「向纸面混」。Office 可以假定白底所以「向白 = 提亮」；我们的主题明暗都有，向纸面混会在亮色主题上把颜色洗到 1.4:1、在暗色主题上压到同样的程度。向纯白/纯黑混合在两种底色上都是单调的，每列总有一半可读。

### 悬停看什么

```
#C74600 · 强调 shade 25 · 对纸面 6.5:1
#F0609B · 强调 base     · 对纸面 3.0:1 偏低
```

低于 4.5:1 的格子在右下角有一个小黄点，但**仍然可选**——装饰性文字有时就是要低对比。

### 吸管

用浏览器的 `EyeDropper` API，Chromium 可用。不支持时按钮隐藏，不显示一个点了会报错的按钮。

### 最近使用

全局共享（`banner.recentColors.v1`），不跟项目走——一个人常用的颜色是品味，不是某个海报的属性。最多 20 个，重复选中的颜色会提到最前而不是新增一条。

---

## 主题切换会清空自定义色

在一个主题上选的颜色，换到另一个主题后往往不可读（暗底反白字放到白底上就消失了）。所以切换主题时 `colorOverrides` 整体清空，回到新主题的默认色。

这条规则意味着：**先定主题，再调颜色**。

## 对比度提示

「发布前检查」会多一行：

```
自定义字色 3 处      最低 大标题文字 2.1:1 · 低于 4.5:1
```

低于 4.5:1 标黄，低于 3:1 标红。不阻止使用，只报告最差的那一处。

---

## 实现位置

| 文件 | 职责 |
|---|---|
| [types.ts](../src/poster/types.ts) | `ColorRole`、`DEFAULT_ROLE_TOKEN`、`PosterLayout.textColors` |
| [render.ts](../src/poster/render.ts) | `resolveTextColors()`、`textColorVars()` |
| [base.css](../src/poster/styles/base.css) | 文字角色读 `--c-<role>`，带 token fallback |
| [color-picker.ts](../src/app/color-picker.ts) | 浮层、主题色网格、HSV、hex、吸管 |
| [recent-colors.ts](../src/app/recent-colors.ts) | 全局最近使用 |
| [main.ts](../src/main.ts) | 色盘按钮、点击处理、主题重置、对比度检查 |

## 回归

```bash
npm run check:colors
```

覆盖：9 个字段都有色盘、`[ ]` 触发第二个色盘且删除后消失、主题网格 42 格 / 7 列、标准色 10 格、选色到达画布、刷新后 override 仍在、最近使用记录选中色、恢复默认生效、主题切换清空、低对比色被标记。
