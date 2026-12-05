<template>
  <div class="stats">
    <div class="page-header">
      <h1 class="page-title">统计</h1>
      <button
        type="button"
        class="share-btn"
        :disabled="shareBusy"
        @click="onShare"
      >
        {{ shareBusy ? '生成中…' : '分享' }}
      </button>
    </div>
    <div class="stats-tabs">
      <button
        type="button"
        class="tab"
        :class="{ active: tab === 'week' }"
        @click="tab = 'week'"
      >
        周度
      </button>
      <button
        type="button"
        class="tab"
        :class="{ active: tab === 'month' }"
        @click="tab = 'month'"
      >
        月度
      </button>
      <button
        type="button"
        class="tab"
        :class="{ active: tab === 'year' }"
        @click="tab = 'year'"
      >
        年度
      </button>
    </div>

    <template v-if="tab === 'week'">
      <div class="week-range">
        <label class="range-label">
          <span class="range-label-text">开始日期</span>
          <input
            v-model="weekStartStr"
            type="date"
            class="range-input"
            :max="todayStr"
          />
        </label>
        <label class="range-label">
          <span class="range-label-text">结束日期</span>
          <input
            v-model="weekEndStr"
            type="date"
            class="range-input"
            :max="todayStr"
          />
        </label>
      </div>
      <div class="week-meta-row">
        <p class="week-label">{{ weekRangeLabel }}</p>
        <span class="week-granularity-badge">{{ weekGranularityLabel }}</span>
      </div>
      <div class="stats-row">
        <div class="stat-item">
          <span class="stat-value">{{ weekRecordDays }}</span>
          <span class="stat-label"> 记录天数</span>
        </div>
        <div class="stat-item">
          <span class="stat-value">{{ formatDurationShort(weekAvgPerDayMs) }}</span>
          <span class="stat-label"> 平均每天</span>
        </div>
        <div class="stat-item stat-item-total">
          <span class="stat-value">{{ formatDurationShort(weekTotalMs) }}</span>
          <span class="stat-label"> 总时长</span>
        </div>
      </div>
      <section class="week-chart-section heatmap-section">
        <div v-if="weekChartLegendItems.length > 0" class="week-chart-legend">
          <span
            v-for="item in weekChartLegendItems"
            :key="item.projectId"
            class="week-legend-item"
          >
            <span
              class="week-legend-swatch"
              :style="{ background: item.color }"
            />
            <span class="week-legend-name">{{ item.name }}</span>
          </span>
        </div>
        <div ref="weekChartWrapperRef" class="week-chart-wrapper">
          <Bar
            ref="weekBarChartRef"
            :data="weekChartData"
            :options="weekChartOptions"
            :plugins="weekChartPlugins"
          />
        </div>
        <div v-if="weekProjectTotals.length > 0" class="week-project-totals">
          <h2 class="section-title">各项目总时长</h2>
          <div class="week-project-bars">
            <div
              v-for="item in weekProjectTotalsWithPercent"
              :key="item.projectId"
              class="week-project-row"
            >
              <div class="week-project-info">
                <span class="week-project-name">{{ item.name }}</span>
                <span class="week-project-meta">
                  <span class="week-project-duration">{{ formatDuration(item.ms) }}</span>
                  <span v-if="item.percent != null" class="week-project-percent">{{ item.percent }}%</span>
                </span>
              </div>
              <div class="week-project-bar-wrap">
                <div
                  class="week-project-bar"
                  :style="{
                    width: weekTotalMs ? (item.ms / weekTotalMs) * 100 + '%' : 0,
                    background: weekProjectColors[weekProjectColorIndex(item.projectId)] ?? weekProjectColors[0],
                  }"
                />
              </div>
            </div>
          </div>
        </div>
        <div v-if="weekNotesEntries.length > 0" class="week-notes">
          <h2 class="section-title">备注</h2>
          <div class="week-notes-list">
            <template v-for="entry in weekNotesEntries" :key="entry.sessionId">
              <div class="week-notes-date">{{ entry.date }}</div>
              <div class="week-notes-text">{{ entry.note }}</div>
            </template>
          </div>
        </div>
      </section>
    </template>

    <template v-else-if="tab === 'month'">
      <div class="month-header">
        <button
          type="button"
          class="nav-btn"
          :disabled="!canPrevMonth"
          :aria-disabled="!canPrevMonth"
          @click="goPrevMonth"
        >
          上一月
        </button>
        <p class="month-label">{{ monthLabel }}</p>
        <button
          type="button"
          class="nav-btn"
          :disabled="!canNextMonth"
          :aria-disabled="!canNextMonth"
          @click="goNextMonth"
        >
          下一月
        </button>
      </div>
      <div class="stats-row">
        <div class="stat-item">
          <span class="stat-value">{{ recordDays }}</span>
          <span class="stat-label"> 记录天数</span>
        </div>
        <div class="stat-item">
          <span class="stat-value">{{ formatDurationShort(monthAvgPerDayMs) }}</span>
          <span class="stat-label"> 平均每天</span>
        </div>
        <div class="stat-item stat-item-total">
          <span class="stat-value">{{ formatDurationShort(totalMs) }}</span>
          <span class="stat-label"> 总时长</span>
        </div>
      </div>
      <section class="month-heatmap heatmap-section">
        <div class="calendar-grid">
          <div v-for="w in weekdays" :key="w" class="calendar-cell calendar-head">{{ w }}</div>
          <template v-for="(cell, i) in monthCalendarCells" :key="i">
            <div
              v-if="cell.empty"
              class="calendar-cell calendar-empty"
            />
            <div
              v-else
              class="calendar-cell calendar-day"
              :class="heatClass(cell.ms)"
            >
              <span class="cell-day">{{ cell.day }}</span>
              <span v-if="cell.ms > 0" class="cell-duration">{{ formatDurationShort(cell.ms) }}</span>
            </div>
          </template>
        </div>
      </section>
      <section v-if="byProject.length > 0" class="by-project">
        <h2 class="section-title">按项目</h2>
        <div class="project-bars">
          <div
            v-for="item in byProject"
            :key="item.projectId"
            class="project-row"
          >
            <div class="project-info">
              <span class="project-name">{{ item.name }}</span>
              <span class="project-duration">{{ formatDuration(item.ms) }}</span>
            </div>
            <div class="project-bar-wrap">
              <div
                class="project-bar"
                :style="{ width: totalMs ? (item.ms / totalMs) * 100 + '%' : 0 }"
              />
            </div>
          </div>
        </div>
      </section>
      <p v-else class="empty">暂无项目分布</p>
    </template>

    <template v-else>
      <div class="year-header year-header-nav">
        <button
          type="button"
          class="nav-btn"
          :disabled="!canPrevYear"
          :aria-disabled="!canPrevYear"
          @click="goPrevYear"
        >
          上一年
        </button>
        <p class="year-label">{{ selectedYear }} 年</p>
        <button
          type="button"
          class="nav-btn"
          :disabled="!canNextYear"
          :aria-disabled="!canNextYear"
          @click="goNextYear"
        >
          下一年
        </button>
      </div>
      <div class="stats-row year-stats-row">
        <div class="stat-item">
          <span class="stat-value">{{ yearRecordDays }}</span>
          <span class="stat-label"> 记录天数</span>
        </div>
        <div class="stat-item">
          <span class="stat-value">{{ formatDurationShort(yearAvgPerWeekMs) }}</span>
          <span class="stat-label"> 平均每周</span>
        </div>
        <div class="stat-item stat-item-total">
          <span class="stat-value">{{ formatDurationShort(yearTotalMs) }}</span>
          <span class="stat-label"> 总时长</span>
        </div>
      </div>
      <section class="year-heatmap heatmap-section">
        <div class="year-grid">
          <div v-for="row in yearRows" :key="row.month" class="year-row">
            <span class="year-month-label">{{ row.month }} 月</span>
            <div class="year-days">
              <div
                v-for="(cell, di) in row.days"
                :key="di"
                class="year-cell"
                :class="[heatClass(cell.ms), { empty: cell.empty }]"
              />
            </div>
          </div>
        </div>
      </section>
    </template>

    <!-- 系统分享不可用时的兜底：预览长图，可长按保存或直接下载 -->
    <div v-if="shareImage" class="modal-overlay" @click.self="closeShare">
      <div class="share-modal">
        <div class="share-preview-wrap">
          <img :src="shareImage" class="share-preview" alt="统计长图" />
        </div>
        <div class="share-modal-actions">
          <button type="button" class="share-action-ghost" @click="closeShare">关闭</button>
          <button type="button" class="share-action-primary" @click="downloadShareImage">保存图片</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { Bar } from 'vue-chartjs'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js'
