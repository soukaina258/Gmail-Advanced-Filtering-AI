"use client"
import { useState, useEffect } from "react"
import { useParams, useRouter } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { ArrowLeft, Edit, Mail, User, Calendar, Activity, BarChart3 } from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { Skeleton } from "@/components/ui/skeleton"

interface AgentDetails {
  id: string
  username: string
  name: string
  email?: string
  isActive: boolean
  lastLoginAt?: string
  createdAt: string
  updatedAt: string
  team?: {
    id: string
    name: string
    color?: string
  }
  emailAccess: Array<{
    id: string
    canRead: boolean
    canWrite: boolean
    canManage: boolean
    emailAddress: {
      id: string
      email: string
      name: string
      isActive: boolean
    }
  }>
  statistics: {
    totalEmailsHandled: number
    totalEmailsReplied: number
    avgResponseTime: string
    weeklyActions: number
    lastActivity?: string
  }
}

export default function AgentDetailsPage() {
  const params = useParams()
  const router = useRouter()
  const { toast } = useToast()
  const [agent, setAgent] = useState<AgentDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const agentId = params.id as string

  useEffect(() => {
    fetchAgentDetails()
  }, [agentId])

  const fetchAgentDetails = async () => {
    try {
      setLoading(true)
      const response = await fetch(`/api/admin/agents/${agentId}`, {
        credentials: 'include'
      })

      if (response.ok) {
        const data = await response.json()
        setAgent(data.agent)
      } else if (response.status === 404) {
        setError("Agent not found")
      } else {
        setError("Failed to fetch agent details")
      }
    } catch (error) {
      console.error('Error fetching agent details:', error)
      setError("Failed to fetch agent details")
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="container mx-auto py-6 space-y-6">
        <div className="flex items-center gap-4">
          <Skeleton className="h-10 w-10" />
          <Skeleton className="h-8 w-48" />
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      </div>
    )
  }

  if (error || !agent) {
    return (
      <div className="container mx-auto py-6">
        <div className="flex items-center gap-4 mb-6">
          <Button variant="outline" size="icon" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-2xl font-bold">Agent Details</h1>
        </div>
        <Card>
          <CardContent className="pt-6">
            <div className="text-center text-red-500">
              {error || "Agent not found"}
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="container mx-auto py-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="icon" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold">{agent.name}</h1>
            <p className="text-muted-foreground">@{agent.username}</p>
          </div>
        </div>
        <Button onClick={() => router.push(`/admin-dashboard/dashboard/manage-agents/${agent.id}/edit`)}>
          <Edit className="h-4 w-4 mr-2" />
          Edit Agent
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Basic Information */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              Basic Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium text-muted-foreground">Full Name</label>
              <p className="text-sm">{agent.name}</p>
            </div>
            <div>
              <label className="text-sm font-medium text-muted-foreground">Username</label>
              <p className="text-sm">@{agent.username}</p>
            </div>
            <div>
              <label className="text-sm font-medium text-muted-foreground">Email</label>
              <p className="text-sm">{agent.email || 'Not provided'}</p>
            </div>
            <div>
              <label className="text-sm font-medium text-muted-foreground">Status</label>
              <div className="mt-1">
                <Badge variant={agent.isActive ? "default" : "secondary"}>
                  {agent.isActive ? "Active" : "Inactive"}
                </Badge>
              </div>
            </div>
            {agent.team && (
              <div>
                <label className="text-sm font-medium text-muted-foreground">Team</label>
                <div className="flex items-center gap-2 mt-1">
                  {agent.team.color && (
                    <div 
                      className="w-3 h-3 rounded-full" 
                      style={{ backgroundColor: agent.team.color }}
                    />
                  )}
                  <span className="text-sm">{agent.team.name}</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Activity Information */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-5 w-5" />
              Activity Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium text-muted-foreground">Last Login</label>
              <p className="text-sm">
                {agent.lastLoginAt 
                  ? new Date(agent.lastLoginAt).toLocaleString()
                  : 'Never'
                }
              </p>
            </div>
            <div>
              <label className="text-sm font-medium text-muted-foreground">Account Created</label>
              <p className="text-sm">{new Date(agent.createdAt).toLocaleString()}</p>
            </div>
            <div>
              <label className="text-sm font-medium text-muted-foreground">Last Updated</label>
              <p className="text-sm">{new Date(agent.updatedAt).toLocaleString()}</p>
            </div>
          </CardContent>
        </Card>

        {/* Performance Statistics */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              Performance Statistics
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium text-muted-foreground">Emails Handled</label>
                <p className="text-2xl font-bold">{agent.statistics.totalEmailsHandled}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-muted-foreground">Emails Replied</label>
                <p className="text-2xl font-bold">{agent.statistics.totalEmailsReplied}</p>
              </div>
            </div>
            <div>
              <label className="text-sm font-medium text-muted-foreground">Average Response Time</label>
              <p className="text-sm">{agent.statistics.avgResponseTime}</p>
            </div>
            <div>
              <label className="text-sm font-medium text-muted-foreground">Weekly Actions</label>
              <p className="text-sm">{agent.statistics.weeklyActions}</p>
            </div>
          </CardContent>
        </Card>

        {/* Email Access */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Mail className="h-5 w-5" />
              Email Access
            </CardTitle>
            <CardDescription>
              Email addresses this agent has access to
            </CardDescription>
          </CardHeader>
          <CardContent>
            {agent.emailAccess.length > 0 ? (
              <div className="space-y-3">
                {agent.emailAccess.map((access) => (
                  <div key={access.id} className="flex items-center justify-between p-3 border rounded-lg">
                    <div>
                      <p className="font-medium">{access.emailAddress.name}</p>
                      <p className="text-sm text-muted-foreground">{access.emailAddress.email}</p>
                    </div>
                    <div className="flex gap-2">
                      {access.canRead && <Badge variant="outline">Read</Badge>}
                      {access.canWrite && <Badge variant="outline">Write</Badge>}
                      {access.canManage && <Badge variant="outline">Manage</Badge>}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No email access configured</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
