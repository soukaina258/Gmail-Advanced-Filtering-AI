"use client"

import { useState, useEffect } from "react"
import { useSession } from "next-auth/react"
import { useToast } from "@/components/ui/use-toast"

export function useSignature() {
  const [signature, setSignature] = useState<string>("")
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const { data: session } = useSession()
  const { toast } = useToast()

  // Load signature on mount
  useEffect(() => {
    if (session?.user?.email) {
      loadSignature()
    }
  }, [session?.user?.email])

  const loadSignature = async () => {
    if (!session?.user?.email) return

    setIsLoading(true)
    try {
      const response = await fetch(`/api/signature?email=${encodeURIComponent(session.user.email)}`)
      if (response.ok) {
        const data = await response.json()
        console.log("✅ Loaded signature:", data.signature)
        setSignature(data.signature || "")
      } else {
        console.error("❌ Failed to load signature")
        setSignature("")
      }
    } catch (error) {
      console.error("❌ Error loading signature:", error)
    } finally {
      setIsLoading(false)
    }
  }

  const saveSignature = async (newSignature: string) => {
    if (!session?.user?.email) {
      toast({
        title: "Error",
        description: "You must be logged in to save a signature.",
        variant: "destructive",
      })
      return false
    }

    setIsSaving(true)
    try {
      const response = await fetch("/api/signature", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: session.user.email,
          signature: newSignature,
        }),
      })

      if (response.ok) {
        setSignature(newSignature)
        console.log("✅ Signature saved:", newSignature)
        toast({
          title: "Success",
          description: "Email signature saved successfully.",
        })
        return true
      } else {
        const errorData = await response.json()
        throw new Error(errorData.error || "Failed to save signature")
      }
    } catch (error) {
      console.error("❌ Error saving signature:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to save signature.",
        variant: "destructive",
      })
      return false
    } finally {
      setIsSaving(false)
    }
  }

  const formatSignatureForEmail = (messageBody: string) => {
    if (!signature.trim()) return messageBody
    const formattedSignature = `\n\n--\n${signature}`
    return messageBody + formattedSignature
  }

  return {
    signature,
    isLoading,
    isSaving,
    saveSignature,
    formatSignatureForEmail,
    refreshSignature: loadSignature, // 🔁 External call to force re-fetch
  }
}
