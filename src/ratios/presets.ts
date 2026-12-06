import type { RatioPreset } from '../poster/types'

/**
 * 65 built-in canvas presets across five groups.
 *
 * Print group: dimensions are authored at 96dpi CSS px (A4 = 794x1123) and
 * carry `exportScale: 3.125`, which turns 794x1123 into 2480x3508 (300dpi).
 */
export const RATIO_PRESETS: RatioPreset[] = [
  // ---------------------------------------------------------------- social (15)
  { id: 'sq1080', label: '方图 1:1', group: 'social', w: 1080, h: 1080, note: '朋友圈 / IG feed / 通用方图' },
  { id: 'ig45', label: 'IG 竖版 4:5', group: 'social', w: 1080, h: 1350, note: 'Instagram 竖版信息流' },
  { id: 'xhs34', label: '小红书 3:4', group: 'social', w: 1080, h: 1440, note: '小红书封面（默认画幅）' },
  { id: 'xhs12', label: '小红书长图 1:2', group: 'social', w: 1080, h: 2160, note: '小红书长图（双屏）' },
  { id: 'story916', label: '竖屏 9:16', group: 'social', w: 1080, h: 1920, note: '抖音 / Reels / Story' },
  { id: 'screen9195', label: '全面屏 9:19.5', group: 'social', w: 1080, h: 2340, note: '全面屏壁纸 / 超长封面' },
  { id: 'sph67', label: '视频号 6:7', group: 'social', w: 1080, h: 1260, note: '视频号封面' },
  { id: 'bili1610', label: 'B站 16:10', group: 'social', w: 1146, h: 717, note: 'B 站封面' },
  { id: 'zhihu169', label: '知乎 16:9', group: 'social', w: 1200, h: 675, note: '知乎 / 头条封面' },
  { id: 'wc900', label: '公众号封面', group: 'social', w: 900, h: 383, note: '公众号封面 / 首图（官方尺寸，首选）' },
  { id: 'wc235', label: '公众号封面 2x', group: 'social', w: 1080, h: 459, note: '公众号首图高清版（同比例 2x）' },
  { id: 'wc21', label: '公众号横图 2:1', group: 'social', w: 1200, h: 600, note: '公众号正文横图' },
  { id: 'pin23', label: 'Pinterest 2:3', group: 'social', w: 1000, h: 1500, note: 'Pinterest / 小海报' },
  { id: 'tw169', label: '推特卡 16:9', group: 'social', w: 1600, h: 900, note: 'X / Twitter 卡' },
  { id: 'fb263', label: 'FB 封面 2.63:1', group: 'social', w: 1640, h: 624, note: 'Facebook 主页封面' },

  // ---------------------------------------------------------------- commerce (9)
  { id: 'tb800', label: '淘宝主图 800', group: 'commerce', w: 800, h: 800, note: '淘宝 / 天猫 / 京东主图' },
  { id: 'tb1200', label: '主图 1200', group: 'commerce', w: 1200, h: 1200, note: '高清主图' },
  { id: 'detail750', label: '详情首屏 3:4', group: 'commerce', w: 750, h: 1000, note: '详情页首屏' },
  { id: 'detailLong', label: '详情长图 1:2', group: 'commerce', w: 750, h: 1500, note: '详情长图段' },
  { id: 'shopHead', label: '店铺头图 16:5', group: 'commerce', w: 1920, h: 600, note: '店铺头图' },
  { id: 'shopStrip', label: '首页通栏 4:1', group: 'commerce', w: 1920, h: 480, note: '首页通栏' },
  { id: 'venueCard', label: '会场卡 3:4', group: 'commerce', w: 1080, h: 1440, note: '大促会场卡' },
  { id: 'live916', label: '直播封面 9:16', group: 'commerce', w: 1080, h: 1920, note: '直播封面 / 预告' },
  { id: 'product23', label: '商品竖图 2:3', group: 'commerce', w: 800, h: 1200, note: '商品竖图' },

  // ---------------------------------------------------------------- web (16)
  { id: 'hero169', label: '网站首屏 16:9', group: 'web', w: 1920, h: 1080, note: '网站首屏 Hero' },
  { id: 'ultra219', label: '超宽首屏 21:9', group: 'web', w: 2560, h: 1080, note: '超宽首屏' },
  { id: 'strip31', label: '活动条 3:1', group: 'web', w: 1500, h: 500, note: '活动条' },
  { id: 'strip41', label: '通栏 4:1', group: 'web', w: 1600, h: 400, note: '通栏' },
  { id: 'hero43', label: '演示 4:3', group: 'web', w: 1440, h: 1080, note: '演示 / PPT 页' },
  { id: 'hero32', label: '展示图 3:2', group: 'web', w: 1620, h: 1080, note: '相机比例 / 展示图' },
  { id: 'iab728x90', label: 'IAB 728×90', group: 'web', w: 728, h: 90, note: 'IAB Leaderboard' },
  { id: 'iab970x250', label: 'IAB 970×250', group: 'web', w: 970, h: 250, note: 'IAB Billboard' },
  { id: 'iab970x90', label: 'IAB 970×90', group: 'web', w: 970, h: 90, note: 'IAB Super Leaderboard' },
  { id: 'iab300x250', label: 'IAB 300×250', group: 'web', w: 300, h: 250, note: 'IAB Medium Rectangle' },
  { id: 'iab336x280', label: 'IAB 336×280', group: 'web', w: 336, h: 280, note: 'IAB Large Rectangle' },
  { id: 'iab300x600', label: 'IAB 300×600', group: 'web', w: 300, h: 600, note: 'IAB Half Page' },
  { id: 'iab160x600', label: 'IAB 160×600', group: 'web', w: 160, h: 600, note: 'IAB Skyscraper' },
  { id: 'iab120x600', label: 'IAB 120×600', group: 'web', w: 120, h: 600, note: 'IAB Wide Skyscraper' },
  { id: 'iab320x50', label: 'IAB 320×50', group: 'web', w: 320, h: 50, note: 'IAB Mobile Banner' },
  { id: 'iab468x60', label: 'IAB 468×60', group: 'web', w: 468, h: 60, note: 'IAB Banner' },

  // ---------------------------------------------------------------- print (11)
  // Authored at 96dpi CSS px; `exportSize` is the exact 300dpi output.
  { id: 'a4p', label: 'A4 竖', group: 'print', w: 794, h: 1123, note: 'A4 竖版彩页', exportSize: { w: 2480, h: 3508 } },
  { id: 'a4l', label: 'A4 横', group: 'print', w: 1123, h: 794, note: 'A4 横版彩页', exportSize: { w: 3508, h: 2480 } },
  { id: 'a5p', label: 'A5 竖', group: 'print', w: 559, h: 794, note: 'A5 竖版传单', exportSize: { w: 1748, h: 2480 } },
  { id: 'a3p', label: 'A3 竖', group: 'print', w: 1123, h: 1587, note: 'A3 竖版海报', exportSize: { w: 3508, h: 4961 } },
  { id: 'a2p', label: 'A2 竖', group: 'print', w: 1587, h: 2245, note: 'A2 竖版海报', exportSize: { w: 4961, h: 7016 } },
  { id: 'sq210', label: '210 方形', group: 'print', w: 794, h: 794, note: '210×210mm 方形', exportSize: { w: 2480, h: 2480 } },
  { id: 'dl99', label: 'DL 长条', group: 'print', w: 374, h: 794, note: 'DL 长条（99×210mm）', exportSize: { w: 1169, h: 2480 } },
  { id: 'card90', label: '名片', group: 'print', w: 340, h: 204, note: '90×54mm 名片', exportSize: { w: 1063, h: 638 } },
  { id: 'rollup', label: '易拉宝', group: 'print', w: 302, h: 756, note: '易拉宝 80×200cm', exportSize: { w: 945, h: 2362 } },
  { id: 'xstand', label: 'X 展架', group: 'print', w: 227, h: 605, note: 'X 展架 60×160cm', exportSize: { w: 709, h: 1890 } },
  { id: 'flight3fold', label: '三折页', group: 'print', w: 1123, h: 794, note: 'A4 三折页展开', exportSize: { w: 3508, h: 2480 } },

  // ---------------------------------------------------------------- universal (14)
  { id: 'u11', label: '1:1', group: 'universal', w: 1080, h: 1080, note: '通用方图' },
  { id: 'u34', label: '3:4', group: 'universal', w: 1080, h: 1440, note: '通用竖图' },
  { id: 'u43', label: '4:3', group: 'universal', w: 1440, h: 1080, note: '通用横图' },
  { id: 'u23', label: '2:3', group: 'universal', w: 1080, h: 1620, note: '通用竖长图' },
  { id: 'u32', label: '3:2', group: 'universal', w: 1620, h: 1080, note: '通用横图' },
  { id: 'u45', label: '4:5', group: 'universal', w: 1080, h: 1350, note: '通用竖图（信息流）' },
  { id: 'u54', label: '5:4', group: 'universal', w: 1350, h: 1080, note: '通用横图' },
  { id: 'u169', label: '16:9', group: 'universal', w: 1920, h: 1080, note: '通用宽屏' },
  { id: 'u916', label: '9:16', group: 'universal', w: 1080, h: 1920, note: '通用竖屏' },
  { id: 'u219', label: '21:9', group: 'universal', w: 2520, h: 1080, note: '通用超宽' },
  { id: 'u21', label: '2:1', group: 'universal', w: 2160, h: 1080, note: '通用横幅' },
  { id: 'u12', label: '1:2', group: 'universal', w: 1080, h: 2160, note: '通用长图' },
  { id: 'u13', label: '1:3', group: 'universal', w: 1080, h: 3240, note: '通用超长图' },
  { id: 'u14', label: '1:4', group: 'universal', w: 1080, h: 4320, note: '通用拼接长图' },
]

