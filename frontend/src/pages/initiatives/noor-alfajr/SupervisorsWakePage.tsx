import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, Phone, Calendar } from 'lucide-react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useNoorContext, getTodayDateString } from '@/hooks/useNoorAlFajr'
import WakeStatusButtons from './WakeStatusButtons'
import type { FajrSupervisorWakeLog, FajrWakeStatus, InitiativeRole } from '@/types'
import toast from 'react-hot-toast'

interface StaffItem {
  id: string
  full_name: string
  phone: string | null
  noor_role: string
}

const ROLE_BADGE: Record<string, string> = {
  deputy: 'نائب المدير',
  general_supervisor: 'مشرف عام',
  supervisor: 'مشرف',
}

export default function SupervisorsWakePage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { initiative, isDirector } = useNoorContext()
  const queryClient = useQueryClient()
  const [selectedDate, setSelectedDate] = useState(getTodayDateString())

  // جلب المشرفين (+ النائب للمدير والمدير العام)
  const { data: staff = [], isLoading } = useQuery({
    queryKey: ['noor-staff-wake-list', initiative?.id, isDirector],
    queryFn: async () => {
      if (!initiative) return []

      const allowedRoles: InitiativeRole[] = isDirector
        ? ['deputy', 'general_supervisor', 'supervisor']
        : ['general_supervisor', 'supervisor']

      const { data: members } = await supabase
        .from('initiative_members')
        .select('user_id, role, profiles!initiative_members_user_id_fkey(full_name, phone, is_active)')
        .eq('initiative_id', initiative.id)
        .in('role', allowedRoles)
        .eq('is_active', true)

      const list: StaffItem[] = []
      const seen = new Set<string>()
      for (const m of members ?? []) {
        const p = m.profiles as unknown as { full_name: string; phone: string | null; is_active: boolean } | null
        if (p && p.is_active && !seen.has(m.user_id)) {
          seen.add(m.user_id)
          list.push({
            id: m.user_id,
            full_name: p.full_name,
            phone: p.phone,
            noor_role: m.role,
          })
        }
      }

      return list
    },
    enabled: !!initiative,
  })

  // جلب سجلات استيقاظ المشرفين لليوم
  const { data: logs = [] } = useQuery({
    queryKey: ['fajr-supervisor-wake-logs', initiative?.id, selectedDate],
    queryFn: async () => {
      if (!initiative) return []
      const { data } = await supabase
        .from('fajr_supervisor_wake_logs')
        .select('*')
        .eq('initiative_id', initiative.id)
        .eq('log_date', selectedDate)
      return (data ?? []) as FajrSupervisorWakeLog[]
    },
    enabled: !!initiative,
  })

  const statusMap = new Map<string, FajrWakeStatus>()
  for (const log of logs) {
    statusMap.set(log.target_user_id, log.status)
  }

  const setStaffWake = useMutation({
    mutationFn: async ({ targetUserId, status }: { targetUserId: string; status: FajrWakeStatus }) => {
      if (!initiative || !user) throw new Error('البيانات غير مكتملة')
      const { error } = await supabase
        .from('fajr_supervisor_wake_logs')
        .upsert(
          {
            initiative_id: initiative.id,
            target_user_id: targetUserId,
            log_date: selectedDate,
            status,
            recorded_by: user.id,
          },
          { onConflict: 'initiative_id,target_user_id,log_date' }
        )
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fajr-supervisor-wake-logs', initiative?.id, selectedDate] })
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر الحفظ'),
  })

  const awakeCount = staff.filter((s) => statusMap.get(s.id) === 'awake').length
  const asleepCount = staff.filter((s) => statusMap.get(s.id) === 'asleep').length
  const phoneOffCount = staff.filter((s) => statusMap.get(s.id) === 'phone_off').length

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button onClick={() => navigate(-1)} className="p-2 rounded-xl hover:bg-gray-100 transition-colors">
            <ChevronRight className="w-5 h-5 text-gray-600" />
          </button>
          <div>
            <h2 className="text-lg font-bold text-gray-800">متابعة استيقاظ المشرفين</h2>
            <p className="text-xs text-gray-500">تسجيل استيقاظ المشرفين لصلاة الفجر</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-xl px-2.5 py-1.5">
          <Calendar className="w-4 h-4 text-gray-400" />
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="text-xs bg-transparent focus:outline-none num-ltr"
            dir="ltr"
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="card p-3 text-center bg-green-50 border-green-100">
          <p className="text-lg font-bold text-green-700 num-ltr">{awakeCount}</p>
          <p className="text-xs text-green-700">استيقظ</p>
        </div>
        <div className="card p-3 text-center bg-red-50 border-red-100">
          <p className="text-lg font-bold text-red-700 num-ltr">{asleepCount}</p>
          <p className="text-xs text-red-700">لم يستيقظ</p>
        </div>
        <div className="card p-3 text-center bg-amber-50 border-amber-100">
          <p className="text-lg font-bold text-amber-700 num-ltr">{phoneOffCount}</p>
          <p className="text-xs text-amber-700">مغلق</p>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="card animate-pulse h-24 bg-gray-100" />)}
        </div>
      ) : staff.length === 0 ? (
        <div className="card text-center py-12 text-gray-400">
          <p>لا يوجد مشرفون مسجلون في نور الفجر بعد</p>
        </div>
      ) : (
        <div className="space-y-3">
          {staff.map((person) => (
            <div key={person.id} className="card space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-sm text-gray-800 truncate">{person.full_name}</p>
                    <span className="badge badge-blue text-[10px]">
                      {ROLE_BADGE[person.noor_role] ?? person.noor_role}
                    </span>
                  </div>
                </div>
                {person.phone && (
                  <a href={`tel:${person.phone}`} className="btn-secondary btn-sm shrink-0 text-primary-700">
                    <Phone className="w-3.5 h-3.5" />
                    <span className="num-ltr">{person.phone}</span>
                  </a>
                )}
              </div>

              <WakeStatusButtons
                value={statusMap.get(person.id)}
                onChange={(status) => setStaffWake.mutate({ targetUserId: person.id, status })}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
