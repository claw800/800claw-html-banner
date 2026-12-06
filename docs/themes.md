# 20 套主题 + 1 套品牌派生

主题只负责 token：颜色、字重、圆角、装饰。不含任何结构或文案。

这 20 套直接从已验证的成长周报技能移植，中文命名与展示顺序保持一致——同一批用户不需要重新学一遍。

---

## 默认 5 套（情绪主轴）

老师没提风格时只看这 5 套，默认 `warm`。

| id | 名称 | 主色 | 字体 | 适用 |
|---|---|---|---|---|
| `warm` | 温暖 | `#C74600` 琥珀 | HarmonyOS Sans SC | **默认**。第一次发、或想显得亲近 |
| `plain` | 简约 | `#1A1A1A` 墨黑 | Noto Sans SC | 不想让报告抢内容风头 |
| `fresh` | 清爽 | `#0E9F8A` 薄荷青 | Noto Sans SC | 内容偏多，需要透气 |
| `cute` | 可爱 | `#F0609B` 糖果粉 | HarmonyOS Sans SC | 低年级，想轻松活泼 |
| `tech` | 科技 | `#4DB8FF` 青蓝 | Noto Sans SC | 家长关心「有没有体系」 |

### warm 的主色为什么不是品牌色 `#FF6A00`

白字压在 `#FF6A00` 上只有 2.87:1，低于 WCAG AA 的 4.5:1。`warm` 的 accent 用同色系加深的 `#C74600`（4.88:1），`accent_soft` 仍保留品牌橙的浅色。品牌感来自整体色系，不是某一个色值。

## 扩展 15 套

按教育场景适配度排序，不是字母序：

| order | id | 名称 | 主色 | 字体 |
|---|---|---|---|---|
| 6 | `chalkboard` | 教育板书 | `#E9D98A` 粉笔黄 | HarmonyOS |
| 7 | `handdrawn` | 手绘插画 | `#C96A2B` 焦糖 | HarmonyOS |
| 8 | `organic` | 自然有机 | `#5E7A46` 橄榄绿 | 宋体标题 + 黑体正文 |
| 9 | `guochao` | 国潮东方 | `#A62B28` 朱红 | 宋体 |
| 10 | `retro` | 复古怀旧 | `#96602F` 褐 | 宋体 |
| 11 | `memphis` | 孟菲斯 | `#1E5AC4` 亮蓝 | Noto Sans SC |
| 12 | `pixel` | 像素蒸汽波 | `#FF8AC4` 粉紫 | Noto Sans SC |
| 13 | `cyberpunk` | 赛博霓虹 | `#22D3EE` 霓虹青 | Noto Sans SC |
| 14 | `magazine` | 杂志编辑 | `#8C1D1D` 深红 | 宋体标题 + 黑体正文 |
| 15 | `luxegray` | 极简高级灰 | `#4A4A48` 灰 | Noto Sans SC |
| 16 | `luxmetal` | 轻奢金属 | `#C8A96A` 香槟金 | 宋体 |
| 17 | `medical` | 医疗洁净 | `#127C9E` 浅蓝 | Noto Sans SC |
| 18 | `industrial` | 工业硬核 | `#F0B300` 警示黄 | Noto Sans SC |
| 19 | `business` | 商务专业 | `#1F4E79` 深蓝 | Noto Sans SC |
| 20 | `govformal` | 党建政务 | `#9E1B1B` 正红 | 宋体 |

---

## 第 21 套：`brand`（从 logo 取色派生）

点「从 logo 取色」后：

1. 把 logo 缩到 64×64 采样，跳过透明像素、近白、近黑、低饱和像素（那些是背景不是品牌色）
2. 按「饱和度 × 出现次数」加权选出主色
3. 主色不直接用：把明度/彩度拉进目标区间（浅色系 / 深色系 / 衬线系三选一）
4. 派生 paper / ink / muted / line / accent_soft / accent_on
5. `enforceBrandContrast` 兜底：正文不到 4.5:1 就继续往黑或白混，按钮字不到 3:1 就换白/墨
6. 校验不通过会在 toast 里报出问题条目

所以品牌方给一张 PNG，不用手调色也能得到一套能用的主题。

---

## Token 契约

| token | 用途 |
|---|---|
| `paper` | 画布底色 |
| `ink` | 主文字 |
| `muted` | 次要文字 |
| `accent` | 唯一强调色 |
| `accent_soft` | 浅底（图位占位、票券底） |
| `accent_on` | 画在 accent 上的文字 |
| `line` | 发丝线 |
| `radius` | 圆角 |
| `rule` | 实线 / 虚线 / 发丝 |
| `header_style` | 页眉样式钩子 |

海报专用扩展字段：

| 字段 | 用途 |
|---|---|
| `type.display_weight` | 大标题字重，限制 400–700 |
| `type.num_weight` | 数字字重，限制 400–700 |
| `type.title_tracking` | 标题字距（em），中文需要正字距 |
| `image_treatment` | `none` / `duotone` / `vignette` / `paper` |

### 「越大越轻」

`display_weight` 超过 700 就被校验拒绝。1080 宽的海报上 800 字重的大标题读起来像广告横幅，不像设计。这是 huashu / guizang 两家共同的规则。

---

## 校验（`npm run validate:themes`）

硬门槛，不达标不允许入库：

- 正文对比度 `ink` vs `paper` ≥ **4.5:1**
- 按钮文字 `accent_on` vs `accent` ≥ **3:1**
- `display_weight` / `num_weight` 在 **400–700**
- `decor` 里不能有未登记的装饰名

主题选择器每个色卡右上角显示正文对比度数值，低于 4.5 会标红。

## 装饰能力

模板按 `decor[]` 渲染，未实现的自动跳过，不影响其他主题。

`grid-bg` 网格底 · `paper-grain` 纸纹 · `halftone` 半调网点 · `pixel-grid` 像素网格 · `watercolor-wash` 水彩晕染 · `metal-sheen` 金属光泽 · `neon-frame` 内发光描边 · `glow-line` 标题辉光 · `tilt` 轻微倾斜 · `sticker` 标题下短色条 · `chevron` 标题前箭头 · `ribbon` 顶部飘带 · `seal` 落款印章 · `tape` 胶带 · `dashed-rule` 虚线分隔 · `chalk-texture` 粉笔质感

新增装饰：在 `src/themes/validate.ts` 的 `KNOWN_DECOR` 登记 → 在 `src/poster/styles/base.css` 写 `.has-<name>` 规则 → 在本文件补一行。

## 新增一套主题

1. 在 `src/themes/default/` 或 `extended/` 建 `<id>.json`
2. 字段照抄现有主题，`id` 必须与文件名一致
3. 补 `image_treatment` 与 `title_tracking`
4. 在 `src/themes/index.ts` 的导入列表和数组里加一行
5. `npm run validate:themes`
6. 在本文件补一行
