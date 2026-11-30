const dateTimeFormatter = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

/** 格式化后端时间，无法解析时回退为原始字符串。 */
export function formatDateTime(value?: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return dateTimeFormatter.format(date)
}

/** 字节数转可读大小，例如 1.5 MB。 */
export function formatFileSize(bytes?: number | null): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes) || bytes < 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unitIndex = 0
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }
  const rounded = value >= 10 ? value.toFixed(0) : value.toFixed(1)
  return `${rounded} ${units[unitIndex]}`
}

/** 相关度分数转百分比数值（0~100），用于进度条等数值场景。 */
export function scoreToPercent(score?: number | null): number | null {
  if (score === null || score === undefined || Number.isNaN(score)) return null
  const percent = score >= 0 && score <= 1 ? score * 100 : score
  return Math.min(100, Math.max(0, Number(percent.toFixed(1))))
}

/** 相关度分数展示：0~1 视为比例，其余按百分数处理。 */
export function formatScore(score?: number | null): string {
  const percent = scoreToPercent(score)
  return percent === null ? '—' : `${percent.toFixed(1)}%`
}

/** 页码标签：后端在文档无页码信息（如 Markdown/TXT）时返回 null。 */
export function formatPageLabel(page?: number | null): string {
  if (page === null || page === undefined || !Number.isFinite(page) || page < 1) {
    return '无页码'
  }
  return `第 ${page} 页`
}

export function truncate(text: string, maxLength = 80): string {
  if (!text) return ''
  return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text
}

/** 取用户首字母作为头像占位。 */
export function getInitial(name?: string | null): string {
  const trimmed = name?.trim()
  return trimmed ? trimmed.slice(0, 1).toUpperCase() : 'U'
}