import ChartDataLabels from 'chartjs-plugin-datalabels'
import { getAllSessions, getSegmentsGroupedBySession, getAllProjects } from '../db/index.js'
import { formatDate, formatDuration, formatDurationShort, formatDurationMinutes } from '../utils/format.js'
import {
  aggregateMsByDayFromSegments,
  aggregateMsByDayAndProjectFromSegments,
  getMonthBounds,
  getYearBounds,
  getLast7DaysBounds,
  getRangeBounds,
} from '../utils/stats.js'
import { toDateInputValue } from '../utils/datetime.js'
import { renderStatsShareImage } from '../utils/shareImage.js'

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, ChartDataLabels)

const weekDailyTotalsPlugin = {
  id: 'weekDailyTotals',
  afterDraw(chart) {
    const opts = chart.options?.plugins?.weekDailyTotals
    if (!opts?.totals?.length) return
    const { ctx } = chart
    const xScale = chart.scales.x
    const y = chart.chartArea.bottom + 3
    const color = opts.color || '#888'
    const font = '11px sans-serif'
    ctx.save()
    ctx.fillStyle = color
    ctx.font = font
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    opts.totals.forEach((total, index) => {
      if (total <= 0) return
      const x = xScale.getPixelForValue(index)
      ctx.fillText(String(total), x, y)
    })
    ctx.restore()
  },
}

const weekChartPlugins = [ChartDataLabels, weekDailyTotalsPlugin]

const weekdays = ['一', '二', '三', '四', '五', '六', '日']

const tab = ref('week')

const weekStartStr = ref('')
const weekEndStr = ref('')

const selectedYear = ref(new Date().getFullYear())
const selectedMonth = ref(new Date().getMonth())

const sessions = ref([])
const projects = ref([])
const sessionSegments = ref(new Map())

const now = computed(() => new Date())
const currentYear = computed(() => now.value.getFullYear())
const currentMonth = computed(() => now.value.getMonth())

const todayStr = computed(() => toDateInputValue(Date.now()))

const chartMutedColor = ref('')

const weekChartWrapperRef = ref(null)
const weekBarChartRef = ref(null)
let weekChartResizeObserver = null
let weekChartDelayedResizeTimer = null
/** 首屏 flex/WebView 布局未稳定时 clientWidth 可能长期为 0，仅靠 ResizeObserver 不可靠 */
let weekChartLayoutRafId = null
let weekChartLayoutAttempts = 0
const WEEK_CHART_LAYOUT_MAX_FRAMES = 90

function cancelWeekChartLayoutRetry() {
  if (weekChartLayoutRafId != null) {
    cancelAnimationFrame(weekChartLayoutRafId)
    weekChartLayoutRafId = null
  }
  weekChartLayoutAttempts = 0
}

function resizeWeekChart() {
  const wrap = weekChartWrapperRef.value
  // 在宽度为 0 时调用 Chart.resize 会把画布锁在极小尺寸，且之后未必再触发 Observer
  if (wrap && wrap.clientWidth === 0) return
  let chart = weekBarChartRef.value?.chart
  if (!chart && wrap) {
    const canvas = wrap.querySelector('canvas')
    if (canvas) chart = ChartJS.getChart(canvas)
  }
  chart?.resize()
}

function runWeekChartLayoutRetries() {
  cancelWeekChartLayoutRetry()
  const step = () => {
    weekChartLayoutRafId = null
    if (tab.value !== 'week') return
    const wrap = weekChartWrapperRef.value
    if (!wrap) return
    resizeWeekChart()
    if (wrap.clientWidth > 0) return
    if (weekChartLayoutAttempts >= WEEK_CHART_LAYOUT_MAX_FRAMES) return
    weekChartLayoutAttempts += 1
    weekChartLayoutRafId = requestAnimationFrame(step)
  }
  weekChartLayoutRafId = requestAnimationFrame(step)
}

function scheduleWeekChartResize() {
  nextTick(() => {
    requestAnimationFrame(() => {
      resizeWeekChart()
      requestAnimationFrame(() => {
        resizeWeekChart()
        runWeekChartLayoutRetries()
      })
    })
  })
  // 移动端常见：首帧 / 异步布局后容器宽度仍为 0，ResizeObserver 不一定再次触发；短延迟补一次 resize。
  if (weekChartDelayedResizeTimer != null) clearTimeout(weekChartDelayedResizeTimer)
  weekChartDelayedResizeTimer = setTimeout(() => {
    weekChartDelayedResizeTimer = null
    resizeWeekChart()
    runWeekChartLayoutRetries()
  }, 280)
}

