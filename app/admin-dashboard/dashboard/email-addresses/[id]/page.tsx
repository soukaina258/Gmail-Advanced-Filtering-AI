"use client"

import { useEffect } from "react"
import { useParams, useRouter } from "next/navigation"

export default function EmailAddressDetailPage() {
  const params = useParams()
  const router = useRouter()
  const emailAddressId = params.id as string

  useEffect(() => {
    // Redirect to the agents management page for this email address
    router.replace(`/admin-dashboard/dashboard/email-addresses/${emailAddressId}/agents`)
  }, [emailAddressId, router])

  return (
    <div className="flex items-center justify-center min-h-[200px]">
      <div className="text-center">
        <p className="text-muted-foreground">Redirecting to agent management...</p>
      </div>
    </div>
  )
}
