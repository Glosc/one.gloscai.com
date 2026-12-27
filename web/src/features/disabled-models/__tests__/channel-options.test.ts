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
import { expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { getEnabledChannelsByModel } from '../api'

it('limits fuzzy channel search results to channels offering the selected model', async () => {
  const exact = { id: 1, name: 'A', models: 'embedding, gpt-4, other' }
  const overlapping = { id: 2, name: 'B', models: 'chatgpt-4o-latest,gpt-4o' }
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: { items: [exact, overlapping] } },
  })

  expect(await getEnabledChannelsByModel('gpt-4')).toEqual([exact])
  expect(await getEnabledChannelsByModel('gpt-4o')).toEqual([overlapping])
  expect(await getEnabledChannelsByModel('gpt')).toEqual([])
})