function handleChartVisibility() {
  if (document.visibilityState !== 'visible') return
  scheduleWeekChartResize()
}

function handleChartPageShow() {
  scheduleWeekChartResize()
}

function handleVisualViewportResize() {
  scheduleWeekChartResize()
}

const weekBounds = computed(() => {
  const s = weekStartStr.value
  const e = weekEndStr.value
  if (s && e && s <= e) {
    return getRangeBounds(s, e)
  }
  return getLast7DaysBounds()
})

const dailyByWeek = computed(() => {
  const { start, end } = weekBounds.value
  return aggregateMsByDayFromSegments(
    sessions.value,
    sessionSegments.value,
    start,
    end,
    Date.now(),
  )
})

const weekRecordDays = computed(() =>
  Object.values(dailyByWeek.value).filter((ms) => ms > 0).length,
)
const weekTotalMs = computed(() =>
  Object.values(dailyByWeek.value).reduce((a, b) => a + b, 0),
)

const weekRangeDays = computed(() => weekDayCells.value.length)

const weekAvgPerDayMs = computed(() => {
  const n = weekRangeDays.value
  return n > 0 ? Math.round(weekTotalMs.value / n) : 0
})

const projectNameById = computed(() => new Map(projects.value.map((p) => [p.id, p.name])))

function aggregateByProjectInRange(rangeStart, rangeEnd, nowTs) {
  const names = projectNameById.value
  const map = new Map()
  const add = (id, name, ms) => {
    if (!map.has(id)) map.set(id, { projectId: id, name, ms: 0 })
    map.get(id).ms += ms
  }
  for (const s of sessions.value) {
    const segments = sessionSegments.value.get(s.id) ?? []
    for (const seg of segments) {
      if (seg.projectId && names.has(seg.projectId)) {
        const segStart = Math.max(seg.startAt, rangeStart)
        const segEnd =
          seg.endAt != null
            ? Math.min(seg.endAt, rangeEnd)
            : Math.min(rangeEnd, nowTs)
        if (segEnd > segStart) {
          add(seg.projectId, names.get(seg.projectId) ?? seg.projectId, segEnd - segStart)
        }
      }
    }
  }
  return [...map.values()].sort((a, b) => b.ms - a.ms)
}

/**
 * 周堆叠柱「定性」配色：参考 Kelly / Okabe–Ito / Tol 等常用思路（类别无序、优先互斥而非色相均匀环），
 * 深色主题下整体提亮以便与白字标签对比；绿/青/蓝只保留一支以免连成一片。
 * 实务建议：系列仍多时配合柱内数字减依赖图例；可用 rgblind.com 等做 CVD 模拟抽检。
 */
const weekProjectColors = [
  'rgba(217, 148, 35, 0.94)', // 金黄（略压亮度，白字可读）
  'rgba(108, 148, 235, 0.93)', // 钴蓝 #00538A+
  'rgba(255, 122, 51, 0.93)', // 橙 #FF6800+
  'rgba(72, 212, 163, 0.93)', // 翡翠绿（唯一偏绿主色，与青蓝拉开）
  'rgba(232, 72, 98, 0.93)', // 红 #C10020+
  'rgba(94, 223, 246, 0.93)', // 亮青（与钴蓝错开：偏绿 vs 偏紫）
  'rgba(196, 132, 246, 0.93)', // 紫 #803E75+
  'rgba(191, 154, 96, 0.93)', // 驼色（略压亮度）
  'rgba(255, 138, 178, 0.93)', // 粉红 #F6768E+
  'rgba(161, 106, 76, 0.93)', // 深棕（暖色但与橙、驼色层级不同）
  'rgba(164, 138, 235, 0.93)', // 紫罗兰 #53377A+
  'rgba(218, 72, 168, 0.93)', // 洋红（与紫/粉红拉开）
  'rgba(163, 163, 163, 0.92)', // 灰（其他）
]

/** 柱内最多显示的项目数，其余合并为「其他」；增大可减少归入「其他」的项目 */
const WEEK_CHART_TOP_N = 12
const WEEK_CHART_MAX_BARS = 14

const weekDayCells = computed(() => {
  const { start, end } = weekBounds.value
  const daily = dailyByWeek.value
  const nowTs = Date.now()
  const dayMs = 24 * 60 * 60 * 1000
  // 一次按 segment 分摊出「天 × 项目」，替代旧的逐天全量扫描
  const msByDayProject = aggregateMsByDayAndProjectFromSegments(
    sessions.value,
    sessionSegments.value,
    projectNameById.value,
    start,
    end,
    nowTs,
  )
  const cells = []
  for (let t = start; t <= end; t += dayMs) {
    const d = new Date(t)
    const key = dateKey(d.getFullYear(), d.getMonth(), d.getDate())
    const dayMap = msByDayProject.get(key)
    let byProject = []
    if (dayMap) {
      byProject = [...dayMap.entries()]
        .map(([projectId, ms]) => ({
          projectId,
          name: projectNameById.value.get(projectId) ?? projectId,
          ms,
        }))
        .sort((a, b) => b.ms - a.ms)
    }
    const ms = daily[key] ?? 0
    const sumByProject = byProject.reduce((a, p) => a + p.ms, 0)
    if (ms > sumByProject && ms > 0) {
      byProject = [...byProject, { projectId: '__uncategorized', name: '未归类', ms: ms - sumByProject }]
    }
    const label = `${d.getMonth() + 1} 月 ${d.getDate()} 日`
    cells.push({ key, label, ms, byProject })
  }
  return cells
})

const weekProjectOrder = computed(() => {
  const order = []
  const seen = new Set()
  for (const cell of weekDayCells.value) {
    for (const p of cell.byProject) {
      if (!seen.has(p.projectId)) {
        seen.add(p.projectId)
        order.push(p.projectId)
      }
    }
  }
  return order
})

function weekProjectColorIndex(projectId) {
  const idx = weekProjectOrder.value.indexOf(projectId)
  return idx >= 0 ? idx % weekProjectColors.length : 0
}

/** 柱状图内 segment 颜色：与 weekChartLegendItems 顺序一致 */
function weekChartColorIndex(projectId) {
  const idx = weekChartLegendItems.value.findIndex((item) => item.projectId === projectId)
  return idx >= 0 ? idx % weekProjectColors.length : 0
}