export const RATIO_GROUPS: { id: RatioPreset['group']; label: string; note: string }[] = [
  { id: 'social', label: '社交与内容', note: '小红书 / 抖音 / 视频号 / 公众号 / 推特' },
  { id: 'commerce', label: '电商', note: '主图 / 详情 / 店铺 / 直播' },
  { id: 'web', label: '网页与广告横幅', note: '首屏 / 通栏 / IAB 全家族' },
  { id: 'print', label: '印刷', note: 'A 系列 / 名片 / 易拉宝（导出 300dpi）' },
  { id: 'universal', label: '通用比例', note: '只按比例出图的场合' },
]

export const DEFAULT_RATIO_ID = 'wc235'

/**
 * Ratio shortcuts shown directly in the right rail, in click priority order.
 * Everything else lives behind the "更多" modal, so this list stays short enough
 * to scan without scrolling.
 */
export const DEFAULT_FAVORITES = [
  'wc235',
  'wc21',
  'xhs34',
  'detail750',
  'sq1080',
  'story916',
  'hero169',
]

export function findPreset(id: string): RatioPreset | undefined {
  return RATIO_PRESETS.find((p) => p.id === id)
}

/** Loose search across id, label, size and note. */
export function searchPresets(query: string): RatioPreset[] {
  const q = query.trim().toLowerCase()
  if (!q) return RATIO_PRESETS
  return RATIO_PRESETS.filter((p) => {
    const hay = `${p.id} ${p.label} ${p.group} ${p.note} ${p.w}x${p.h} ${p.w}×${p.h} ${p.w} ${p.h}`.toLowerCase()
    return hay.includes(q)
  })
}
