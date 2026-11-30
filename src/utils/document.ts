import type { DocumentStatus } from '@/types'

const PROCESSING_STATUSES: readonly DocumentStatus[] = ['pending', 'parsing', 'chunking', 'embedding']

/** 是否仍处于后台解析流水线中（用于控制轮询）。 */
export function isDocumentProcessing(status: DocumentStatus): boolean {
  return PROCESSING_STATUSES.includes(status)
}
