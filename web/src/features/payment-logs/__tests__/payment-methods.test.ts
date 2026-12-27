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
import { createInstance } from 'i18next'
import { expect, it } from 'vitest'

import { getPaymentMethodLabelKey, getPaymentMethodOptions } from '../constants'

it('offers each official payment method under its order label and backend filter value', async () => {
  const i18n = createInstance()
  await i18n.init({ lng: 'en', resources: { en: { translation: {} } } })
  const options = getPaymentMethodOptions(i18n.t)
  for (const [value, label] of [
    ['alipay_official', 'Alipay Official'],
    ['wechat_pay_official', 'WeChat Pay Official'],
    ['linuxdo_credit', 'LINUX DO Credit'],
  ]) {
    expect(options).toContainEqual({ value, label })
    expect(getPaymentMethodLabelKey(value)).toBe(label)
  }
  expect(getPaymentMethodLabelKey('custom-gateway')).toBe('custom-gateway')
})
