"use client"

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import { useRouter } from 'next/navigation'

interface EmailAddress {
  id: string
  email: string
  name: string
  isActive: boolean
  permissions?: {
    canRead: boolean
    canWrite: boolean
    canManage: boolean
  }
}

interface Agent {
  id: string
  username: string
  name: string
  email?: string
  isActive: boolean
}

interface Team {
  id: string
  name: string
  description?: string
  color?: string
  isActive: boolean
  members?: {
    id: string
    role: string
    agent: Agent
  }[]
}

type FilterType = 'email' | 'agent' | 'team'

interface EmailFilterContextType {
  selectedEmailAddressId: string | null
  setSelectedEmailAddressId: (id: string | null) => void
  selectedAgentId: string | null
  setSelectedAgentId: (id: string | null) => void
  selectedTeamId: string | null
  setSelectedTeamId: (id: string | null) => void
  filterType: FilterType
  setFilterType: (type: FilterType) => void
  emailAddresses: EmailAddress[]
  agents: Agent[]
  teams: Team[]
  loading: boolean
  refreshEmailAddresses: () => Promise<void>
  refreshAgents: () => Promise<void>
  refreshTeams: () => Promise<void>
}

const EmailFilterContext = createContext<EmailFilterContextType | undefined>(undefined)

export function useEmailFilter() {
  const context = useContext(EmailFilterContext)
  if (context === undefined) {
    throw new Error('useEmailFilter must be used within an EmailFilterProvider')
  }
  return context
}

interface EmailFilterProviderProps {
  children: ReactNode
}

export function EmailFilterProvider({ children }: EmailFilterProviderProps) {
  const [selectedEmailAddressId, setSelectedEmailAddressId] = useState<string | null>(null)
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null)
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null)
  const [filterType, setFilterType] = useState<FilterType>('email')
  const [emailAddresses, setEmailAddresses] = useState<EmailAddress[]>([])
  const [agents, setAgents] = useState<Agent[]>([])
  const [teams, setTeams] = useState<Team[]>([])
  const [loading, setLoading] = useState(true)
  const router = useRouter()

  const fetchEmailAddresses = async () => {
    try {
      setLoading(true)

      // Check if we're in admin dashboard context
      const isAdminDashboard = window.location.pathname.startsWith('/admin-dashboard')

      if (isAdminDashboard) {
        // For admin dashboard, try admin endpoint first
        const response = await fetch('/api/admin/email-addresses', {
          credentials: 'include'
        })

        if (response.ok) {
          // Admin authentication successful - use all email addresses
          const data = await response.json()
          setEmailAddresses(data.emailAddresses || [])
          console.log(`🔧 Admin has access to ${data.emailAddresses?.length || 0} email addresses`)
        } else {
          console.error('Failed to fetch email addresses for admin')
          setEmailAddresses([])
        }
      } else {
        // For agent dashboard, try agent endpoint first
        let response = await fetch('/api/agent/email-addresses', {
          credentials: 'include'
        })

        if (response.ok) {
          // Agent authentication successful - use agent-specific email addresses
          const data = await response.json()
          const agentEmailAddresses = data.emailAddresses || []

          // Check if agent has no email access
          if (agentEmailAddresses.length === 0) {
            console.log('⚠️ Agent has no email address access - redirecting to login')
            // Redirect to main page with error message
            router.push('/?error=no_access&message=You do not have access to any email addresses. Please contact your administrator.')
            return
          }

          setEmailAddresses(agentEmailAddresses)
          console.log(`📧 Agent has access to ${agentEmailAddresses.length} email addresses`)
        } else if (response.status === 401) {
          // Agent authentication failed - try admin endpoint as fallback
          response = await fetch('/api/admin/email-addresses', {
            credentials: 'include'
          })

          if (response.ok) {
            // Admin authentication successful - use all email addresses
            const data = await response.json()
            setEmailAddresses(data.emailAddresses || [])
            console.log(`🔧 Admin fallback has access to ${data.emailAddresses?.length || 0} email addresses`)
          } else {
            console.error('Failed to fetch email addresses (both agent and admin failed)')
            setEmailAddresses([])
          }
        } else {
          console.error('Failed to fetch email addresses')
          setEmailAddresses([])
        }
      }
    } catch (error) {
      console.error('Error fetching email addresses:', error)
      setEmailAddresses([])
    } finally {
      setLoading(false)
    }
  }

  const fetchAgents = async () => {
    try {
      // Only admins can fetch agents list
      const response = await fetch('/api/admin/agents', {
        credentials: 'include'
      })

      if (response.ok) {
        const data = await response.json()
        const agentsList = data.agents || []
        setAgents(agentsList.map((agent: any) => ({
          id: agent.id,
          username: agent.username,
          name: agent.name,
          email: agent.email,
          isActive: agent.isActive
        })))
        console.log(`👥 Loaded ${agentsList.length} agents`)
      } else {
        console.log('Failed to fetch agents (admin access required)')
        setAgents([])
      }
    } catch (error) {
      console.error('Error fetching agents:', error)
      setAgents([])
    }
  }

  const fetchTeams = async () => {
    try {
      const response = await fetch('/api/admin/teams', {
        credentials: 'include'
      })

      if (response.ok) {
        const data = await response.json()
        const teamsList = data.teams || []
        setTeams(teamsList)
        console.log(`🏢 Loaded ${teamsList.length} teams`)
      } else {
        console.log('Failed to fetch teams (admin access required)')
        setTeams([])
      }
    } catch (error) {
      console.error('Error fetching teams:', error)
      setTeams([])
    }
  }

  const refreshEmailAddresses = async () => {
    await fetchEmailAddresses()
  }

  const refreshAgents = async () => {
    await fetchAgents()
  }

  const refreshTeams = async () => {
    await fetchTeams()
  }

  useEffect(() => {
    fetchEmailAddresses()
    fetchAgents()
    fetchTeams()
  }, [])

  const value: EmailFilterContextType = {
    selectedEmailAddressId,
    setSelectedEmailAddressId,
    selectedAgentId,
    setSelectedAgentId,
    selectedTeamId,
    setSelectedTeamId,
    filterType,
    setFilterType,
    emailAddresses,
    agents,
    teams,
    loading,
    refreshEmailAddresses,
    refreshAgents,
    refreshTeams
  }

  return (
    <EmailFilterContext.Provider value={value}>
      {children}
    </EmailFilterContext.Provider>
  )
}
