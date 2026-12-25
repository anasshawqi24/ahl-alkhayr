import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { Currency, SHARE_AMOUNT_YER, calculateShares, formatShares, convertToYER } from '@/types'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// تنسيق الأرقام بالعربي
export function formatNumber(num: number, decimals = 0): string {
  return num.toLocaleString('ar-YE', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}

// تنسيق المبلغ مع العملة
export function formatAmount(amount: number, currency: Currency): string {
  const symbols: Record<Currency, string> = {
    YER: 'ر.ي',
    SAR: 'ر.س',
    USD: '$',
  }
  return `${formatNumber(amount)} ${symbols[currency]}`
}

// حساب وعرض الأسهم
export function getShareDisplay(amount: number, currency: Currency): string {
  const shares = calculateShares(amount, currency)
  const sharesStr = formatShares(shares)
  if (shares === 1) return `${sharesStr} سهم`
  if (shares < 1) return `${sharesStr} سهم`
  if (shares >= 2 && shares <= 10 && shares === Math.floor(shares)) return `${sharesStr} أسهم`
  return `${sharesStr} سهم`
}

// حساب النسبة المئوية
export function getPercentage(value: number, total: number): number {
  if (total === 0) return 0
  return Math.round((value / total) * 100)
}

// تنسيق التاريخ
export function formatDate(date: string | Date, includeTime = false): string {
  const d = typeof date === 'string' ? new Date(date) : date
  if (includeTime) {
    return d.toLocaleString('ar-YE', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }
  return d.toLocaleDateString('ar-YE', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

// الفرق بالأيام بين تاريخين
export function daysDiff(date1: Date, date2: Date): number {
  const diff = Math.abs(date2.getTime() - date1.getTime())
  return Math.floor(diff / (1000 * 60 * 60 * 24))
}

// هل مر شهر؟
export function hasMonthPassed(date: string | null): boolean {
  if (!date) return true
  const lastDonation = new Date(date)
  const now = new Date()
  return daysDiff(lastDonation, now) >= 30
}

// تحويل لأرقام لاتينية
export function toLatinNumerals(str: string): string {
  const arabicNumerals = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩']
  return str.replace(/[٠-٩]/g, (d) => arabicNumerals.indexOf(d).toString())
}

// تقصير النص
export function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) return str
  return str.slice(0, maxLength) + '...'
}

// الحصول على أحرف الاسم
export function getInitials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
}

// لون النسبة (أحمر إذا < 100% وأخضر إذا >= 100%)
export function getPercentageColor(percentage: number): {
  text: string
  bg: string
  badge: string
} {
  if (percentage >= 100) {
    return { text: 'text-green-700', bg: 'bg-green-500', badge: 'badge-green' }
  }
  if (percentage >= 70) {
    return { text: 'text-yellow-700', bg: 'bg-yellow-500', badge: 'badge-yellow' }
  }
  return { text: 'text-red-700', bg: 'bg-red-500', badge: 'badge-red' }
}

export { calculateShares, formatShares, convertToYER }
export { SHARE_AMOUNT_YER }
