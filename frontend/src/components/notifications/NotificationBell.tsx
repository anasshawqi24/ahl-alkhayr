import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, CheckCheck, X } from 'lucide-react'
import { useNotifications } from '@/hooks/useNotifications'
import { cn, formatDate } from '@/lib/utils'
import type { Notification } from '@/types'

export default function NotificationBell() {
  const navigate = useNavigate()
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications()
  const [open, setOpen] = useState(false)

  const handleNotificationClick = async (n: Notification) => {
    if (!n.is_read) {
      await markAsRead(n.id)
    }
    setOpen(false)
    if (n.related_entity_type === 'family' && n.related_entity_id) {
      navigate(`/families/${n.related_entity_id}`)
    } else if (n.related_entity_type === 'contributor') {
      navigate('/initiatives/thamarat-khayr/contributors')
    }
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="relative p-2 rounded-xl text-gray-600 hover:bg-gray-100 transition-colors"
        aria-label="الإشعارات"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 w-4 h-4 bg-red-500 text-white text-[10px]
                           rounded-full flex items-center justify-center font-bold leading-none">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="fixed sm:absolute left-4 right-4 sm:right-auto sm:left-0 top-16 sm:top-12 sm:w-80 bg-white rounded-2xl shadow-2xl border border-gray-100 z-50 max-h-[70vh] flex flex-col overflow-hidden">
            <div className="p-3.5 border-b border-gray-100 flex items-center justify-between">
              <h4 className="font-bold text-sm text-gray-800">الإشعارات</h4>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    onClick={() => markAllAsRead()}
                    className="text-xs text-primary-600 hover:text-primary-700 flex items-center gap-1 font-medium"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>قراءة الكل</span>
                  </button>
                )}
                <button onClick={() => setOpen(false)} className="p-1 text-gray-400 hover:text-gray-600">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-gray-100">
              {notifications.length === 0 ? (
                <div className="py-10 text-center text-gray-400 text-sm">
                  لا توجد إشعارات حاليًا
                </div>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n.id}
                    onClick={() => handleNotificationClick(n)}
                    className={cn(
                      'w-full text-right p-3.5 hover:bg-gray-50 transition-colors block',
                      !n.is_read && 'bg-primary-50/40'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <p className="font-bold text-xs text-gray-800">{n.title}</p>
                      {!n.is_read && <span className="w-2 h-2 rounded-full bg-primary-600 shrink-0 mt-1" />}
                    </div>
                    <p className="text-xs text-gray-600 leading-relaxed">{n.message}</p>
                    <p className="text-[10px] text-gray-400 mt-1">{formatDate(n.created_at, true)}</p>
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