function formatShortDateLabel(dateKeyText) {
  const [year, month, day] = dateKeyText.split('-').map(Number)
  if (!year || !month || !day) return dateKeyText
  return `${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}`
}

function formatLongDateLabel(dateKeyText) {
  const [year, month, day] = dateKeyText.split('-').map(Number)
  if (!year || !month || !day) return dateKeyText
  return `${year} 年 ${month} 月 ${day} 日`
}

function aggregateByProject(items) {
  const map = new Map()
  for (const item of items) {
    const cur = map.get(item.projectId)
    map.set(item.projectId, {
      projectId: item.projectId,
      name: item.name,
      ms: (cur?.ms ?? 0) + item.ms,
    })
  }
  return [...map.values()].sort((a, b) => b.ms - a.ms)
}

const weekGroupSize = computed(() => {
  const totalDays = weekDayCells.value.length
  if (totalDays <= 0) return 1
  return Math.max(1, Math.ceil(totalDays / WEEK_CHART_MAX_BARS))
})

const weekGranularityLabel = computed(() => {
  if (weekGroupSize.value <= 1) return '日视图'
  return `${weekGroupSize.value} 天汇总`
})

const weekGroupedBuckets = computed(() => {
  const days = weekDayCells.value
  const size = weekGroupSize.value
  if (!days.length) return []
  const buckets = []
  for (let i = 0; i < days.length; i += size) {
    const groupDays = days.slice(i, i + size)
    const firstDay = groupDays[0]
    const lastDay = groupDays[groupDays.length - 1]
    const ms = groupDays.reduce((sum, day) => sum + day.ms, 0)
    const byProject = aggregateByProject(groupDays.flatMap((day) => day.byProject))
    buckets.push({
      key: firstDay.key,
      label: formatShortDateLabel(firstDay.key),
      startKey: firstDay.key,
      endKey: lastDay.key,
      days: groupDays,
      rangeDays: groupDays.length,
      ms,
      byProject,
    })
  }
  return buckets
})

const weekLegendItems = computed(() => {
  return weekProjectOrder.value.map((projectId) => {
    const cell = weekDayCells.value.find((c) =>
      c.byProject.some((p) => p.projectId === projectId),
    )
    const p = cell?.byProject.find((x) => x.projectId === projectId)
    return {
      projectId,
      name: p?.name ?? projectId,
      color: weekProjectColors[weekProjectColorIndex(projectId)] ?? weekProjectColors[0],
    }
  })
})

const weekProjectTotals = computed(() => {
  const map = new Map()
  for (const cell of weekDayCells.value) {
    for (const p of cell.byProject) {
      const cur = map.get(p.projectId)
      const name = cur?.name ?? p.name
      map.set(p.projectId, { projectId: p.projectId, name, ms: (cur?.ms ?? 0) + p.ms })
    }
  }
  return [...map.values()].sort((a, b) => b.ms - a.ms)
})

/** 周内按总时长排序的 Top N 项目 id，柱状图与图例只显示这些 + 其他 */
const weekTopProjectIds = computed(() =>
  weekProjectTotals.value.slice(0, WEEK_CHART_TOP_N).map((p) => p.projectId),
)

/** 柱状图图例：Top N + 其他（仅当本周有「其他」时显示） */
const weekChartLegendItems = computed(() => {
  const top = weekTopProjectIds.value.map((id) => {
    const t = weekProjectTotals.value.find((p) => p.projectId === id)
    return {
      projectId: id,
      name: t?.name ?? id,
      color: weekProjectColors[weekProjectColorIndex(id)] ?? weekProjectColors[0],
    }
  })
  const hasOther = weekDayCells.value.some((day) => {
    const topMs = weekTopProjectIds.value.reduce(
      (sum, id) => sum + (day.byProject.find((p) => p.projectId === id)?.ms ?? 0),
      0,
    )
    return day.ms > topMs
  })
  if (!hasOther) return top
  return   [
    ...top,
    { projectId: '__other', name: '其他', color: weekProjectColors[weekProjectColors.length - 1] },
  ]
})

/** 单日柱内显示的 segment：Top N（按周总时长顺序，仅含当日有时长的）+ 其他。保证每柱最多 N+1 段。 */
function weekChartSegments(day) {
  const topIds = weekTopProjectIds.value
  const segments = topIds
    .map((id) => day.byProject.find((p) => p.projectId === id))
    .filter((p) => p && p.ms > 0)
  const topMs = segments.reduce((a, p) => a + p.ms, 0)
  const otherMs = day.ms - topMs
  if (otherMs > 0) {
    segments.push({ projectId: '__other', name: '其他', ms: otherMs })
  }
  return segments
}

/** Chart.js 周柱状图数据：堆叠柱，单位为分钟 */
const weekChartData = computed(() => ({
  labels: weekGroupedBuckets.value.map((d) => d.label),
  datasets: weekChartLegendItems.value.map((item) => ({
    label: item.name,
    data: weekGroupedBuckets.value.map((day) => {
      const seg = weekChartSegments(day).find((p) => p.projectId === item.projectId)
      return seg ? Math.round(seg.ms / 60000) : 0
    }),
    backgroundColor: item.color,
    stack: 'week',
  })),
}))

const weekChartOptions = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  animation: false,
  layout: {
    padding: { bottom: 28 },
  },
  plugins: {
    legend: { display: false },
    weekDailyTotals: {
      totals: weekGroupedBuckets.value.map((d) => Math.round(d.ms / 60000)),
      color: chartMutedColor.value || '#888',
    },
    datalabels: {
      color: '#fff',
      font: { size: 11, weight: 'bold' },
      anchor: 'center',
      align: 'center',
      rotation: -90,
      display(ctx) {
        const meta = ctx.chart.getDatasetMeta(ctx.datasetIndex)
        const el = meta.data[ctx.dataIndex]
        const h = el.height
        const value = Number(ctx.dataset.data[ctx.dataIndex])
        if (!value) return false
        const isSingleDigit = value > 0 && value < 10
        if (isSingleDigit) return h >= 6
        return h >= 10
      },
      formatter: (value) => String(value),
    },
  },
  scales: {
    x: {
      stacked: true,
      ticks: { padding: 8 },
      grid: { display: false, drawBorder: false },
      border: { display: false },
    },
    y: {
      stacked: true,
      ticks: { display: false },
      grid: { display: false },
      border: { display: false },
    },
  },
  tooltip: {
    intersect: false,
    mode: 'index',
    callbacks: {
      title: (items) => {
        const index = items?.[0]?.dataIndex ?? -1
        const bucket = weekGroupedBuckets.value[index]
        if (!bucket) return ''
        if (bucket.startKey === bucket.endKey) {
          return formatLongDateLabel(bucket.startKey)
        }
        return `${formatLongDateLabel(bucket.startKey)} - ${formatLongDateLabel(bucket.endKey)}`
      },
      label: (ctx) => formatDurationMinutes(ctx.raw * 60000) + ' ' + ctx.dataset.label,
      footer: (items) => {
        const index = items?.[0]?.dataIndex ?? -1
        const bucket = weekGroupedBuckets.value[index]
        if (!bucket) return ''
        const avg = bucket.rangeDays > 0 ? Math.round(bucket.ms / bucket.rangeDays) : 0
        return `总计 ${formatDuration(bucket.ms)} · 日均 ${formatDurationShort(avg)}`
      },
    },
  },
}))

