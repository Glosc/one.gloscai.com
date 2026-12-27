import type { TFunction } from 'i18next'

import type { StatusVariant } from '@/components/status-badge'
import { PAYMENT_TYPES } from '@/features/wallet/constants'
import { getPaymentMethodName } from '@/features/wallet/lib/billing'

export const PAYMENT_LOG_STATUS_VALUES = [
  'pending',
  'success',
  'failed',
  'expired',
] as const

export const PAYMENT_METHOD_VALUES = [
  PAYMENT_TYPES.STRIPE,
  PAYMENT_TYPES.CREEM,
  PAYMENT_TYPES.WAFFO,
  PAYMENT_TYPES.WAFFO_PANCAKE,
  PAYMENT_TYPES.ALIPAY,
  PAYMENT_TYPES.WECHAT,
  PAYMENT_TYPES.ALIPAY_OFFICIAL,
  PAYMENT_TYPES.WECHAT_PAY_OFFICIAL,
  PAYMENT_TYPES.LINUXDO_CREDIT,
] as const

export const PAYMENT_LOG_STATUSES: Record<
  string,
  { labelKey: string; variant: StatusVariant }
> = {
  pending: { labelKey: 'Pending', variant: 'warning' },
  success: { labelKey: 'Success', variant: 'success' },
  failed: { labelKey: 'Failed', variant: 'danger' },
  expired: { labelKey: 'Expired', variant: 'neutral' },
}

export function getPaymentLogStatusOptions(t: TFunction) {
  return PAYMENT_LOG_STATUS_VALUES.map((status) => ({
    label: t(PAYMENT_LOG_STATUSES[status].labelKey),
    value: status,
  }))
}

export function getPaymentMethodOptions(t: TFunction) {
  return PAYMENT_METHOD_VALUES.map((method) => ({
    label: t(getPaymentMethodName(method)),
    value: method,
  }))
}

export { getPaymentMethodName as getPaymentMethodLabelKey }

export function getPaymentLogStatusConfig(status: string): {
  labelKey: string
  variant: StatusVariant
} {
  return (
    PAYMENT_LOG_STATUSES[status] ?? { labelKey: status, variant: 'neutral' }
  )
}
