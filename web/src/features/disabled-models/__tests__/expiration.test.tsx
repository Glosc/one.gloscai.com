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
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { expect, it, onTestFinished, vi } from 'vitest'

import zhTW from '@/i18n/locales/zh-TW.json'
import zhCN from '@/i18n/locales/zh.json'
import { api } from '@/lib/api'

import { DisabledModels } from '..'

it('translates the selected expiration on first render, selection, and language change', async () => {
  const client = new QueryClient()
  const i18n = createInstance()
  await i18n.init({ lng: 'zhCN', resources: { zhCN, zhTW } })
  const user = userEvent.setup()
  const get = vi.spyOn(api, 'get').mockImplementation(async (url) => {
    let data: unknown = { items: [], total: 0 }
    if (url === '/api/channel/models_enabled') data = []
    if (url === '/api/disabled_model/config') data = { enabled: true }
    return { data: { success: true, data } }
  })
  onTestFinished(() => {
    get.mockRestore()
    client.clear()
  })
  render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <DisabledModels />
      </I18nextProvider>
    </QueryClientProvider>
  )

  expect(screen.getByText('10 分钟')).toBeVisible()
  const trigger = screen.getByRole('combobox', { name: i18n.t('Expires') })
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: '6 小时' }))
  expect(trigger).toHaveTextContent('6 小时')
  await act(() => i18n.changeLanguage('zhTW'))
  expect(trigger).toHaveTextContent('6 小時')
})
