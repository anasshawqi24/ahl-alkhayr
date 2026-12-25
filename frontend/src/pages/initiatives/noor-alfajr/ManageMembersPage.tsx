import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, Plus, Edit2, Trash2, Loader2, X, Search } from 'lucide-react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useNoorContext } from '@/hooks/useNoorAlFajr'
import { toLatinNumerals } from '@/lib/utils'
import type { FajrMember, Profile } from '@/types'
import toast from 'react-hot-toast'

export default function ManageMembersPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { initiative, isDirector } = useNoorContext() // فقط المدير ومدير المبادرة يحذفون؛ النائب يضيف ويعدّل دون حذف
  const queryClient = useQueryClient()

  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingMember, setEditingMember] = useState<FajrMember | null>(null)
  const [form, setForm] = useState({ full_name: '', phone: '', supervisor_id: '', notes: '' })
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  const { data: members = [], isLoading } = useQuery({
    queryKey: ['fajr-all-members', initiative?.id],
    queryFn: async () => {
      if (!initiative) return []
      const { data } = await supabase
        .from('fajr_members')
        .select('*')
        .eq('initiative_id', initiative.id)
        .eq('is_active', true)
        .order('full_name')
      return (data ?? []) as FajrMember[]
    },
    enabled: !!initiative,
  })

  // جلب مشرفي مبادرة نور الفجر فقط (معزول عن باقي المبادرات)
  const { data: supervisors = [] } = useQuery({
    queryKey: ['noor-supervisors-dropdown', initiative?.id],
    queryFn: async () => {
      if (!initiative) return []
      const { data } = await supabase
        .from('initiative_members')
        .select('user_id, profiles!initiative_members_user_id_fkey(id, full_name, role)')
        .eq('initiative_id', initiative.id)
        .eq('is_active', true)

      return (data ?? [])
        .map((m) => m.profiles as unknown as Profile | null)
        .filter((p): p is Profile => Boolean(p))
        .sort((a, b) => a.full_name.localeCompare(b.full_name, 'ar'))
    },
    enabled: !!initiative,
  })

  const supNameMap = new Map(supervisors.map((s) => [s.id, s.full_name]))

  const openAdd = () => {
    setEditingMember(null)
    setForm({ full_name: '', phone: '', supervisor_id: supervisors[0]?.id ?? user?.id ?? '', notes: '' })
    setShowForm(true)
  }

  const openEdit = (m: FajrMember) => {
    setEditingMember(m)
    setForm({
      full_name: m.full_name,
      phone: m.phone ?? '',
      supervisor_id: m.supervisor_id,
      notes: m.notes ?? '',
    })
    setShowForm(true)
  }

  const saveMember = useMutation({
    mutationFn: async () => {
      if (!initiative || !user) throw new Error('البيانات غير مكتملة')
      if (!form.full_name.trim() || !form.supervisor_id) {
        throw new Error('الاسم والمشرف المسؤول مطلوبان')
      }

      const payload = {
        initiative_id: initiative.id,
        full_name: form.full_name.trim(),
        phone: form.phone.trim() ? toLatinNumerals(form.phone).trim() : null,
        supervisor_id: form.supervisor_id,
        notes: form.notes.trim() || null,
      }

      if (editingMember) {
        const { error } = await supabase
          .from('fajr_members')
          .update(payload)
          .eq('id', editingMember.id)
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('fajr_members')
          .insert({ ...payload, created_by: user.id, is_active: true })
        if (error) throw error
      }
    },
    onSuccess: () => {
      toast.success(editingMember ? 'تم تعديل العضو ✅' : 'تمت إضافة العضو ✅')
      queryClient.invalidateQueries({ queryKey: ['fajr-all-members'] })
      queryClient.invalidateQueries({ queryKey: ['fajr-my-members'] })
      queryClient.invalidateQueries({ queryKey: ['noor-groups'] })
      setShowForm(false)
      setEditingMember(null)
    },
    onError: (err: Error) => toast.error(err.message || 'حدث خطأ'),
  })

  const deleteMember = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('fajr_members').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('تم حذف العضو')
      setConfirmDeleteId(null)
      queryClient.invalidateQueries({ queryKey: ['fajr-all-members'] })
      queryClient.invalidateQueries({ queryKey: ['noor-groups'] })
    },
    onError: (err: Error) => toast.error(err.message || 'الحذف متاح للمدير فقط'),
  })

  const filtered = members.filter(
    (m) => m.full_name.includes(search) || (m.phone && m.phone.includes(search))
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="p-2 rounded-xl hover:bg-gray-100 transition-colors">
          <ChevronRight className="w-5 h-5 text-gray-600" />
        </button>
        <div className="flex-1">
          <h2 className="text-lg font-bold text-gray-800">إدارة أعضاء نور الفجر</h2>
          <p className="text-xs text-gray-500">{members.length} عضو مسجل</p>
        </div>
        <button onClick={openAdd} className="btn-primary btn-sm">
          <Plus className="w-4 h-4" />
          <span>إضافة عضو</span>
        </button>
      </div>

      {showForm && (
        <div className="card border-primary-200 bg-primary-50/30 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-gray-800">
              {editingMember ? 'تعديل بيانات العضو' : 'إضافة عضو جديد'}
            </h3>
            <button onClick={() => setShowForm(false)} className="p-1 text-gray-400">
              <X className="w-4 h-4" />
            </button>
          </div>

          <input
            type="text"
            placeholder="اسم العضو *"
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            className="input"
          />
          <input
            type="tel"
            placeholder="رقم الجوال (للاتصال به وقت الفجر)"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="input num-ltr text-left"
            dir="ltr"
          />
          <div>
            <label className="label">المشرف المسؤول *</label>
            <select
              value={form.supervisor_id}
              onChange={(e) => setForm({ ...form, supervisor_id: e.target.value })}
              className="input"
            >
              <option value="">اختر المشرف...</option>
              {supervisors.map((s) => (
                <option key={s.id} value={s.id}>{s.full_name}</option>
              ))}
            </select>
          </div>
          <input
            type="text"
            placeholder="ملاحظات (اختياري)"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            className="input"
          />
          <button
            onClick={() => saveMember.mutate()}
            disabled={saveMember.isPending}
            className="btn-primary w-full"
          >
            {saveMember.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'حفظ ✅'}
          </button>
        </div>
      )}

      <div className="relative">
        <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="text"
          placeholder="ابحث بالاسم أو الجوال..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="input pr-10"
        />
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => <div key={i} className="card animate-pulse h-16 bg-gray-100" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="card text-center py-12 text-gray-400 text-sm">
          لا يوجد أعضاء بعد — اضغط "إضافة عضو"
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((m) => (
            <div key={m.id} className="card flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-bold text-sm text-gray-800 truncate">{m.full_name}</p>
                <p className="text-xs text-gray-500">
                  المشرف: {supNameMap.get(m.supervisor_id) ?? 'غير محدد'}
                  {m.phone ? ` · ${m.phone}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => openEdit(m)}
                  className="p-2 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100"
                  title="تعديل"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                {isDirector && (
                  confirmDeleteId === m.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        onClick={() => deleteMember.mutate(m.id)}
                        disabled={deleteMember.isPending}
                        className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-red-600 text-white hover:bg-red-700"
                      >
                        تأكيد
                      </button>
                      <button
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 rounded-xl text-xs text-gray-600 hover:bg-gray-200"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmDeleteId(m.id)}
                      className="p-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100"
                      title="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
