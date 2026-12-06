import type { CopyModel } from '../poster/types'

export interface ComboPreset {
  id: string
  label: string
  note: string
  ratioId: string
  layoutId: string
  themeId: string
  copy: Partial<CopyModel>
}

/**
 * Eight combination presets. Each locks canvas + layout + theme + copy skeleton
 * so a cold start produces something presentable instead of an empty frame.
 */
export const PRESETS: ComboPreset[] = [
  {
    id: 'manifesto',
    label: '品牌宣言',
    note: '方图 + 金句 + 杂志编辑',
    ratioId: 'sq1080',
    layoutId: 'quote',
    themeId: 'magazine',
    copy: {
      eyebrow: '关于我们为什么做这件事',
      title: '我们相信，\n慢下来的人\n才看得见细节。',
      subtitle: '创始人 · 2026 春季刊',
      body: '',
      bullets: [],
      price: { currency: '¥', value: '', unit: '', was: '' },
      cta: '',
      date: '',
      footer: '800claw',
    },
  },
  {
    id: 'promo',
    label: '电商大促',
    note: '方图 + 产品台座 + 孟菲斯',
    ratioId: 'tb800',
    layoutId: 'podium',
    themeId: 'memphis',
    copy: {
      eyebrow: '双 11 限时',
      title: '全场\n低至五折',
      subtitle: '仅限 11.1 - 11.11',
      body: '',
      bullets: ['满 199 减 30', '前 100 名加赠', '七天无理由'],
      price: { currency: '¥', value: '99', unit: '起', was: '199' },
      cta: '马上抢',
      date: '11.11 24:00 截止',
      footer: '官方旗舰店',
    },
  },
  {
    id: 'launch',
    label: '新品发布',
    note: '3:4 + 图窗浮卡 + 极简高级灰',
    ratioId: 'xhs34',
    layoutId: 'window',
    themeId: 'luxegray',
    copy: {
      eyebrow: 'NEW RELEASE',
      title: 'Aurora 01',
      subtitle: '重新定义桌面照明',
      body: '2700K 到 6500K 全谱调光，显色指数 Ra98，看得见的细节才值得被照亮。',
      bullets: [],
      price: { currency: '¥', value: '', unit: '', was: '' },
      cta: '了解更多',
      date: '',
      footer: 'Aurora Lab · 2026',
    },
  },
  {
    id: 'course',
    label: '课程招生',
    note: '3:4 + 宣言清单 + 清爽',
    ratioId: 'xhs34',
    layoutId: 'manifest',
    themeId: 'fresh',
    copy: {
      eyebrow: '秋季班 · 限招 24 人',
      title: '写作，是可以\n练出来的',
      subtitle: '8 周从提笔发怵到能写完整篇',
      body: '',
      bullets: ['每周一次一对一批改', '30 篇范文拆解', '结课作品集装订', '可回看一整年'],
      price: { currency: '¥', value: '1,980', unit: '', was: '' },
      cta: '占位报名',
      date: '',
      footer: '写作工坊 · 第十期',
    },
  },
  {
    id: 'event',
    label: '活动倒计时',
    note: '9:16 + 活动倒计时 + 赛博霓虹',
    ratioId: 'story916',
    layoutId: 'event',
    themeId: 'cyberpunk',
    copy: {
      eyebrow: 'LIVE SESSION',
      title: '开发者之夜\n第 12 期',
      subtitle: '三个真实项目复盘',
      body: '',
      bullets: ['19:30 开场', '20:00 主题分享', '21:00 自由问答', '线上同步直播'],
      price: { currency: '¥', value: '', unit: '', was: '' },
      cta: '预约直播',
      date: '12.12 19:30',
      footer: '线上直播间',
    },
  },
  {
    id: 'stats',
    label: '数据战报',
    note: '方图 + 数字塔 + 商务专业',
    ratioId: 'sq1080',
    layoutId: 'kpi',
    themeId: 'business',
    copy: {
      eyebrow: '2026 上半年',
      title: '半年成绩单',
      subtitle: '每一笔都来自真实交付',
      body: '',
      bullets: [],
      data: [
        { value: '48', label: '交付项目' },
        { value: '99.2%', label: '按时率' },
        { value: '32', label: '长期客户' },
        { value: '4.9', label: '满意度' },
      ],
      price: { currency: '¥', value: '', unit: '', was: '' },
      cta: '',
      date: '',
      footer: '数据截至 6 月 30 日',
    },
  },
  {
    id: 'invite',
    label: '邀请函',
    note: '方图 + 画框留白 + 国潮东方',
    ratioId: 'sq1080',
    layoutId: 'frame',
    themeId: 'guochao',
    copy: {
      eyebrow: '敬 请 光 临',
      title: '新 店 启 幕',
      subtitle: '2026 年 12 月 20 日 · 上午十时',
      body: '城南老街 12 号 · 二楼',
      bullets: [],
      price: { currency: '¥', value: '', unit: '', was: '' },
      cta: '',
      date: '',
      footer: '凭此函到店可领茶点一份',
    },
  },
  {
    id: 'hiring',
    label: '招聘海报',
    note: '9:16 + 上下分带 + 像素蒸汽波',
    ratioId: 'story916',
    layoutId: 'stack',
    themeId: 'pixel',
    copy: {
      eyebrow: 'WE ARE HIRING',
      title: '找一个\n愿意较真的人',
      subtitle: '前端工程师 · 远程',
      body: '我们做面向真实场景的开发者工具，不接受「差不多就行」。',
      bullets: ['弹性远程', '年度设备预算', '不做无意义汇报'],
      price: { currency: '¥', value: '', unit: '', was: '' },
      cta: '投递简历',
      date: '',
      footer: 'hr@example.com',
    },
  },
]

export function findPresetById(id: string): ComboPreset | undefined {
  return PRESETS.find((p) => p.id === id)
}
