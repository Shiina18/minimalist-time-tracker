/**
 * Session 总时长 = 该 session 下所有 segment 时长之和；endAt==null 的段用 now 作为结束。
 * @param {{ startAt: number, endAt: number | null }} session
 * @param {Array<{ startAt: number, endAt: number | null }>} segments
 * @param {number} now
 * @returns {number} 毫秒
 */
export function computeSessionDurationMs(session, segments, now) {
  let ms = 0
  for (const seg of segments) {
    const end = seg.endAt != null ? seg.endAt : now
    if (end > seg.startAt) ms += end - seg.startAt
  }
  return ms
}

/**
 * 按自然日聚合时长，基于 segments（总时长 = segment 总和）。
 * 实现：按 segment 把时长分摊到其覆盖的各天（一段通常只跨 1~2 天），
 * 而不是「逐天 × 全部 segment」双重循环——年视图下后者在移动端会卡数秒。
 * 输出与旧实现一致：范围内每天都有 key（无记录为 0）。
 * @param {Array<{ id: string, startAt: number, endAt: number | null }>} sessions
 * @param {Map<string, Array<{ startAt: number, endAt: number | null }>>} sessionSegmentsMap - sessionId -> segments
 * @param {number} rangeStart
 * @param {number} rangeEnd
 * @param {number} now
 * @returns {{ [key: string]: number }}
 */
export function aggregateMsByDayFromSegments(sessions, sessionSegmentsMap, rangeStart, rangeEnd, now) {
  const out = Object.create(null)
  const dayMs = 24 * 60 * 60 * 1000

  // 先铺出范围内每一天，保证 key 集合与范围一致
  const startD = new Date(rangeStart)
  const endD = new Date(rangeEnd)
  for (
    let d = new Date(startD.getFullYear(), startD.getMonth(), startD.getDate());
    d.getTime() <= endD.getTime();
    d.setDate(d.getDate() + 1)
  ) {
    out[formatDateKey(d.getTime())] = 0
  }

  for (const s of sessions) {
    const segments = sessionSegmentsMap.get(s.id) ?? []
    for (const seg of segments) {
      const segEnd = seg.endAt != null ? seg.endAt : now
      if (segEnd <= seg.startAt) continue
      // 调用方传入的范围均与当地 0 点对齐（getMonthBounds / getLast7DaysBounds / getRangeBounds），
      // 因此先夹到范围再按天夹取，与旧的「逐天 [0点, 23:59:59.999] 夹取」结果一致
      const from = Math.max(seg.startAt, rangeStart)
      const to = Math.min(segEnd, rangeEnd)
      if (to <= from) continue
      const day = new Date(from)
      day.setHours(0, 0, 0, 0)
      while (day.getTime() <= to) {
        const dayStart = day.getTime()
        const start = Math.max(from, dayStart)
        const end = Math.min(to, dayStart + dayMs - 1)
        if (end > start) {
          out[formatDateKey(dayStart)] += end - start
        }
        day.setDate(day.getDate() + 1)
      }
    }
  }
  return out
}

/**
 * 按「天 × 项目」聚合时长，返回 Map<dateKey, Map<projectId, ms>>。
 * 与 aggregateMsByDayFromSegments 同思路：按 segment 分摊，避免周视图逐天全量扫描。
 * 只统计 projectNameById 中存在的项目；进行中 segment 以 now 收尾。
 * @param {Array<{ id: string, startAt: number, endAt: number | null }>} sessions
 * @param {Map<string, Array<{ startAt: number, endAt: number | null }>>} sessionSegmentsMap
 * @param {Map<string, string>} projectNameById - projectId -> 项目名
 * @param {number} rangeStart
 * @param {number} rangeEnd
 * @param {number} now
 * @returns {Map<string, Map<string, number>>}
 */
export function aggregateMsByDayAndProjectFromSegments(sessions, sessionSegmentsMap, projectNameById, rangeStart, rangeEnd, now) {
  const out = new Map()
  const dayMs = 24 * 60 * 60 * 1000
  for (const s of sessions) {
    const segments = sessionSegmentsMap.get(s.id) ?? []
    for (const seg of segments) {
      const projectId = seg.projectId
      if (!projectId || !projectNameById.has(projectId)) continue
      const segEnd = seg.endAt != null ? seg.endAt : now
      if (segEnd <= seg.startAt) continue
      const from = Math.max(seg.startAt, rangeStart)
      const to = Math.min(segEnd, rangeEnd)
      if (to <= from) continue
      const day = new Date(from)
      day.setHours(0, 0, 0, 0)
      while (day.getTime() <= to) {
        const dayStart = day.getTime()
        const start = Math.max(from, dayStart)
        const end = Math.min(to, dayStart + dayMs - 1)
        if (end > start) {
          const key = formatDateKey(dayStart)
          let dayMap = out.get(key)
          if (!dayMap) {
            dayMap = new Map()
            out.set(key, dayMap)
          }
          dayMap.set(projectId, (dayMap.get(projectId) ?? 0) + (end - start))
        }
        day.setDate(day.getDate() + 1)
      }
    }
  }
  return out
}

function formatDateKey(ts) {
  const d = new Date(ts)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * 当月 1 号 0 点到当月最后一天 23:59:59 的时间范围。
 */
export function getMonthBounds(year, month) {
  const start = new Date(year, month, 1).getTime()
  const end = new Date(year, month + 1, 0, 23, 59, 59, 999).getTime()
  return { start, end }
}

/**
 * 当年 1 月 1 日 0 点到 endDay 23:59:59。endDay 为 Date 或时间戳，通常为「今天」。
 */
export function getYearBounds(year, endDay) {
  const start = new Date(year, 0, 1).getTime()
  const d = endDay instanceof Date ? endDay : new Date(endDay)
  const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime()
  return { start, end }
}

/**
 * 最近 7 天：从「今天-6」0:00 到「今天」23:59:59。
 */
export function getLast7DaysBounds() {
  const today = new Date()
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6, 0, 0, 0, 0).getTime()
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59, 999).getTime()
  return { start, end }
}

/**
 * 自定义日期区间。dateStartStr/dateEndStr 为 'YYYY-MM-DD'；start 当日 0:00，end 当日 23:59:59。
 */
export function getRangeBounds(dateStartStr, dateEndStr) {
  const [y1, m1, d1] = dateStartStr.split('-').map(Number)
  const [y2, m2, d2] = dateEndStr.split('-').map(Number)
  const start = new Date(y1, m1 - 1, d1, 0, 0, 0, 0).getTime()
  const end = new Date(y2, m2 - 1, d2, 23, 59, 59, 999).getTime()
  return { start, end }
}
