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
import { useQuery } from '@tanstack/react-query'
import { VChart } from '@visactor/react-vchart'
import { CreditCard, Loader2, UserPlus, Users } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useTheme } from '@/context/theme-provider'
import {
  getUserPaymentTrendData,
  getUserQuotaDataByUsers,
  getUserRegistrationTrendData,
} from '@/features/dashboard/api'
import {
  TIME_GRANULARITY_OPTIONS,
  TIME_RANGE_PRESETS,
} from '@/features/dashboard/constants'
import {
  getDefaultDays,
  getSavedGranularity,
  saveGranularity,
  processUserChartData,
} from '@/features/dashboard/lib'
import type {
  ProcessedUserChartData,
  UserChartsFilters,
} from '@/features/dashboard/types'
import { getPaymentMethodOptions } from '@/features/payment-logs/constants'
import { PAYMENT_TYPES } from '@/features/wallet/constants'
import { requireServerSuccess } from '@/lib/server-error-message'
import { getRollingDateRange, type TimeGranularity } from '@/lib/time'
import { VCHART_OPTION } from '@/lib/vchart'

let themeManagerPromise: Promise<
  (typeof import('@visactor/vchart'))['ThemeManager']
> | null = null

const USER_CHARTS: {
  value: string
  labelKey: string
  specKey: keyof ProcessedUserChartData
  icon: typeof Users
}[] = [
  {
    value: 'rank',
    labelKey: 'User Consumption Ranking',
    specKey: 'spec_user_rank',
    icon: Users,
  },
  {
    value: 'trend',
    labelKey: 'User Consumption Trend',
    specKey: 'spec_user_trend',
    icon: Users,
  },
  {
    value: 'registration',
    labelKey: 'User Registration Trend',
    specKey: 'spec_registration_trend',
    icon: UserPlus,
  },
  {
    value: 'payment',
    labelKey: 'User Payment Trend',
    specKey: 'spec_payment_trend',
    icon: CreditCard,
  },
]

const TOP_USER_LIMIT_OPTIONS = [5, 10, 20, 50]
const PAYMENT_STATUS_OPTIONS = [
  { value: 'success', labelKey: 'Paid' },
  { value: 'all', labelKey: 'All Statuses' },
  { value: 'pending', labelKey: 'Pending' },
  { value: 'failed', labelKey: 'Failed' },
  { value: 'expired', labelKey: 'Expired' },
] as const

interface UserChartsProps {
  filters: UserChartsFilters
  onFiltersChange: (filters: UserChartsFilters) => void
}

