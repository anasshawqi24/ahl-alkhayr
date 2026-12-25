import React, { useState } from 'react'
import { Heart, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import SuggestFamilyModal from './SuggestFamilyModal'

interface Props {
  variant?: 'card' | 'banner' | 'button'
}

export default function SuggestFamilyButton({ variant = 'button' }: Props) {
  const [open, setOpen] = useState(false)

  if (variant === 'card') {
    return (
      <>
        <button
          onClick={() => setOpen(true)}
          className="card flex items-center gap-3 hover:shadow-md transition-shadow active:scale-98 text-right w-full"
        >
          <div className="w-10 h-10 bg-red-50 rounded-xl flex items-center justify-center shrink-0">
            <Heart className="w-5 h-5 text-red-500 fill-red-500" />
          </div>
          <span className="font-medium text-sm text-gray-700">اقتراح أسرة محتاجة</span>
        </button>
        <SuggestFamilyModal isOpen={open} onClose={() => setOpen(false)} />
      </>
    )
  }

  if (variant === 'banner') {
    return (
      <>
        <button
          onClick={() => setOpen(true)}
          className="w-full bg-gradient-to-l from-red-500 to-rose-600 rounded-2xl p-4 flex items-center gap-4 text-white active:scale-98 transition-all shadow-sm"
        >
          <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center shrink-0">
            <Heart className="w-5 h-5 fill-white" />
          </div>
          <div className="text-right flex-1">
            <p className="font-bold text-sm">اقتراح أسرة محتاجة</p>
            <p className="text-red-100 text-xs">ساهم في مساعدة من يحتاج</p>
          </div>
          <Plus className="w-5 h-5 text-white/80 shrink-0" />
        </button>
        <SuggestFamilyModal isOpen={open} onClose={() => setOpen(false)} />
      </>
    )
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={cn(
          'btn bg-red-50 text-red-600 hover:bg-red-100 border border-red-200 gap-2'
        )}
      >
        <Heart className="w-4 h-4 fill-red-500" />
        <span>اقتراح أسرة</span>
      </button>
      <SuggestFamilyModal isOpen={open} onClose={() => setOpen(false)} />
    </>
  )
}
