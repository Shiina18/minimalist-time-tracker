/**
 * 统计页「分享长图」：按页面当前视图（周度/月度/年度）生成一张与页面观感一致的长图。
 *
 * 原则：只复刻页面本身的内容与样式（同一套设计 token、区块顺序、格式化函数），
 * 不添加页面没有的标题、署名或装饰；控件类元素（日期输入、翻月按钮、底部导航）不出现在图里。
 *
 * 实现为纯 Canvas 2D 绘制：不引入 html2canvas / SVG foreignObject 依赖，
 * 规避移动端 WebView 对 grid / container query / cqw 等布局的渲染差异。
 * 画布按 2x 输出（750px 宽），绘制坐标全部使用页面 CSS 像素（375 逻辑宽），经 ctx.scale 放大。
 */

// 与 main.css 的 :root 保持一致
const T = {
  bg: '#f3ede2',
  surface: '#fffdf8',
  border: '#ddd2c1',
  text: '#2f2619',
  muted: '#786d5f',
  accent: '#b24a2d',
  accentRgb: '178, 74, 45',
  yearHeat0: 'rgba(0, 0, 0, 0.04)',
  tick: '#666', // Chart.js 未设 ticks.color 时的默认文字色
}

const FONT_STACK =
  'system-ui, -apple-system, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", "Helvetica Neue", Arial, sans-serif'

const SCALE = 2 // 输出 750px 宽（2x），代码里全部用 375 逻辑宽的 CSS 像素
const W = 375 // .main 在 ≤480px 时的内容宽度基准（375 屏 - 左右 1rem）
const PAD = 16
const INNER = W - PAD * 2 // 343
const MAX_H = 6000 // 逻辑像素高度上限（750×12000 设备像素，低于 iOS 16.7M px 画布上限）

// 热力档位与页面 heatClass / heat-* 完全一致
function heatLevel(ms) {
  if (ms <= 0) return 0
  const min = ms / 60000
  if (min < 30) return 1
  if (min < 60) return 2
  if (min < 120) return 3
  return 4
}

function monthHeatColor(level) {
  if (level === 0) return T.surface
  const alpha = [0, 0.18, 0.36, 0.62, 1][level]
  return alpha === 1 ? T.accent : `rgba(${T.accentRgb}, ${alpha})`
}

function yearHeatColor(level) {
  if (level === 0) return T.yearHeat0
  return monthHeatColor(level)
}