const weekProjectTotalsWithPercent = computed(() => {
  const total = weekTotalMs.value
  return weekProjectTotals.value.map((item) => ({
    ...item,
    percent: total > 0 ? Math.round((item.ms / total) * 100) : null,
  }))
})

/** 周范围内有备注的 session，按 startAt 时间顺序 */
const weekNotesEntries = computed(() => {
  const { start, end } = weekBounds.value
  return sessions.value
    .filter((s) => s.startAt >= start && s.startAt <= end && (s.note?.trim() ?? '').length > 0)
    .sort((a, b) => a.startAt - b.startAt)
    .map((s) => ({ sessionId: s.id, date: formatDate(s.startAt), note: (s.note ?? '').trim() }))
})

const weekRangeLabel = computed(() => {
  const { start, end } = weekBounds.value
  const a = new Date(start)
  const b = new Date(end)
  return `${a.getFullYear()} 年 ${a.getMonth() + 1} 月 ${a.getDate()} 日 — ${b.getMonth() + 1} 月 ${b.getDate()} 日`
})

// --- 分享长图 ---
const shareBusy = ref(false)
const shareImage = ref('')

/** 组装当前视图的长图数据；时长文案一律走页面在用的格式化函数，不另造格式 */
function buildSharePayload() {
  const tabLabel = { week: '周度', month: '月度', year: '年度' }[tab.value]
  const base = { tab: tab.value, tabLabel, periodLabel: '' }

  if (tab.value === 'week') {
    base.periodLabel = weekRangeLabel.value
    base.granularity = weekGranularityLabel.value
    base.stats = [
      { value: String(weekRecordDays.value), label: '记录天数' },
      { value: formatDurationShort(weekAvgPerDayMs.value), label: '平均每天' },
      { value: formatDurationShort(weekTotalMs.value), label: '总时长' },
    ]
    base.week = {
      legend: weekChartLegendItems.value.map((item) => ({ name: item.name, color: item.color })),
      buckets: weekGroupedBuckets.value.map((b) => {
        const segsByProject = new Map(
          weekChartSegments(b).map((s) => [s.projectId, Math.round(s.ms / 60000)]),
        )
        return {
          label: b.label,
          totalMin: Math.round(b.ms / 60000),
          // 与 Chart.js 数据集顺序一致：按图例顺序堆叠
          segs: weekChartLegendItems.value
            .map((item) => ({
              min: segsByProject.get(item.projectId) ?? 0,
              color: item.color,
            }))
            .filter((seg) => seg.min > 0),
        }
      }),
      projects: weekProjectTotalsWithPercent.value.map((p) => ({
        name: p.name,
        duration: formatDuration(p.ms),
        percent: p.percent,
        ratio: weekTotalMs.value ? p.ms / weekTotalMs.value : 0,
        color: weekProjectColors[weekProjectColorIndex(p.projectId)] ?? weekProjectColors[0],
      })),
      notes: weekNotesEntries.value,
    }
    return base
  }

  if (tab.value === 'month') {
    base.periodLabel = monthLabel.value
    base.stats = [
      { value: String(recordDays.value), label: '记录天数' },
      { value: formatDurationShort(monthAvgPerDayMs.value), label: '平均每天' },
      { value: formatDurationShort(totalMs.value), label: '总时长' },
    ]
    base.month = {
      weekdays,
      cells: monthCalendarCells.value.map((c) =>
        c.empty ? { empty: true } : { day: c.day, ms: c.ms || 0, duration: formatDurationShort(c.ms || 0) },
      ),
      projects: byProject.value.map((p) => ({
        name: p.name,
        duration: formatDuration(p.ms),
        ratio: totalMs.value ? p.ms / totalMs.value : 0,
      })),
    }
    return base
  }

  base.periodLabel = `${selectedYear.value} 年`
  base.stats = [
    { value: String(yearRecordDays.value), label: '记录天数' },
    { value: formatDurationShort(yearAvgPerWeekMs.value), label: '平均每周' },
    { value: formatDurationShort(yearTotalMs.value), label: '总时长' },
  ]
  base.year = {
    rows: yearRows.value.map((r) => ({
      month: r.month,
      days: r.days.map((d) => (d.empty ? { empty: true } : { ms: d.ms || 0 })),
    })),
  }
  return base
}

function dataUrlToFile(dataUrl, filename) {
  const [meta, encoded] = dataUrl.split(',')
  const mime = /data:(.*?);base64/.exec(meta)?.[1] || 'image/png'
  const binary = atob(encoded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return new File([bytes], filename, { type: mime })
}

async function onShare() {
  if (shareBusy.value) return
  shareBusy.value = true
  try {
    // 渲染为同步绘制；先让「生成中…」上屏再绘制
    await nextTick()
    const payload = buildSharePayload()
    const dataUrl = renderStatsShareImage(payload)
    const file = dataUrlToFile(dataUrl, `统计-${payload.tabLabel}-${toDateInputValue(Date.now())}.png`)
    // 优先系统分享（手机上的主要路径）；取消分享不视为错误
    if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] })
        return
      } catch (err) {
        if (err?.name === 'AbortError') return
        // 其他错误走下方预览兜底
      }
    }
    shareImage.value = dataUrl
  } catch (err) {
    console.error('生成分享图失败', err)
  } finally {
    shareBusy.value = false
  }
}

function closeShare() {
  shareImage.value = ''
}

function downloadShareImage() {
  if (!shareImage.value) return
  const a = document.createElement('a')
  a.href = shareImage.value
  a.download = `统计-${{ week: '周度', month: '月度', year: '年度' }[tab.value]}-${toDateInputValue(Date.now())}.png`
  document.body.appendChild(a)
  a.click()
  a.remove()
}

