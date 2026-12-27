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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'

import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

import { ImageGeneration } from '../components/image-generation'
import { VideoGeneration } from '../components/video-generation'
import {
  clearImageHistory,
  clearVideoHistory,
  getImageHistory,
  getVideoHistory,
  saveImageHistoryItem,
  saveVideoHistoryItem,
} from '../history'
import type {
  ImageGenerationHistoryItem,
  VideoGenerationHistoryItem,
} from '../types'

const image: ImageGenerationHistoryItem = {
  id: 'image-1',
  createdAt: 1,
  model: 'image-model',
  prompt: 'private image',
  results: [{ url: '/generated.png' }],
}
const video: VideoGenerationHistoryItem = {
  id: 'video-job',
  createdAt: 1,
  updatedAt: 2,
  model: 'video-model',
  prompt: 'private video',
  task: { taskId: 'video-job', status: 'completed', progress: 100 },
}

afterEach(() => {
  localStorage.clear()
  useAuthStore.getState().auth.reset()
})

test('does not claim or overwrite unowned history, even when clearing', () => {
  localStorage.setItem(
    'media_generation_image_history',
    JSON.stringify([image])
  )
  localStorage.setItem(
    'media_generation_video_history',
    JSON.stringify([video])
  )
  expect(getImageHistory(1)).toEqual([])
  expect(getVideoHistory(1)).toEqual([])
  clearImageHistory(1)
  clearVideoHistory(1)
  expect(localStorage.getItem('media_generation_image_history')).toBe(
    JSON.stringify([image])
  )
  expect(localStorage.getItem('media_generation_video_history')).toBe(
    JSON.stringify([video])
  )
})

test('saving and clearing one account leaves other accounts intact', () => {
  saveImageHistoryItem(image, 1)
  saveVideoHistoryItem(video, 1)
  expect(getImageHistory(2)).toEqual([])
  expect(getVideoHistory(2)).toEqual([])
  saveImageHistoryItem({ ...image, prompt: 'other image' }, 2)
  saveVideoHistoryItem({ ...video, prompt: 'other video' }, 2)
  clearImageHistory(2)
  clearVideoHistory(2)
  expect(getImageHistory(1)).toEqual([image])
  expect(getVideoHistory(1)).toMatchObject([
    { prompt: video.prompt, task: video.task },
  ])
})

test('skips broken entries without losing readable image and video results', () => {
  const images = JSON.stringify([
    null,
    { ...image, results: {} },
    { ...image, results: [null] },
    image,
  ])
  const videos = JSON.stringify([
    null,
    { ...video, task: null },
    { ...video, task: { status: 'unknown' } },
    video,
  ])
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation((key) =>
    key.includes('image') ? images : videos
  )
  expect(getImageHistory(1)).toEqual([image])
  expect(getVideoHistory(1)).toEqual([video])
})

test.each([
  { kind: 'image', Form: ImageGeneration, result: { data: image.results } },
  {
    kind: 'video',
    Form: VideoGeneration,
    result: { ...video.task, task_id: video.task.taskId },
  },
])(
  'switching accounts resets $kind history and keeps late results with their sender',
  async ({ kind, Form, result }) => {
    const user = userEvent.setup()
    const client = new QueryClient()
    const first = { id: 1, role: 1, username: 'first' }
    useAuthStore.getState().auth.setUser(first)
    client.setQueryData(
      ['categorized-models'],
      [{ model_name: `${kind}-model`, categories: [kind] }]
    )
    client.setQueryData(
      ['media-groups'],
      [{ label: 'default', value: 'default' }]
    )
    vi.spyOn(api, 'get').mockResolvedValue({ data: {} })
    const response = { data: result }
    let finishRequest!: (value: typeof response) => void
    const post = vi.spyOn(api, 'post').mockReturnValue(
      new Promise<typeof response>((resolve) => {
        finishRequest = resolve
      })
    )
    render(
      <QueryClientProvider client={client}>
        <Form />
      </QueryClientProvider>
    )
    const placeholder = `Describe the ${kind} you want to generate`
    await user.type(screen.getByPlaceholderText(placeholder), 'private prompt')
    await user.click(screen.getByRole('button', { name: 'Generate' }))
    await waitFor(() => expect(post).toHaveBeenCalledOnce())
    act(() => useAuthStore.getState().auth.setUser({ ...first, id: 2 }))
    expect(screen.getByPlaceholderText(placeholder)).toHaveValue('')
    finishRequest(response)
    await waitFor(() => expect(client.isMutating()).toBe(0))
    expect(screen.getByText('No history yet')).toBeInTheDocument()
    expect(getImageHistory(2)).toEqual([])
    expect(getVideoHistory(2)).toEqual([])
    act(() => useAuthStore.getState().auth.setUser(first))
    expect(screen.getByText('private prompt')).toBeInTheDocument()
    client.clear()
  }
)
