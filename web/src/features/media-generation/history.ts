/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { z } from 'zod'

import type {
  ImageGenerationHistoryItem,
  VideoGenerationHistoryItem,
} from './types'

const IMAGE_HISTORY_KEY = 'media_generation_image_history'
const VIDEO_HISTORY_KEY = 'media_generation_video_history'
const HISTORY_LIMIT = 30

const historyItem = z.object({
  id: z.string().min(1),
  createdAt: z.number(),
  model: z.string(),
  prompt: z.string(),
  group: z.string().optional(),
  size: z.string().optional(),
})
const imageHistoryItem = historyItem.extend({
  quality: z.string().optional(),
  referenceImage: z.string().optional(),
  results: z.array(
    z.object({
      url: z.string().optional(),
      b64_json: z.string().optional(),
      revised_prompt: z.string().optional(),
    })
  ),
})
const videoHistoryItem = historyItem.extend({
  updatedAt: z.number(),
  mode: z
    .enum(['text', 'first-frame', 'first-last-frame', 'continuation'])
    .optional(),
  image: z.string().optional(),
  firstFrame: z.string().optional(),
  lastFrame: z.string().optional(),
  firstClip: z.string().optional(),
  audioUrl: z.string().optional(),
  negativePrompt: z.string().optional(),
  template: z.string().optional(),
  resolution: z.string().optional(),
  ratio: z.string().optional(),
  legacySize: z.string().optional(),
  seconds: z.string().optional(),
  promptExtend: z.boolean().optional(),
  watermark: z.boolean().optional(),
  audioEnabled: z.boolean().optional(),
  shotType: z.string().optional(),
  seed: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  task: z.object({
    taskId: z.string(),
    status: z.enum(['queued', 'in_progress', 'completed', 'failed']),
    progress: z.number().min(0).max(100),
    url: z.string().optional(),
    errorMessage: z.string().optional(),
    rawStatus: z.string().optional(),
    upstreamStatus: z.string().optional(),
    upstreamModel: z.string().optional(),
    videoId: z.string().optional(),
    action: z.string().optional(),
    quota: z.number().optional(),
  }),
})

// Unscoped keys have no owner, so leave them untouched and never adopt them.
function readHistory<T>(
  key: string,
  userId: number,
  schema: z.ZodType<T>
): T[] {
  if (!Number.isSafeInteger(userId) || userId <= 0) return []
  try {
    const value = window.localStorage.getItem(`${key}:${userId}`)
    if (!value) return []
    const parsed: unknown = JSON.parse(value)
    if (!Array.isArray(parsed)) return []
    const valid: T[] = []
    for (const entry of parsed) {
      const result = schema.safeParse(entry)
      if (result.success) valid.push(result.data)
      if (valid.length === HISTORY_LIMIT) break
    }
    return valid
  } catch {
    return []
  }
}

function writeHistory<T>(key: string, userId: number, items: T[]) {
  if (!Number.isSafeInteger(userId) || userId <= 0) return
  try {
    window.localStorage.setItem(
      `${key}:${userId}`,
      JSON.stringify(items.slice(0, HISTORY_LIMIT))
    )
  } catch {
    // Storage quota or privacy mode failures should not block generation.
  }
}

function historyId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

export function createImageHistoryItem(
  item: Omit<ImageGenerationHistoryItem, 'id' | 'createdAt'>
): ImageGenerationHistoryItem {
  return {
    ...item,
    id: historyId('image'),
    createdAt: Date.now(),
  }
}

export function getImageHistory(userId: number): ImageGenerationHistoryItem[] {
  return readHistory(IMAGE_HISTORY_KEY, userId, imageHistoryItem)
}

export function saveImageHistoryItem(
  item: ImageGenerationHistoryItem,
  userId: number
) {
  const next = [
    item,
    ...getImageHistory(userId).filter(
      (historyItem) => historyItem.id !== item.id
    ),
  ]
  writeHistory(IMAGE_HISTORY_KEY, userId, next)
  return next
}

export function clearImageHistory(userId: number) {
  writeHistory(IMAGE_HISTORY_KEY, userId, [])
  return []
}

export function createVideoHistoryItem(
  item: Omit<VideoGenerationHistoryItem, 'id' | 'createdAt' | 'updatedAt'>
): VideoGenerationHistoryItem {
  const now = Date.now()
  return {
    ...item,
    id: item.task.taskId || historyId('video'),
    createdAt: now,
    updatedAt: now,
  }
}

export function getVideoHistory(userId: number): VideoGenerationHistoryItem[] {
  return readHistory(VIDEO_HISTORY_KEY, userId, videoHistoryItem)
}

export function saveVideoHistoryItem(
  item: VideoGenerationHistoryItem,
  userId: number
) {
  const history = getVideoHistory(userId)
  const existing = history.find((historyItem) => historyItem.id === item.id)
  const nextItem = {
    ...existing,
    ...item,
    createdAt: existing?.createdAt ?? item.createdAt,
    updatedAt: Date.now(),
  }
  const next = [
    nextItem,
    ...history.filter((historyItem) => historyItem.id !== item.id),
  ]
  writeHistory(VIDEO_HISTORY_KEY, userId, next)
  return next
}

export function clearVideoHistory(userId: number) {
  writeHistory(VIDEO_HISTORY_KEY, userId, [])
  return []
}
