export interface ServerSentEvent {
  event: string
  data: string
}

/**
 * 增量解析 SSE 文本流。
 * EventSource 不支持 POST，因此对话接口使用 fetch + ReadableStream 读取后再交给该解析器。
 */
export class SseParser {
  private buffer = ''
  private eventName = ''
  private dataLines: string[] = []

  feed(chunk: string): ServerSentEvent[] {
    this.buffer += chunk
    const events: ServerSentEvent[] = []

    let newlineIndex = this.buffer.indexOf('\n')
    while (newlineIndex !== -1) {
      let line = this.buffer.slice(0, newlineIndex)
      this.buffer = this.buffer.slice(newlineIndex + 1)
      if (line.endsWith('\r')) line = line.slice(0, -1)
      this.consumeLine(line, events)
      newlineIndex = this.buffer.indexOf('\n')
    }

    return events
  }

  /** 流结束时冲刷缓冲区里可能残留的最后一条事件。 */
  end(): ServerSentEvent[] {
    const events: ServerSentEvent[] = []
    if (this.buffer) {
      const line = this.buffer.endsWith('\r') ? this.buffer.slice(0, -1) : this.buffer
      this.buffer = ''
      this.consumeLine(line, events)
    }
    this.dispatch(events)
    return events
  }

  private consumeLine(line: string, events: ServerSentEvent[]): void {
    if (line === '') {
      this.dispatch(events)
      return
    }
    // 以冒号开头的行是注释/心跳
    if (line.startsWith(':')) return

    const colonIndex = line.indexOf(':')
    const field = colonIndex === -1 ? line : line.slice(0, colonIndex)
    let value = colonIndex === -1 ? '' : line.slice(colonIndex + 1)
    if (value.startsWith(' ')) value = value.slice(1)

    if (field === 'event') {
      this.eventName = value
    } else if (field === 'data') {
      this.dataLines.push(value)
    }
  }

  private dispatch(events: ServerSentEvent[]): void {
    if (this.dataLines.length === 0 && this.eventName === '') return
    events.push({
      event: this.eventName || 'message',
      data: this.dataLines.join('\n'),
    })
    this.eventName = ''
    this.dataLines = []
  }
}

/** 解析 SSE data 中的 JSON，格式异常时返回 null 而不是抛错。 */
export function parseSseData<T>(data: string): T | null {
  if (!data) return null
  try {
    return JSON.parse(data) as T
  } catch {
    return null
  }
}