const monthBounds = computed(() =>
  getMonthBounds(selectedYear.value, selectedMonth.value),
)
const yearBounds = computed(() => {
  const y = selectedYear.value
  const endDay =
    y === currentYear.value
      ? now.value.getTime()
      : new Date(y, 11, 31, 23, 59, 59, 999).getTime()
  return getYearBounds(y, endDay)
})

const dailyByMonth = computed(() => {
  const { start, end } = monthBounds.value
  return aggregateMsByDayFromSegments(
    sessions.value,
    sessionSegments.value,
    start,
    end,
    Date.now(),
  )
})

const dailyByYear = computed(() => {
  const { start, end } = yearBounds.value
  return aggregateMsByDayFromSegments(
    sessions.value,
    sessionSegments.value,
    start,
    end,
    Date.now(),
  )
})

const totalMs = computed(() => {
  return Object.values(dailyByMonth.value).reduce((a, b) => a + b, 0)
})

const recordDays = computed(() => {
  return Object.values(dailyByMonth.value).filter((ms) => ms > 0).length
})

/** 平均每天的分母：该月 1 号到月末（与今天取较早）的日历天数（至少 1） */
const monthAvgPerDayDenom = computed(() => {
  const { start } = monthBounds.value
  const todayEnd = new Date(
    now.value.getFullYear(),
    now.value.getMonth(),
    now.value.getDate(),
    23,
    59,
    59,
    999,
  ).getTime()
  const end = Math.min(monthBounds.value.end, todayEnd)
  const dayMs = 24 * 60 * 60 * 1000
  return Math.max(1, Math.ceil((end - start) / dayMs))
})

const monthAvgPerDayMs = computed(() => {
  const n = monthAvgPerDayDenom.value
  return n > 0 ? Math.round(totalMs.value / n) : 0
})

const yearTotalMs = computed(() => {
  return Object.values(dailyByYear.value).reduce((a, b) => a + b, 0)
})

const yearRecordDays = computed(() => {
  return Object.values(dailyByYear.value).filter((ms) => ms > 0).length
})

const monthLabel = computed(() => {
  const m = selectedMonth.value + 1
  return `${selectedYear.value} 年 ${m} 月`
})

const earliestRecord = computed(() => {
  const list = sessions.value
  if (!list.length) return null
  const minTs = Math.min(...list.map((s) => s.startAt))
  const d = new Date(minTs)
  return { year: d.getFullYear(), month: d.getMonth() }
})

const canPrevMonth = computed(() => {
  const e = earliestRecord.value
  if (!e) return false
  const y = selectedYear.value
  const m = selectedMonth.value
  return y > e.year || (y === e.year && m > e.month)
})

const canNextMonth = computed(() => {
  const y = selectedYear.value
  const m = selectedMonth.value
  return y < currentYear.value || (y === currentYear.value && m < currentMonth.value)
})

function goPrevMonth() {
  if (!canPrevMonth.value) return
  if (selectedMonth.value === 0) {
    selectedMonth.value = 11
    selectedYear.value -= 1
  } else {
    selectedMonth.value -= 1
  }
}

function goNextMonth() {
  if (!canNextMonth.value) return
  if (selectedMonth.value === 11) {
    selectedMonth.value = 0
    selectedYear.value += 1
  } else {
    selectedMonth.value += 1
  }
}

const canPrevYear = computed(() => {
  const e = earliestRecord.value
  if (!e) return false
  return selectedYear.value > e.year
})

const canNextYear = computed(() => {
  return selectedYear.value < currentYear.value
})

function goPrevYear() {
  if (!canPrevYear.value) return
  selectedYear.value -= 1
}

function goNextYear() {
  if (!canNextYear.value) return
  selectedYear.value += 1
}

/** 当年有记录的天数所在的「周」数（周一为一周起点，周 key 为该周周一日期 YYYY-MM-DD） */
const yearWeeksWithRecords = computed(() => {
  const daily = dailyByYear.value
  const weeks = new Set()
  for (const [key, ms] of Object.entries(daily)) {
    if (ms <= 0) continue
    const [y, m, d] = key.split('-').map(Number)
    const date = new Date(y, m - 1, d)
    const dayOfWeek = (date.getDay() + 6) % 7
    const monday = new Date(date)
    monday.setDate(date.getDate() - dayOfWeek)
    const weekKey = dateKey(monday.getFullYear(), monday.getMonth(), monday.getDate())
    weeks.add(weekKey)
  }
  return weeks.size
})

const yearAvgPerWeekMs = computed(() => {
  const n = yearWeeksWithRecords.value
  return n > 0 ? Math.round(yearTotalMs.value / n) : 0
})

function dateKey(year, month, day) {
  const mm = String(month + 1).padStart(2, '0')
  const dd = String(day).padStart(2, '0')
  return `${year}-${mm}-${dd}`
}

const monthCalendarCells = computed(() => {
  const year = selectedYear.value
  const month = selectedMonth.value
  const firstDay = new Date(year, month, 1)
  const lastDate = new Date(year, month + 1, 0).getDate()
  const startWeekday = (firstDay.getDay() + 6) % 7
  const cells = []
  for (let i = 0; i < startWeekday; i++) {
    cells.push({ empty: true })
  }
  for (let day = 1; day <= lastDate; day++) {
    const key = dateKey(year, month, day)
    cells.push({
      empty: false,
      day,
      ms: dailyByMonth.value[key] ?? 0,
    })
  }
  return cells
})

const yearRows = computed(() => {
  const rows = []
  const y = selectedYear.value
  for (let month = 0; month < 12; month++) {
    const lastDate = new Date(y, month + 1, 0).getDate()
    const days = []
    for (let day = 1; day <= 31; day++) {
      if (day <= lastDate) {
        const key = dateKey(y, month, day)
        days.push({ ms: dailyByYear.value[key] ?? 0 })
      } else {
        days.push({ ms: 0, empty: true })
      }
    }
    rows.push({
      month: month + 1,
      days,
    })
  }
  return rows
})

const byProject = computed(() => {
  const { start, end } = monthBounds.value
  return aggregateByProjectInRange(start, end, Date.now())
})

function heatClass(ms) {
  if (ms <= 0) return 'heat-0'
  const min = ms / 60000
  if (min < 30) return 'heat-1'
  if (min < 60) return 'heat-2'
  if (min < 120) return 'heat-3'
  return 'heat-4'
}

