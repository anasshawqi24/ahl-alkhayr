import React from 'react'
import { Link } from 'react-router-dom'
import { ShieldOff, ArrowRight } from 'lucide-react'

export default function UnauthorizedPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="text-center max-w-sm">
        <div className="w-20 h-20 bg-red-50 rounded-3xl flex items-center justify-center mx-auto mb-6">
          <ShieldOff className="w-10 h-10 text-red-400" />
        </div>
        <h1 className="text-xl font-bold text-gray-800 mb-2">غير مصرح</h1>
        <p className="text-gray-500 text-sm mb-6">ليس لديك صلاحية للوصول إلى هذه الصفحة</p>
        <Link to="/" className="btn-primary btn-sm inline-flex">
          <ArrowRight className="w-4 h-4" />
          <span>العودة للرئيسية</span>
        </Link>
      </div>
    </div>
  )
}
