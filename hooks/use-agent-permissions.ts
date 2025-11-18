import { useState, useEffect } from "react"
import { useSession } from "next-auth/react"

interface AgentPermissions {
  canCreateTemplates: boolean
  canAddCategories: boolean
  canAddSignature: boolean
  isAgent: boolean
  loading: boolean
}

export function useAgentPermissions(): AgentPermissions {
  const { data: session } = useSession()
  const [permissions, setPermissions] = useState<AgentPermissions>({
    canCreateTemplates: true, // Default to true for regular users
    canAddCategories: true,
    canAddSignature: true,
    isAgent: false,
    loading: true
  })

  useEffect(() => {
    const checkPermissions = async () => {
      try {
        // Check if this is an agent by trying to get agent permissions
        const response = await fetch('/api/agent/permissions', {
          method: 'GET',
          credentials: 'include'
        })

        if (response.ok) {
          const data = await response.json()
          setPermissions({
            canCreateTemplates: data.canCreateTemplates || false,
            canAddCategories: data.canAddCategories || false,
            canAddSignature: data.canAddSignature || false,
            isAgent: true,
            loading: false
          })
        } else if (response.status === 401 || response.status === 403) {
          // Not an agent, assume regular user with all permissions
          setPermissions({
            canCreateTemplates: true,
            canAddCategories: true,
            canAddSignature: true,
            isAgent: false,
            loading: false
          })
        } else {
          // Error occurred, default to no permissions for safety
          setPermissions({
            canCreateTemplates: false,
            canAddCategories: false,
            canAddSignature: false,
            isAgent: false,
            loading: false
          })
        }
      } catch (error) {
        console.error('Error checking agent permissions:', error)
        // Default to no permissions for safety
        setPermissions({
          canCreateTemplates: false,
          canAddCategories: false,
          canAddSignature: false,
          isAgent: false,
          loading: false
        })
      }
    }

    if (session) {
      checkPermissions()
    } else {
      setPermissions({
        canCreateTemplates: false,
        canAddCategories: false,
        canAddSignature: false,
        isAgent: false,
        loading: false
      })
    }
  }, [session])

  return permissions
}