async function load() {
  // segments 一次取全并分组：旧的逐 session 查询会做 N 次全表扫描，session 多时手机上要卡数秒
  const [sessionList, projectList, segmentMap] = await Promise.all([
    getAllSessions(),
    getAllProjects(),
    getSegmentsGroupedBySession(),
  ])
  sessions.value = sessionList
  projects.value = projectList
  sessionSegments.value = segmentMap
  scheduleWeekChartResize()
}

watch(
  tab,
  (v) => {
    weekChartResizeObserver?.disconnect()
    weekChartResizeObserver = null
    cancelWeekChartLayoutRetry()
    if (v !== 'week') return
    nextTick(() => {
      const el = weekChartWrapperRef.value
      if (!el || typeof ResizeObserver === 'undefined') return
      weekChartResizeObserver = new ResizeObserver(() => resizeWeekChart())
      weekChartResizeObserver.observe(el)
      scheduleWeekChartResize()
    })
  },
  { flush: 'post', immediate: true },
)

watch(
  () => sessions.value.length,
  () => {
    scheduleWeekChartResize()
  },
)

/** 桶数量 / 图例变化时 Chart 会更新数据，但外壳尺寸未变时 ResizeObserver 不会触发，小屏上易出现空白画布。 */
watch(
  () => [
    weekGroupedBuckets.value.length,
    weekChartLegendItems.value.length,
    weekStartStr.value,
    weekEndStr.value,
  ],
  () => {
    if (tab.value !== 'week') return
    scheduleWeekChartResize()
  },
  { flush: 'post' },
)

onMounted(() => {
  chartMutedColor.value =
    getComputedStyle(document.documentElement).getPropertyValue('--text-muted').trim() || '#888'
  const { start, end } = getLast7DaysBounds()
  weekStartStr.value = toDateInputValue(start)
  weekEndStr.value = toDateInputValue(end)
  load()
  document.addEventListener('visibilitychange', handleChartVisibility)
  window.addEventListener('pageshow', handleChartPageShow)
  window.visualViewport?.addEventListener('resize', handleVisualViewportResize)
})

onBeforeUnmount(() => {
  weekChartResizeObserver?.disconnect()
  weekChartResizeObserver = null
  cancelWeekChartLayoutRetry()
  if (weekChartDelayedResizeTimer != null) {
    clearTimeout(weekChartDelayedResizeTimer)
    weekChartDelayedResizeTimer = null
  }
  document.removeEventListener('visibilitychange', handleChartVisibility)
  window.removeEventListener('pageshow', handleChartPageShow)
  window.visualViewport?.removeEventListener('resize', handleVisualViewportResize)
})
</script>

<style scoped>
.stats {
  padding: 0.25rem 0;
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.page-header .page-title {
  margin-bottom: 0.35rem;
}

.share-btn {
  flex-shrink: 0;
  padding: 0.45rem 0.9rem;
  min-height: var(--touch-min);
  font-size: var(--fs-body-sm);
  color: var(--accent);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
}

.share-btn:disabled {
  opacity: 0.6;
}

/* 兜底预览弹层：沿用应用 modal 的观感（.modal-overlay 同 SessionDetailView） */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
  padding: 1rem;
}

.share-modal {
  width: 100%;
  max-width: 320px;
  max-height: 86vh;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  background: var(--surface);
  border-radius: var(--radius);
  padding: 1rem;
}

.share-preview-wrap {
  flex: 1;
  min-height: 0;
  overflow: auto;
  -webkit-overflow-scrolling: touch;
  background: var(--bg);
  border-radius: 10px;
}

.share-preview {
  display: block;
  width: 100%;
  height: auto;
}

.share-modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}

.share-action-ghost {
  padding: 0.5rem 0.9rem;
  border-radius: var(--radius);
  font-weight: 500;
  color: var(--text-muted);
}

.share-action-primary {
  padding: 0.5rem 0.9rem;
  border-radius: var(--radius);
  font-weight: 500;
  background: var(--accent);
  color: #fff;
}

.page-title {
  margin: 0 0 0.35rem;
  font-size: var(--fs-page-title);
  font-family: var(--font-ui);
  font-weight: 600;
}

.stats-tabs {
  display: flex;
  gap: 0.35rem;
  margin-bottom: 0.75rem;
  padding: 0;
  background: transparent;
  border: none;
  border-radius: 0;
}

.tab {
  flex: 1;
  padding: 0.5rem 0.75rem;
  font-size: var(--fs-body);
  color: var(--text-muted);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  min-height: var(--touch-min);
}

.tab.active {
  color: #fff;
  background: var(--accent);
  font-weight: 600;
  border-color: var(--accent);
}

.week-range {
  display: flex;
  flex-wrap: nowrap;
  align-items: flex-end;
  gap: 0.6rem;
  margin-bottom: 0.5rem;
}

.range-label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  flex: 1;
  min-width: 0;
}

.range-label-text {
  font-size: var(--fs-body);
  color: var(--text-muted);
}

.range-input {
  width: 100%;
  padding: 0.52rem 0.6rem;
  font-size: var(--fs-body);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  min-height: var(--touch-min);
}

.week-label {
  margin: 0;
  font-size: var(--fs-body);
  line-height: 1.35;
  color: var(--text-muted);
}

.week-meta-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.6rem;
  margin-bottom: 0.75rem;
}

.week-granularity-badge {
  color: var(--text-muted);
  font-size: var(--fs-body);
  font-weight: 400;
  line-height: 1.35;
  white-space: nowrap;
}

.week-chart-section {
  margin-bottom: 1.5rem;
}

.week-chart-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 0.7rem;
  overflow: visible;
  padding: 0.05rem 0;
  margin-bottom: 0.75rem;
  font-size: 0.84rem;
  color: var(--text-muted);
}

.week-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  white-space: normal;
}

.week-legend-swatch {
  width: 10px;
  height: 10px;
  border-radius: 2px;
  flex-shrink: 0;
}

.week-legend-name {
  white-space: nowrap;
}

.week-chart-wrapper {
  height: 210px;
  width: 100%;
  padding-top: 0.25rem;
}

.week-chart-wrapper :deep(canvas) {
  outline: none !important;
  border: none;
}

.week-chart-wrapper :deep(canvas:focus),
.week-chart-wrapper :deep(canvas:focus-visible) {
  outline: none !important;
}

.week-project-totals {
  margin-top: 1.25rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border);
}

