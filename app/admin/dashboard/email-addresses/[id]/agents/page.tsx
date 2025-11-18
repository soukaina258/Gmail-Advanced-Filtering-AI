"use client"

import { useState, useEffect } from "react"
import { useParams, useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { useToast } from "@/components/ui/use-toast"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ArrowLeft, Plus, MoreHorizontal, User, Shield, Edit, Trash2 } from "lucide-react"

interface EmailAddress {
  id: string
  email: string
  name: string
}

interface Agent {
  id: string
  username: string
  name: string
  email?: string
  isActive: boolean
  lastLoginAt?: string
}

interface AgentAccess {
  id: string
  canRead: boolean
  canWrite: boolean
  canManage: boolean
  createdAt: string
  agent?: Agent
}

interface AvailableAgent {
  id: string
  username: string
  name: string
  email?: string
  isActive: boolean
  lastLoginAt?: string
  _count?: {
    emailAccess: number
    emailActions: number
  }
}

export default function EmailAddressAgentsPage() {
  const params = useParams()
  const router = useRouter()
  const emailAddressId = params.id as string
  const { toast } = useToast()

  const [emailAddress, setEmailAddress] = useState<EmailAddress | null>(null)
  const [agentAccess, setAgentAccess] = useState<AgentAccess[]>([])
  const [availableAgents, setAvailableAgents] = useState<AvailableAgent[]>([])
  const [loading, setLoading] = useState(true)
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [selectedAgentId, setSelectedAgentId] = useState("")
  const [newAgentPermissions, setNewAgentPermissions] = useState({
    canRead: true,
    canWrite: true,
    canManage: false
  })

  useEffect(() => {
    if (emailAddressId) {
      // Check if we have admin token in cookies
      const adminToken = document.cookie.split(';').find(cookie => cookie.trim().startsWith('admin-token='))
      console.log("🔍 Admin token in cookies:", !!adminToken)

      fetchEmailAddressAgents()
      fetchAvailableAgents()
    }
  }, [emailAddressId])

  const fetchEmailAddressAgents = async () => {
    try {
      const response = await fetch(`/api/admin/email-addresses/${emailAddressId}/agents`)
      if (response.ok) {
        const data = await response.json()
        setEmailAddress(data.emailAddress)
        setAgentAccess(data.agentAccess)
      } else {
        throw new Error("Failed to fetch email address agents")
      }
    } catch (error) {
      console.error("Error fetching email address agents:", error)
      toast({
        title: "Error",
        description: "Failed to fetch email address agents",
        variant: "destructive",
      })
    }
  }

  const fetchAvailableAgents = async () => {
    try {
      setLoading(true)
      const response = await fetch(
        `/api/admin/agents/available?emailAddressId=${emailAddressId}&excludeAssigned=true`,
        { credentials: "include" }
      )
      if (response.ok) {
        const data = await response.json()
        console.log("📊 Available agents data:", data)
        setAvailableAgents(data.agents || [])
      } else {
        const errorData = await response.json()
        console.error("❌ API error:", response.status, errorData)
        throw new Error(errorData.error || `Failed to fetch available agents (${response.status})`)
      }
    } catch (error) {
      console.error("Error fetching available agents:", error)
      toast({
        title: "Error",
        description: "Failed to fetch available agents",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleAssignAgent = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedAgentId) return

    try {
      const response = await fetch(`/api/admin/email-addresses/${emailAddressId}/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          agentId: selectedAgentId,
          ...newAgentPermissions
        }),
      })

      if (response.ok) {
        const data = await response.json()
        setAgentAccess([data.agentAccess, ...agentAccess])
        setIsAddModalOpen(false)
        setSelectedAgentId("")
        setNewAgentPermissions({ canRead: true, canWrite: true, canManage: false })
        await fetchAvailableAgents() // Refresh available agents
        toast({
          title: "Success",
          description: "Agent assigned successfully",
        })
      } else {
        const error = await response.json()
        throw new Error(error.error || "Failed to assign agent")
      }
    } catch (error: any) {
      console.error("Error assigning agent:", error)
      toast({
        title: "Error",
        description: error.message || "Failed to assign agent",
        variant: "destructive",
      })
    }
  }

  const handleUpdatePermissions = async (accessId: string, permissions: Partial<typeof newAgentPermissions>) => {
    try {
      const access = agentAccess.find(a => a.id === accessId)
      if (!access) return

      const response = await fetch(`/api/admin/email-addresses/${emailAddressId}/agents`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          agentId: access.agent?.id,
          ...permissions
        }),
      })

      if (response.ok) {
        const data = await response.json()
        setAgentAccess(agentAccess.map(a => 
          a.id === accessId ? data.agentAccess : a
        ))
        toast({
          title: "Success",
          description: "Permissions updated successfully",
        })
      } else {
        const error = await response.json()
        throw new Error(error.error || "Failed to update permissions")
      }
    } catch (error: any) {
      console.error("Error updating permissions:", error)
      toast({
        title: "Error",
        description: error.message || "Failed to update permissions",
        variant: "destructive",
      })
    }
  }

  const handleRemoveAgent = async (access: AgentAccess) => {
    if (!access.agent?.id || !confirm(`Are you sure you want to remove ${access.agent?.name || 'this agent'} from this email address?`)) {
      return
    }

    try {
      const response = await fetch(`/api/admin/email-addresses/${emailAddressId}/agents?agentId=${access.agent.id}`, {
        method: "DELETE",
      })

      if (response.ok) {
        setAgentAccess(agentAccess.filter(a => a.id !== access.id))
        await fetchAvailableAgents() // Refresh available agents
        toast({
          title: "Success", 
          description: "Agent removed successfully",
        })
      } else {
        const error = await response.json()
        throw new Error(error.error || "Failed to remove agent")
      }
    } catch (error: any) {
      console.error("Error removing agent:", error)
      toast({
        title: "Error",
        description: error.message || "Failed to remove agent",
        variant: "destructive",
      })
    }
  }

  const getStatusFromLastLogin = (lastLoginAt?: string, isActive?: boolean) => {
    if (!isActive) return "Inactive"
    if (!lastLoginAt) return "Never logged in"
    
    const lastLogin = new Date(lastLoginAt)
    const now = new Date()
    const diffHours = (now.getTime() - lastLogin.getTime()) / (1000 * 60 * 60)
    
    if (diffHours < 1) return "Online"
    if (diffHours < 24) return "Recently active"
    return "Offline"
  }

  const getStatusVariant = (status: string) => {
    switch (status) {
      case "Online": return "default"
      case "Recently active": return "secondary"
      case "Offline": return "outline"
      case "Inactive": return "destructive"
      default: return "outline"
    }
  }

  if (loading && !emailAddress) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-lg">Loading...</div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Button>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Agent Access</h1>
          <p className="text-muted-foreground">
            Manage agent access for {emailAddress?.name} ({emailAddress?.email})
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Badge variant="outline" className="text-sm">
            {agentAccess.length} agent{agentAccess.length !== 1 ? 's' : ''} assigned
          </Badge>
        </div>
        <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
          <DialogTrigger asChild>
            <Button disabled={availableAgents.length === 0}>
              <Plus className="mr-2 h-4 w-4" />
              Assign Agent
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <form onSubmit={handleAssignAgent}>
              <DialogHeader>
                <DialogTitle>Assign Agent</DialogTitle>
                <DialogDescription>
                  Assign an agent to this email address with specific permissions
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <label htmlFor="agent">Select Agent</label>
                  <Select value={selectedAgentId} onValueChange={setSelectedAgentId} required>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose an agent..." />
                    </SelectTrigger>
                    <SelectContent>
                      {availableAgents.map((agent) => (
                        <SelectItem key={agent.id} value={agent.id}>
                          <div className="flex items-center gap-2">
                            <User className="h-4 w-4" />
                            <span>{agent.name} ({agent.username})</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-3">
                  <h4 className="text-sm font-medium">Permissions</h4>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label htmlFor="canRead" className="text-sm">Can Read Emails</label>
                      <Switch
                        id="canRead"
                        checked={newAgentPermissions.canRead}
                        onCheckedChange={(checked) => 
                          setNewAgentPermissions({ ...newAgentPermissions, canRead: checked })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="canWrite" className="text-sm">Can Send/Reply</label>
                      <Switch
                        id="canWrite"
                        checked={newAgentPermissions.canWrite}
                        onCheckedChange={(checked) => 
                          setNewAgentPermissions({ ...newAgentPermissions, canWrite: checked })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="canManage" className="text-sm">Can Manage Settings</label>
                      <Switch
                        id="canManage"
                        checked={newAgentPermissions.canManage}
                        onCheckedChange={(checked) => 
                          setNewAgentPermissions({ ...newAgentPermissions, canManage: checked })
                        }
                      />
                    </div>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsAddModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={!selectedAgentId}>
                  Assign Agent
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Assigned Agents</CardTitle>
          <CardDescription>
            Agents with access to this email address and their permissions
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Agent</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Read</TableHead>
                <TableHead>Write</TableHead>
                <TableHead>Manage</TableHead>
                <TableHead>Assigned</TableHead>
                <TableHead className="w-[70px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {agentAccess.map((access) => {
                const status = getStatusFromLastLogin(access.agent?.lastLoginAt, access.agent?.isActive)
                return (
                  <TableRow key={access.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4 text-muted-foreground" />
                        <div>
                          <div>{access.agent?.name || 'Unknown'}</div>
                          <div className="text-sm text-muted-foreground">@{access.agent?.username || 'unknown'}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={getStatusVariant(status)}>{status}</Badge>
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={access.canRead}
                        onCheckedChange={(checked) => 
                          handleUpdatePermissions(access.id, { canRead: checked })
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={access.canWrite}
                        onCheckedChange={(checked) => 
                          handleUpdatePermissions(access.id, { canWrite: checked })
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={access.canManage}
                        onCheckedChange={(checked) => 
                          handleUpdatePermissions(access.id, { canManage: checked })
                        }
                      />
                    </TableCell>
                    <TableCell>
                      {new Date(access.createdAt).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" className="h-8 w-8 p-0">
                            <span className="sr-only">Open menu</span>
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuLabel>Actions</DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem 
                            onClick={() => handleRemoveAgent(access)}
                            className="text-red-600"
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            Remove Access
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          {agentAccess.length === 0 && (
            <div className="text-center py-8 text-muted-foreground">
              No agents assigned to this email address yet.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
