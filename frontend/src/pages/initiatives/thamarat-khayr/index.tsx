import { Routes, Route, Navigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useThamaratContext } from '@/hooks/useThamaratStats'
import ThamaratDashboard from './ThamaratDashboard'
import ContributorsList from './ContributorsList'
import AddDonationPage from './AddDonationPage'
import AddContributorPage from './AddContributorPage'
import SupervisorsView from './SupervisorsView'
import DonationsList from './DonationsList'
import ManageTeamPage from './ManageTeamPage'

export default function ThamaratKhayrRouter() {
  const { hasAccess, isLoading } = useThamaratContext()

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary-600" />
      </div>
    )
  }

  if (!hasAccess) {
    return <Navigate to="/unauthorized" replace />
  }

  return (
    <Routes>
      <Route index element={<ThamaratDashboard />} />
      <Route path="contributors" element={<ContributorsList />} />
      <Route path="contributors/add" element={<AddContributorPage />} />
      <Route path="donations" element={<DonationsList />} />
      <Route path="donations/add" element={<AddDonationPage />} />
      <Route path="supervisors" element={<SupervisorsView />} />
      <Route path="team" element={<ManageTeamPage />} />
    </Routes>
  )
}