.week-project-bars {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.week-project-row {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  padding: 0.55rem 0.6rem;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 10px;
}

.week-project-info {
  display: flex;
  justify-content: space-between;
  font-size: var(--fs-body);
}

.week-project-name {
  font-weight: 500;
}

.week-project-duration {
  display: inline-block;
  min-width: 7ch;
  text-align: right;
  font-variant-numeric: tabular-nums;
  color: var(--text-muted);
}

.week-project-meta {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-shrink: 0;
}

.week-project-percent {
  display: inline-block;
  min-width: 4ch;
  text-align: right;
  font-size: var(--fs-body);
  color: var(--text-muted);
}

.week-project-bar-wrap {
  height: 8px;
  background: var(--surface);
  border-radius: 4px;
  overflow: hidden;
}

.week-project-bar {
  height: 100%;
  background: var(--accent);
  border-radius: 4px;
  transition: width 0.3s ease;
}

.week-notes {
  margin-top: 1.25rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border);
}

.week-notes-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.week-notes-date {
  font-size: var(--fs-caption);
  font-variant-numeric: tabular-nums;
  color: var(--text-muted);
}

.week-notes-text {
  font-size: var(--fs-body);
  white-space: pre-wrap;
  word-break: break-word;
}

.month-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 1rem;
}

.month-header .month-label {
  margin: 0;
  flex: 1;
  text-align: center;
}

.nav-btn {
  padding: 0.5rem 0.75rem;
  font-size: var(--fs-body-sm);
  color: var(--accent);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  min-height: var(--touch-min);
}

.nav-btn:disabled {
  color: var(--text-muted);
  opacity: 0.6;
  cursor: not-allowed;
}

.month-label {
  margin: 0 0 1rem;
  font-size: var(--fs-body);
  color: var(--text-muted);
}

.year-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1rem;
}

.year-header-nav .year-label {
  flex: 1;
  text-align: center;
  margin: 0;
}

.year-label {
  margin: 0;
  font-size: var(--fs-body);
  color: var(--text-muted);
}

.year-stats-row {
  margin-bottom: 1.5rem;
}

.stats-row {
  display: flex;
  gap: 0.6rem;
  margin-bottom: 0.9rem;
}

.stat-item {
  flex: 1;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 0.65rem 0.5rem;
  text-align: center;
  box-shadow: var(--shadow-soft);
}

.stat-value {
  display: block;
  font-size: var(--fs-stat-number);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.stat-label {
  font-size: var(--fs-caption);
  color: var(--text-muted);
}

.section-title {
  margin: 0 0 0.5rem;
  font-size: var(--fs-body-sm);
  font-weight: 600;
  color: var(--text);
}

.heatmap-section {
  margin-bottom: 1.5rem;
}

.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
}

.calendar-cell {
  aspect-ratio: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  font-size: var(--fs-caption-sm);
  min-height: 0;
}

.calendar-head {
  color: var(--text-muted);
  font-size: var(--fs-caption-sm);
  aspect-ratio: auto;
  min-height: 24px;
}

.calendar-empty {
  background: transparent;
}

.calendar-day {
  background: var(--surface);
  border: 1px solid var(--border);
}

.calendar-day.heat-0 {
  background: var(--surface);
}

.calendar-day.heat-1 {
  background: rgba(var(--accent-rgb), 0.18);
}

.calendar-day.heat-2 {
  background: rgba(var(--accent-rgb), 0.36);
}

.calendar-day.heat-3 {
  background: rgba(var(--accent-rgb), 0.62);
}

.calendar-day.heat-4 {
  background: var(--accent);
}

.cell-day {
  font-weight: 600;
}

.cell-duration {
  font-size: var(--fs-caption-sm);
  color: var(--text-muted);
  margin-top: 2px;
}

/* 年度热力图：31 列等分铺满右侧；行高用容器查询 100cqw 算出与列宽一致，格子填满即正方形且每行高一致。
 * 原因：用 aspect-ratio:1 时行高由子项“内容”决定，不同行在 sub-pixel 舍入下可能得到略不同的行高，
 * 月份文字按行居中后就会上下错位；改为由 grid 显式设行高 = (容器宽 - 30*gap)/31，不依赖子项，对齐稳定。 */
.year-heatmap {
  --year-gap: 2px;
}

.year-grid {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.year-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.year-month-label {
  width: 28px;
  font-size: 0.65rem;
  line-height: 1;
  color: var(--text-muted);
  flex-shrink: 0;
  text-align: right;
  white-space: nowrap;
}

.year-days {
  flex: 1;
  min-width: 0;
  container-type: inline-size;
  display: grid;
  grid-template-columns: repeat(31, minmax(0, 1fr));
  grid-template-rows: calc((100cqw - 30 * var(--year-gap)) / 31);
  gap: var(--year-gap);
}

.year-cell {
  width: 100%;
  height: 100%;
  min-width: 0;
  border-radius: 2px;
  background: var(--surface);
  border: 1px solid var(--border);
  box-sizing: border-box;
}

.year-cell.empty {
  visibility: hidden;
}

.year-cell.heat-0 {
  background: rgba(0, 0, 0, 0.04);
  border-color: var(--border);
}

.year-cell.heat-1 {
  background: rgba(var(--accent-rgb), 0.18);
  border-color: var(--border);
}

.year-cell.heat-2 {
  background: rgba(var(--accent-rgb), 0.36);
  border-color: var(--border);
}

.year-cell.heat-3 {
  background: rgba(var(--accent-rgb), 0.62);
  border-color: var(--border);
}

.year-cell.heat-4 {
  background: var(--accent);
  border-color: var(--accent);
}

.by-project {
  margin-bottom: 1rem;
}

.project-bars {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.project-row {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.project-info {
  display: flex;
  justify-content: space-between;
  font-size: var(--fs-body);
}

.project-name {
  font-weight: 500;
}

.project-duration {
  color: var(--text-muted);
}

.project-bar-wrap {
  height: 8px;
  background: var(--surface);
  border-radius: 4px;
  overflow: hidden;
}

.project-bar {
  height: 100%;
  background: var(--accent);
  border-radius: 4px;
  transition: width 0.3s ease;
}

.empty {
  color: var(--text-muted);
  margin: 1rem 0;
}

@media (max-width: 480px) {
  .week-range {
    flex-wrap: wrap;
  }

  .range-label {
    width: 100%;
  }

  .stats-row {
    gap: 0.5rem;
  }

  .stat-item {
    padding: 0.75rem 0.5rem;
  }

  .stat-value {
    font-size: clamp(1.4rem, 7vw, var(--fs-stat-number));
    letter-spacing: -0.01em;
  }

  .week-meta-row {
    flex-wrap: wrap;
    align-items: flex-start;
    margin-bottom: 0.65rem;
  }
}
</style>
