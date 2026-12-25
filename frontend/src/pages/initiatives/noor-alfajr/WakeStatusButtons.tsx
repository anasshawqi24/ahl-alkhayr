import { cn } from '@/lib/utils'
import type { FajrWakeStatus } from '@/types'

interface WakeStatusButtonsProps {
  value?: FajrWakeStatus | null
  onChange: (status: FajrWakeStatus) => void
  disabled?: boolean
}

const OPTIONS: { status: FajrWakeStatus; label: string; activeClass: string; dotClass: string }[] = [
  {
    status: 'awake',
    label: 'استيقظ',
    activeClass: 'bg-green-600 text-white border-green-600 shadow-sm',
    dotClass: 'bg-green-500',
  },
  {
    status: 'asleep',
    label: 'لم يستيقظ',
    activeClass: 'bg-red-600 text-white border-red-600 shadow-sm',
    dotClass: 'bg-red-500',
  },
  {
    status: 'phone_off',
    label: 'مغلق',
    activeClass: 'bg-amber-400 text-amber-950 border-amber-400 shadow-sm',
    dotClass: 'bg-amber-400',
  },
]

export default function WakeStatusButtons({ value, onChange, disabled }: WakeStatusButtonsProps) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {OPTIONS.map((opt) => {
        const isActive = value === opt.status
        return (
          <button
            key={opt.status}
            type="button"
            disabled={disabled}
            onClick={() => onChange(opt.status)}
            className={cn(
              'py-2 px-2 rounded-xl border text-xs font-bold transition-all active:scale-95 flex items-center justify-center gap-1.5',
              isActive
                ? opt.activeClass
                : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
            )}
          >
            <span
              className={cn(
                'w-2.5 h-2.5 rounded-full shrink-0',
                isActive ? 'bg-white/90' : opt.dotClass
              )}
            />
            <span>{opt.label}</span>
          </button>
        )
      })}
    </div>
  )
}
