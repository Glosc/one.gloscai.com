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
import { fireEvent, render, screen } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { Wallet } from '..'
import { RechargeFormCard } from '../components/recharge-form-card'
import { PAYMENT_TYPES } from '../constants'
import { requestPaymentAmount } from '../hooks/use-payment'
import {
  getDefaultPaymentType,
  getMinTopupAmount,
  getPaymentMinimum,
} from '../lib/payment'

it.each([
  [PAYMENT_TYPES.ALIPAY_OFFICIAL, 'alipay', 3],
  [PAYMENT_TYPES.WECHAT_PAY_OFFICIAL, 'wechat-pay', 4],
  [PAYMENT_TYPES.LINUXDO_CREDIT, 'linuxdo-credit', 5],
] as const)(
  'quotes %s at its own minimum using the provider endpoint, not Epay',
  async (type, route, minimum) => {
    const info = {
      enable_online_topup: true,
      min_topup: 30,
      enable_stripe_topup: false,
      stripe_min_topup: 1,
      alipay_min_topup: 3,
      wechat_pay_min_topup: 4,
      linuxdo_credit_min_topup: 5,
      pay_methods: [
        { type: 'alipay', name: 'Epay' },
        { type, name: route },
      ],
      amount_options: [],
      discount: {},
    }
    const post = vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: { success: true, data: '1.25' },
    })
    await expect(requestPaymentAmount(minimum, type)).resolves.toBe(1.25)
    expect(post).toHaveBeenCalledWith(
      `/api/user/${route}/amount`,
      { amount: minimum },
      expect.anything()
    )
    expect(getDefaultPaymentType(info, minimum - 1)).toBeUndefined()
    expect(getDefaultPaymentType(info, minimum)).toBe(type)
    expect(getPaymentMinimum(info, { type, min_topup: 10 })).toBe(10)
  }
)

it('shows LDC only while a lower topup amount selects the credit quote', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    const info = {
      enable_online_topup: true,
      min_topup: 30,
      enable_linuxdo_credit_topup: true,
      linuxdo_credit_min_topup: 5,
      pay_methods: [
        { type: 'alipay', name: 'Epay' },
        { type: 'linuxdo_credit', name: 'Linux Do Credit' },
      ],
    }
    const data = url === '/api/user/topup/info' ? info : []
    return { data: { success: true, data } }
  })
  vi.spyOn(api, 'post').mockImplementation(async (url) => ({
    data: {
      success: true,
      data: url === '/api/user/linuxdo-credit/amount' ? '3.75' : '87.25',
    },
  }))
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Wallet />
    </QueryClientProvider>
  )
  await screen.findByText('87.25')
  const amount = screen.getByRole('spinbutton')
  fireEvent.change(amount, { target: { value: '5' } })
  await screen.findByText('3.75')
  expect(screen.getByText('LDC')).toBeVisible()
  fireEvent.change(amount, { target: { value: '30' } })
  await screen.findByText('87.25')
  expect(screen.queryByText('LDC')).toBeNull()
})

it('allows lower-minimum channels without bypassing the Epay minimum', async () => {
  const i18n = createInstance()
  await i18n
    .use(initReactI18next)
    .init({ lng: 'en', resources: { en: { translation: {} } } })
  const select = vi.fn()
  const stripe = { type: 'stripe', name: 'Stripe' }
  const pancake = { type: 'waffo_pancake', name: 'Pancake', min_topup: 500000 }
  render(
    <I18nextProvider i18n={i18n}>
      <RechargeFormCard
        topupInfo={{
          enable_online_topup: true,
          min_topup: 2500000,
          enable_stripe_topup: true,
          stripe_min_topup: 750000,
          enable_waffo_pancake_topup: true,
          waffo_pancake_min_topup: 500000,
          pay_methods: [{ type: 'alipay', name: 'Alipay' }, stripe, pancake],
          amount_options: [],
          discount: {},
        }}
        presetAmounts={[]}
        selectedPreset={null}
        topupAmount={750000}
        paymentAmount={1.5}
        calculating={false}
        paymentLoading={null}
        redemptionCode=''
        redeeming={false}
        onSelectPreset={vi.fn()}
        onTopupAmountChange={vi.fn()}
        onPaymentMethodSelect={select}
        onRedemptionCodeChange={vi.fn()}
        onRedeem={vi.fn()}
      />
    </I18nextProvider>
  )
  expect(screen.getByRole('button', { name: /Alipay/ })).toBeDisabled()
  expect(screen.getByRole('spinbutton')).toHaveAttribute('min', '500000')
  fireEvent.click(screen.getByRole('button', { name: /Stripe/ }))
  expect(select).toHaveBeenCalledWith(stripe)
  fireEvent.click(screen.getByRole('button', { name: /Pancake/ }))
  expect(select).toHaveBeenCalledWith(pancake)
})

it('quotes an eligible method and preserves higher per-method minima', () => {
  const method = { type: 'alipay', name: 'Alipay', min_topup: 30 }
  const info = {
    enable_online_topup: true,
    min_topup: 10,
    enable_stripe_topup: true,
    stripe_min_topup: 5,
    pay_methods: [method, { type: 'stripe', name: 'Stripe' }],
    amount_options: [],
    discount: {},
  }
  expect(getMinTopupAmount(info)).toBe(30)
  expect(getPaymentMinimum(info, method)).toBe(30)
  expect(getDefaultPaymentType(info, 4)).toBeUndefined()
  expect(getDefaultPaymentType(info, 10)).toBe('stripe')
  expect(getDefaultPaymentType(info, 30)).toBe('alipay')
})

it('uses the separate Waffo buttons for amounts below the default minimum', () => {
  const info = {
    enable_online_topup: true,
    min_topup: 30,
    enable_stripe_topup: false,
    stripe_min_topup: 1,
    enable_waffo_topup: true,
    waffo_min_topup: 3,
    waffo_pay_methods: [{ name: 'Bank' }],
    pay_methods: [{ type: 'alipay', name: 'Alipay' }],
    amount_options: [],
    discount: {},
  }
  expect(getDefaultPaymentType(info, 3)).toBe('waffo')
  expect(getDefaultPaymentType(info, 2)).toBeUndefined()
})