export function UserCharts(props: UserChartsProps) {
  const { t } = useTranslation()
  const { resolvedTheme } = useTheme()
  const timeGranularity = props.filters.timeGranularity || getSavedGranularity()
  const selectedRange =
    props.filters.selectedRange || getDefaultDays(timeGranularity)
  const topUserLimit = props.filters.topUserLimit || 10
  const [themeReady, setThemeReady] = useState(false)
  const themeManagerRef = useRef<
    (typeof import('@visactor/vchart'))['ThemeManager'] | null
  >(null)

  const [paymentStatus, setPaymentStatus] = useState('success')
  const [paymentMethod, setPaymentMethod] = useState('all')
  const statusOptions = PAYMENT_STATUS_OPTIONS.map(({ value, labelKey }) => ({
    value,
    label: t(labelKey),
  }))
  const methodOptions = [
    { value: 'all', label: t('All Payment Methods') },
    // The trend endpoint groups Epay methods by provider.
    { value: 'epay', label: t('Epay') },
    ...getPaymentMethodOptions(t).filter(
      ({ value }) =>
        value !== PAYMENT_TYPES.ALIPAY && value !== PAYMENT_TYPES.WECHAT
    ),
    { value: 'balance', label: t('Balance') },
  ]
  const timeRange = useMemo(() => {
    const { start, end } = getRollingDateRange(selectedRange)
    return {
      start_timestamp: Math.floor(start.getTime() / 1000),
      end_timestamp: Math.floor(end.getTime() / 1000),
    }
  }, [selectedRange])

  const handleRangeChange = useCallback(
    (days: number) => {
      props.onFiltersChange({ ...props.filters, selectedRange: days })
    },
    [props]
  )

  const handleGranularityChange = useCallback(
    (g: TimeGranularity) => {
      saveGranularity(g)
      props.onFiltersChange({
        ...props.filters,
        timeGranularity: g,
        selectedRange: getDefaultDays(g),
      })
    },
    [props]
  )

  const handleTopUserLimitChange = useCallback(
    (limit: number) => {
      props.onFiltersChange({ ...props.filters, topUserLimit: limit })
    },
    [props]
  )

  useEffect(() => {
    const updateTheme = async () => {
      setThemeReady(false)
      if (!themeManagerPromise) {
        themeManagerPromise = import('@visactor/vchart').then(
          (m) => m.ThemeManager
        )
      }
      const ThemeManager = await themeManagerPromise
      themeManagerRef.current = ThemeManager
      ThemeManager.setCurrentTheme(resolvedTheme === 'dark' ? 'dark' : 'light')
      setThemeReady(true)
    }
    updateTheme()
  }, [resolvedTheme])

  const { data: userData, isLoading } = useQuery({
    queryKey: ['dashboard', 'user-quota', timeRange],
    queryFn: async () =>
      requireServerSuccess(await getUserQuotaDataByUsers(timeRange)),
    select: (res) => (res.success ? res.data : []),
    staleTime: 60_000,
  })

  const { data: registrationData, isLoading: isRegistrationLoading } = useQuery(
    {
      queryKey: ['dashboard', 'user-registration-trend', timeRange],
      queryFn: () => getUserRegistrationTrendData(timeRange),
      select: (res) => (res.success ? res.data : []),
      staleTime: 60_000,
    }
  )

  const { data: paymentData, isLoading: isPaymentLoading } = useQuery({
    queryKey: [
      'dashboard',
      'user-payment-trend',
      timeRange,
      paymentStatus,
      paymentMethod,
    ],
    queryFn: () =>
      getUserPaymentTrendData({
        ...timeRange,
        status: paymentStatus === 'all' ? undefined : paymentStatus,
        payment_method: paymentMethod === 'all' ? undefined : paymentMethod,
      }),
    select: (res) => (res.success ? res.data : []),
    staleTime: 60_000,
  })

  const loading = isLoading || isRegistrationLoading || isPaymentLoading

  const chartData = useMemo(
    () =>
      processUserChartData(
        isLoading ? [] : (userData ?? []),
        timeGranularity,
        t,
        topUserLimit,
        isRegistrationLoading ? [] : (registrationData ?? []),
        isPaymentLoading ? [] : (paymentData ?? [])
      ),
    [
      userData,
      isLoading,
      registrationData,
      isRegistrationLoading,
      paymentData,
      isPaymentLoading,
      timeGranularity,
      t,
      topUserLimit,
    ]
  )

  return (
    <div className='space-y-3'>
      <div className='flex items-center gap-1.5 overflow-x-auto pb-1 sm:gap-2'>
        <Tabs
          value={String(selectedRange)}
          onValueChange={(value) => handleRangeChange(Number(value))}
          className='shrink-0'
        >
          <TabsList>
            {TIME_RANGE_PRESETS.map((preset) => (
              <TabsTrigger
                key={preset.days}
                value={String(preset.days)}
                className='px-2.5 text-xs'
              >
                {t(preset.label)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <Tabs
          value={timeGranularity}
          onValueChange={(value) =>
            handleGranularityChange(value as TimeGranularity)
          }
          className='shrink-0'
        >
          <TabsList>
            {TIME_GRANULARITY_OPTIONS.map((opt) => (
              <TabsTrigger
                key={opt.value}
                value={opt.value}
                className='px-2.5 text-xs'
              >
                {t(opt.label)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <Tabs
          value={String(topUserLimit)}
          onValueChange={(value) => handleTopUserLimitChange(Number(value))}
          className='shrink-0'
        >
          <TabsList>
            <span className='text-muted-foreground px-2 text-xs font-medium whitespace-nowrap'>
              {t('Top Users')}
            </span>
            {TOP_USER_LIMIT_OPTIONS.map((limit) => (
              <TabsTrigger
                key={limit}
                value={String(limit)}
                className='px-2.5 text-xs'
              >
                {t('Top {{count}}', { count: limit })}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {loading && (
          <Loader2 className='text-muted-foreground size-4 animate-spin' />
        )}
      </div>

      <div className='flex flex-wrap items-center gap-1.5 sm:gap-2'>
        <Select
          items={statusOptions}
          value={paymentStatus}
          onValueChange={(value) => {
            if (value) setPaymentStatus(value)
          }}
        >
          <SelectTrigger
            size='sm'
            className='min-w-32'
            aria-label={t('Status')}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            {statusOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          items={methodOptions}
          value={paymentMethod}
          onValueChange={(value) => {
            if (value) setPaymentMethod(value)
          }}
        >
          <SelectTrigger
            size='sm'
            className='min-w-40'
            aria-label={t('Payment Method')}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            {methodOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className='grid gap-3'>
        {USER_CHARTS.map((chart) => {
          const spec = chartData[chart.specKey]
          const Icon = chart.icon

          return (
            <div
              key={chart.value}
              className='overflow-hidden rounded-lg border'
            >
              <div className='flex w-full items-center gap-2 border-b px-3 py-2 sm:px-5 sm:py-3'>
                <Icon className='text-muted-foreground/60 size-4' />
                <div className='text-sm font-semibold'>{t(chart.labelKey)}</div>
              </div>

              <div className='h-[300px] p-1.5 sm:h-96 sm:p-2'>
                {loading ? (
                  <Skeleton className='h-full w-full' />
                ) : (
                  themeReady &&
                  spec && (
                    <VChart
                      key={`user-${chart.value}-${topUserLimit}-${resolvedTheme}`}
                      spec={{
                        ...spec,
                        theme: resolvedTheme === 'dark' ? 'dark' : 'light',
                        background: 'transparent',
                      }}
                      option={VCHART_OPTION}
                    />
                  )
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
