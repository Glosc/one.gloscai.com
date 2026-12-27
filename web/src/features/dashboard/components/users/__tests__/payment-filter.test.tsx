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
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { UserCharts } from '../user-charts'

// jsdom does not implement the canvas renderer used by VChart.
vi.mock('@visactor/react-vchart', () => ({ VChart: () => null }))
vi.mock('@visactor/vchart', () => ({
  ThemeManager: { setCurrentTheme: vi.fn() },
}))

it('filters the payment trend by LINUX DO Credit and keeps its label after selection', async () => {
  const user = userEvent.setup()
  const get = vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: [] },
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <UserCharts
        filters={{ timeGranularity: 'day', selectedRange: 7, topUserLimit: 10 }}
        onFiltersChange={vi.fn()}
      />
    </QueryClientProvider>
  )

  const method = screen.getByRole('combobox', { name: 'Payment Method' })
  expect(method).toHaveTextContent('All Payment Methods')
  expect(screen.getByRole('combobox', { name: 'Status' })).toHaveTextContent(
    'Paid'
  )
  await user.click(method)
  expect(await screen.findByRole('option', { name: 'Epay' })).toBeVisible()
  expect(screen.getByRole('option', { name: 'Alipay Official' })).toBeVisible()
  expect(
    screen.getByRole('option', { name: 'WeChat Pay Official' })
  ).toBeVisible()
  await user.click(
    await screen.findByRole('option', { name: 'LINUX DO Credit' })
  )
  expect(method).toHaveTextContent('LINUX DO Credit')
  await waitFor(() =>
    expect(get).toHaveBeenCalledWith('/api/data/users/payment-trend', {
      params: expect.objectContaining({ payment_method: 'linuxdo_credit' }),
    })
  )
})
