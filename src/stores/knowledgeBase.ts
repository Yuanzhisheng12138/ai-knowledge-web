import { ref } from 'vue'

import { defineStore } from 'pinia'

import { toApiError } from '@/api/http'
import { knowledgeBaseApi } from '@/api/knowledgeBase'
import type {
  CreateKnowledgeBasePayload,
  EntityId,
  KnowledgeBase,
  UpdateKnowledgeBasePayload,
} from '@/types'

function sameId(left: EntityId, right: EntityId): boolean {
  return String(left) === String(right)
}

export const useKnowledgeBaseStore = defineStore('knowledgeBase', () => {
  const items = ref<KnowledgeBase[]>([])
  const current = ref<KnowledgeBase | null>(null)
  const loading = ref(false)
  const currentLoading = ref(false)
  const error = ref<string | null>(null)
  const currentError = ref<string | null>(null)

  function upsert(item: KnowledgeBase): void {
    const index = items.value.findIndex((existing) => sameId(existing.id, item.id))
    if (index === -1) {
      items.value = [item, ...items.value]
    } else {
      items.value.splice(index, 1, item)
    }
  }

  function findById(id: EntityId): KnowledgeBase | null {
    return items.value.find((item) => sameId(item.id, id)) ?? null
  }

  async function fetchList(): Promise<void> {
    if (loading.value) return
    loading.value = true
    error.value = null
    try {
      const response = await knowledgeBaseApi.list()
      items.value = response.items ?? []
    } catch (err) {
      error.value = toApiError(err).message
    } finally {
      loading.value = false
    }
  }

  async function fetchOne(id: EntityId): Promise<KnowledgeBase | null> {
    currentLoading.value = true
    currentError.value = null
    if (!current.value || !sameId(current.value.id, id)) {
      current.value = findById(id)
    }
    try {
      const item = await knowledgeBaseApi.get(id)
      current.value = item
      upsert(item)
      return item
    } catch (err) {
      currentError.value = toApiError(err).message
      return null
    } finally {
      currentLoading.value = false
    }
  }

  async function create(payload: CreateKnowledgeBasePayload): Promise<KnowledgeBase> {
    const created = await knowledgeBaseApi.create(payload)
    upsert(created)
    return created
  }

  async function update(
    id: EntityId,
    payload: UpdateKnowledgeBasePayload,
  ): Promise<KnowledgeBase> {
    const updated = await knowledgeBaseApi.update(id, payload)
    upsert(updated)
    if (current.value && sameId(current.value.id, id)) {
      current.value = updated
    }
    return updated
  }

  async function remove(id: EntityId): Promise<void> {
    await knowledgeBaseApi.remove(id)
    items.value = items.value.filter((item) => !sameId(item.id, id))
    if (current.value && sameId(current.value.id, id)) {
      current.value = null
    }
  }

  function clearCurrent(): void {
    current.value = null
    currentError.value = null
  }

  return {
    items,
    current,
    loading,
    currentLoading,
    error,
    currentError,
    fetchList,
    fetchOne,
    create,
    update,
    remove,
    findById,
    clearCurrent,
  }
})
