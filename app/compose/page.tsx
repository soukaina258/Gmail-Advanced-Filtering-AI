"use client"

import { ComposeEmail } from "@/components/compose-email"
import { useSession } from "next-auth/react"
import { useRouter } from "next/navigation"
import { useEffect } from "react"

export default function ComposePage() {
  const { data: session, status } = useSession()
  const router = useRouter()
  
  // Redirect to login if not authenticated
  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/")
    }
  }, [status, router])
  
  
  // Show compose form if authenticated
  if (status === "authenticated") {
    return (
      <div className="min-h-screen bg-[#1a1f36] text-[#e6e8f0] py-8 px-4">
        <div className="max-w-3xl mx-auto">
          <h1 className="text-2xl font-bold mb-6 text-[#e6e8f0]">Compose New Email</h1>
          <ComposeEmail />
        </div>
      </div>
    )
  }
  
  return null
}