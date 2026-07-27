import { Navigate } from 'react-router-dom'

/** Legacy route — redirects to the Migration Center. */
export function ProductImportWizardPage() {
  return <Navigate to="/admin/migration" replace />
}