function font(size, weight = 400) {
  return `${weight} ${size}px ${FONT_STACK}`
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

function makeCtx() {
  const scratch = document.createElement('canvas')
  scratch.width = W * SCALE
  scratch.height = MAX_H * SCALE
  const ctx = scratch.getContext('2d')
  ctx.scale(SCALE, SCALE)
  ctx.textBaseline = 'top'
  ctx.fillStyle = T.bg
  ctx.fillRect(0, 0, W, MAX_H)
  return { scratch, ctx }
}

/**
 * @param {object} payload 见 StatsView buildSharePayload
 * @returns {string} PNG data URL
 */
export function renderStatsShareImage(payload) {
  const { scratch, ctx } = makeCtx()
  let y = PAD

  const text = (str, x, ty, { size = 16, weight = 400, color = T.text, align = 'left', baseline = 'top' } = {}) => {
    ctx.font = font(size, weight)
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.textBaseline = baseline
    ctx.fillText(String(str), x, ty)
  }

  const measure = (str, size, weight = 400) => {
    ctx.font = font(size, weight)
    return ctx.measureText(String(str)).width
  }

  // 页面标题 + 三个视图 tab（active 为当前视图），与页面首屏一致
  text('统计', PAD, y, { size: 22.4, weight: 600 })
  y += 22.4 * 1.5 + 5.6

  const tabW = (INNER - 11.2) / 3
  const tabLabels = ['周度', '月度', '年度']
  tabLabels.forEach((label, i) => {
    const tx = PAD + i * (tabW + 5.6)
    const active = payload.tab === ['week', 'month', 'year'][i]
    roundRectPath(ctx, tx, y, tabW, 48, 14)
    ctx.fillStyle = active ? T.accent : T.surface
    ctx.fill()
    if (!active) {
      ctx.strokeStyle = T.border
      ctx.lineWidth = 1
      ctx.stroke()
    }
    text(label, tx + tabW / 2, y + 24, {
      size: 16,
      weight: active ? 600 : 400,
      color: active ? '#fff' : T.muted,
      align: 'center',
      baseline: 'middle',
    })
  })
  y += 48 + 12

  // 周期说明行（周：范围 + 粒度；月/年：居中标签，对应页面的 month/year header）
  if (payload.tab === 'week') {
    text(payload.periodLabel, PAD, y, { size: 16, color: T.muted })
    if (payload.granularity) {
      text(payload.granularity, PAD + INNER, y, { size: 16, color: T.muted, align: 'right' })
    }
    y += 16 * 1.35 + 12
  } else {
    text(payload.periodLabel, PAD + INNER / 2, y, { size: 16, color: T.muted, align: 'center' })
    y += 16 * 1.5 + 16
  }

  // 三个统计卡片（记录天数 / 平均每天|每周 / 总时长）
  const gap = 8 // ≤480px 时 .stats-row gap 0.5rem
  const cardW = (INNER - gap * 2) / 3
  const cardH = 12 + 24 * 1.5 + 12.8 * 1.5 + 12 + 2
  payload.stats.forEach((s, i) => {
    const sx = PAD + i * (cardW + gap)
    ctx.save()
    ctx.shadowColor = 'rgba(58, 36, 20, 0.06)'
    ctx.shadowBlur = 24
    ctx.shadowOffsetY = 8
    roundRectPath(ctx, sx, y, cardW, cardH, 14)
    ctx.fillStyle = T.surface
    ctx.fill()
    ctx.restore()
    ctx.strokeStyle = T.border
    ctx.lineWidth = 1
    ctx.stroke()
    text(s.value, sx + cardW / 2, y + 14, { size: 24, align: 'center' })
    text(s.label, sx + cardW / 2, y + 14 + 24 * 1.5 + 1, { size: 12.8, color: T.muted, align: 'center' })
  })
  y += cardH + 14.4

  if (payload.tab === 'week') {
    // 图例（色板 + 项目名，自动换行）
    const items = payload.week.legend
    if (items.length) {
      let lx = PAD
      items.forEach((item) => {
        const nameW = measure(item.name, 13.44)
        if (lx !== PAD && lx + 10 + 4.8 + nameW > PAD + INNER) {
          lx = PAD
          y += 13.44 * 1.5 + 5.6
        }
        roundRectPath(ctx, lx, y + 2, 10, 10, 2)
        ctx.fillStyle = item.color
        ctx.fill()
        text(item.name, lx + 14.8, y + 1, { size: 13.44, color: T.muted })
        lx += 14.8 + nameW + 11.2
      })
      y += 13.44 * 1.5 + 12
    }

    // 堆叠柱状图：与页面 Chart.js 配置对齐（无网格、柱内竖排白色分钟数、柱下总计、再下为日期）
    const buckets = payload.week.buckets
    const chartTop = y + 4 // .week-chart-wrapper padding-top 0.25rem
    const barAreaH = 162
    const baseline = chartTop + barAreaH
    const maxMin = Math.max(1, ...buckets.map((b) => b.totalMin))
    const slot = INNER / Math.max(1, buckets.length)
    const barW = slot * 0.72 // Chart.js 默认 categoryPercentage 0.8 × barPercentage 0.9
    buckets.forEach((b, bi) => {
      const cx = PAD + slot * bi + slot / 2
      let by = baseline
      b.segs.forEach((seg) => {
        const h = (seg.min / maxMin) * barAreaH
        if (h <= 0 || seg.min <= 0) return
        ctx.fillStyle = seg.color
        ctx.fillRect(cx - barW / 2, by - h, barW, h)
        const single = seg.min < 10
        if (h >= (single ? 6 : 10)) {
          // 柱内白色竖排数字，与 datalabels rotation:-90 一致
          ctx.save()
          ctx.translate(cx, by - h / 2)
          ctx.rotate(-Math.PI / 2)
          text(seg.min, 0, 0, { size: 11, weight: 700, color: '#fff', align: 'center', baseline: 'middle' })
          ctx.restore()
        }
        by -= h
      })
      if (b.totalMin > 0) {
        text(b.totalMin, cx, baseline + 3, { size: 11, color: T.muted, align: 'center' })
      }
      text(b.label, cx, baseline + 17, { size: 12, color: T.tick, align: 'center' })
    })
    y = chartTop + 210 // .week-chart-wrapper 高度

    // 各项目总时长（卡片行 + 项目色进度条）
    if (payload.week.projects.length) {
      y += 20
      ctx.strokeStyle = T.border
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(PAD, y)
      ctx.lineTo(PAD + INNER, y)
      ctx.stroke()
      y += 16
      text('各项目总时长', PAD, y, { size: 16, weight: 600 })
      y += 16 * 1.5 + 8
      payload.week.projects.forEach((p) => {
        roundRectPath(ctx, PAD, y, INNER, 8.8 * 2 + 24 + 4.8 + 8 + 2, 10)
        ctx.fillStyle = T.surface
        ctx.fill()
        ctx.strokeStyle = T.border
        ctx.stroke()
        const infoX = PAD + 9.6
        const infoW = INNER - 19.2
        text(p.name, infoX, y + 8.8 + 3, { size: 16, weight: 500 })
        if (p.percent != null) {
          // 页面顺序为「时长 百分比」，百分比靠右
          const pctW = measure(`${p.percent}%`, 16)
          text(`${p.percent}%`, infoX + infoW, y + 8.8 + 3, { size: 16, color: T.muted, align: 'right' })
          text(p.duration, infoX + infoW - pctW - 8, y + 8.8 + 3, { size: 16, color: T.muted, align: 'right' })
        } else {
          text(p.duration, infoX + infoW, y + 8.8 + 3, { size: 16, color: T.muted, align: 'right' })
        }
        const barY = y + 8.8 + 24 + 4.8
        roundRectPath(ctx, infoX, barY, infoW, 8, 4)
        ctx.fillStyle = T.surface
        ctx.fill()
        if (p.ratio > 0) {
          roundRectPath(ctx, infoX, barY, Math.max(4, infoW * Math.min(1, p.ratio)), 8, 4)
          ctx.fillStyle = p.color
          ctx.fill()
        }
        y += 8.8 * 2 + 24 + 4.8 + 8 + 2 + 8.8
      })
      y += 4.8
    }

    // 备注
    if (payload.week.notes.length) {
      y += 20
      ctx.strokeStyle = T.border
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(PAD, y)
      ctx.lineTo(PAD + INNER, y)
      ctx.stroke()
      y += 16
      text('备注', PAD, y, { size: 16, weight: 600 })
      y += 16 * 1.5 + 8
      payload.week.notes.forEach((n) => {
        text(n.date, PAD, y, { size: 12.8, color: T.muted })
        y += 12.8 * 1.5 + 4
        // 与页面 white-space: pre-wrap 一致：按 \n 分段逐字换行
        for (const para of String(n.note ?? '').split(/\r?\n/)) {
          let line = ''
          for (const ch of para) {
            if (line && measure(line + ch, 16) > INNER) {
              text(line, PAD, y, { size: 16 })
              y += 24
              line = ch
            } else {
              line += ch
            }
          }
          text(line, PAD, y, { size: 16 })
          y += 24
        }
        y += 8
      })
    }
  } else if (payload.tab === 'month') {
    // 月历热力图：表头 + 7 列格子，格内日期 + 短时长
    const cols = 7
    const g = 4
    const cell = (INNER - g * (cols - 1)) / cols
    payload.month.weekdays.forEach((wd, i) => {
      text(wd, PAD + i * (cell + g) + cell / 2, y + 4, { size: 12.8, color: T.muted, align: 'center' })
    })
    y += 24
    payload.month.cells.forEach((c, i) => {
      const cx = PAD + (i % cols) * (cell + g)
      const cy = y + Math.floor(i / cols) * (cell + g)
      if (c.empty) return
      const level = heatLevel(c.ms)
      roundRectPath(ctx, cx, cy, cell, cell, 6)
      ctx.fillStyle = monthHeatColor(level)
      ctx.fill()
      // 页面 .calendar-day 各档位边框均为 --border（heat-4 只改背景，与年度热力图不同）
      ctx.strokeStyle = T.border
      ctx.stroke()
      const hasDur = c.ms > 0
      const dayCy = cy + cell / 2 - (hasDur ? 9 : 0)
      text(c.day, cx + cell / 2, dayCy, { size: 12.8, weight: 600, align: 'center', baseline: 'middle' })
      if (hasDur) {
        text(c.duration, cx + cell / 2, cy + cell / 2 + 10, { size: 12.8, color: T.muted, align: 'center', baseline: 'middle' })
      }
    })
    y += Math.ceil(payload.month.cells.length / cols) * (cell + g)

    // 按项目（页面为普通行 + accent 进度条）
    if (payload.month.projects.length) {
      y += 24
      text('按项目', PAD, y, { size: 16, weight: 600 })
      y += 16 * 1.5 + 8
      payload.month.projects.forEach((p) => {
        text(p.name, PAD, y, { size: 16, weight: 500 })
        text(p.duration, PAD + INNER, y, { size: 16, color: T.muted, align: 'right' })
        y += 16 * 1.5 + 4
        roundRectPath(ctx, PAD, y, INNER, 8, 4)
        ctx.fillStyle = T.surface
        ctx.fill()
        if (p.ratio > 0) {
          roundRectPath(ctx, PAD, y, Math.max(4, INNER * Math.min(1, p.ratio)), 8, 4)
          ctx.fillStyle = T.accent
          ctx.fill()
        }
        y += 8 + 12
      })
    } else {
      y += 16
      text('暂无项目分布', PAD, y, { size: 16, color: T.muted })
      y += 24
    }
  } else {
    // 年度热力图：12 行 × 31 列，左侧月份标签
    const labelW = 28
    const rowGap = 4
    const g = 2
    const cell = (INNER - labelW - 8 - g * 30) / 31
    payload.year.rows.forEach((row) => {
      const cy = y
      text(`${row.month} 月`, PAD + labelW, cy + cell / 2, {
        size: 10.4,
        color: T.muted,
        align: 'right',
        baseline: 'middle',
      })
      row.days.forEach((dayCell, di) => {
        if (dayCell.empty) return
        const level = heatLevel(dayCell.ms)
        const cx = PAD + labelW + 8 + di * (cell + g)
        roundRectPath(ctx, cx, cy, cell, cell, 2)
        ctx.fillStyle = yearHeatColor(level)
        ctx.fill()
        ctx.strokeStyle = level === 4 ? T.accent : T.border
        ctx.stroke()
      })
      y += cell + rowGap
    })
  }

  const outH = Math.min(MAX_H, Math.ceil(y + PAD))
  const out = document.createElement('canvas')
  out.width = W * SCALE
  out.height = outH * SCALE
  out.getContext('2d').drawImage(scratch, 0, 0, W * SCALE, outH * SCALE, 0, 0, W * SCALE, outH * SCALE)
  return out.toDataURL('image/png')
}
