import { Routes, Route, Navigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useNoorContext } from '@/hooks/useNoorAlFajr'
import NoorDashboard from './NoorDashboard'
import DailyWakeUpPage from './DailyWakeUpPage'
import SupervisorsWakePage from './SupervisorsWakePage'
import GroupsStatsPage from './GroupsStatsPage'
import ManageMembersPage from './ManageMembersPage'
import ManageSupervisorsPage from './ManageSupervisorsPage'
import GeneralSupervisorPage from './GeneralSupervisorPage'

export default function NoorAlFajrRouter() {
  const { hasAccess, isLoading } = useNoorContext()

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-amber-600" />
      </div>
    )
  }

  if (!hasAccess) {
    return <Navigate to="/unauthorized" replace />
  }

  return (
    <Routes>
      <Route index element={<NoorDashboard />} />
      <Route path="wake-up" element={<DailyWakeUpPage />} />
      <Route path="supervisors-wake" element={<SupervisorsWakePage />} />
      <Route path="groups" element={<GroupsStatsPage />} />
      <Route path="members" element={<ManageMembersPage />} />
      <Route path="manage-supervisors" element={<ManageSupervisorsPage />} />
      <Route path="general-supervisor" element={<GeneralSupervisorPage />} />
    </Routes>
  )
}
