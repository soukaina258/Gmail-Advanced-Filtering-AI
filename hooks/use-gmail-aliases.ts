import { useState, useEffect } from "react"
import { useSession } from "next-auth/react"

export interface GmailAlias {
  sendAsEmail: string
  displayName?: string | null
  replyToAddress?: string | null
  isPrimary?: boolean | null
  isVerified?: boolean | null
  sendAsType?: string | null
  verificationStatus?: "accepted" | "pending" | "unaccepted" | null
}

export function useGmailAliases() {
  const { data: session } = useSession()
  const [aliases, setAliases] = useState<GmailAlias[]>([])
  const [primaryAlias, setPrimaryAlias] = useState<GmailAlias | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fetchAliases = async () => {
      if (!session?.accessToken) {
        console.log("🔍 Gmail Aliases: No access token available")
        setLoading(false)
        return
      }

      try {
        console.log("📥 Gmail Aliases: Fetching aliases...")
        setLoading(true)
        setError(null)
        
        const response = await fetch("/api/gmail-aliases", {
          headers: {
            Authorization: `Bearer ${session.accessToken}`
          }
        })
        
        console.log(`📥 Gmail Aliases: API response status ${response.status}`)
        
        if (!response.ok) {
          const errorText = await response.text()
          console.error(`❌ Gmail Aliases: Failed to fetch aliases - ${response.status}: ${errorText}`)
          throw new Error(`Failed to fetch Gmail aliases: ${response.status}`)
        }
        
        const data = await response.json()
        console.log(`✅ Gmail Aliases: Successfully fetched ${data.aliases?.length || 0} aliases`)
        console.log("📋 Gmail Aliases: Raw data:", data)
        
        setAliases(data.aliases || [])
        
        // Find the primary alias
        const primary = data.aliases?.find((alias: GmailAlias) => alias.isPrimary)
        setPrimaryAlias(primary || data.aliases?.[0] || null)
        
        console.log("📌 Gmail Aliases: Primary alias set to", primary?.sendAsEmail || "none")
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : "Failed to fetch Gmail aliases"
        setError(errorMessage)
        console.error("🔥 Gmail Aliases: Error fetching Gmail aliases:", err)
      } finally {
        setLoading(false)
        console.log("🏁 Gmail Aliases: Finished fetching aliases")
      }
    }

    console.log("🔄 Gmail Aliases: Initializing hook...")
    fetchAliases()
  }, [session?.accessToken])

  return {
    aliases,
    primaryAlias,
    loading,
    error
  }
}