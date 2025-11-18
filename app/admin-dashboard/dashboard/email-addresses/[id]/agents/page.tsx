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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ArrowLeft, Plus, MoreHorizontal, User, Shield, Edit, Trash2, UsersRound } from "lucide-react"
import { EmailAddressAgentsSkeleton } from "@/components/skeletons/email-addresses-skeleton"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"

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

interface Team {
  id: string
  name: string
  description?: string
  color?: string
  isActive: boolean
  createdAt: string
  _count?: {
    members: number
    emailAccess: number
  }
}

interface TeamEmailAccess {
  id: string
  canRead: boolean
  canWrite: boolean
  canManage: boolean
  createdAt: string
  team: Team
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
  const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false)
  const [agentToRemove, setAgentToRemove] = useState<AgentAccess | null>(null)
  const [isRemoving, setIsRemoving] = useState(false)
  const [newAgentPermissions, setNewAgentPermissions] = useState({
    canRead: true,
    canWrite: true,
    canManage: false
  })

  // Team-related state
  const [teamAccess, setTeamAccess] = useState<TeamEmailAccess[]>([])
  const [isAddTeamModalOpen, setIsAddTeamModalOpen] = useState(false)
  const [availableTeams, setAvailableTeams] = useState<Team[]>([])
  const [selectedTeamId, setSelectedTeamId] = useState("")
  const [newTeamPermissions, setNewTeamPermissions] = useState({
    canRead: true,
    canWrite: true,
    canManage: false
  })
  const [removeTeamConfirmOpen, setRemoveTeamConfirmOpen] = useState(false)
  const [teamToRemove, setTeamToRemove] = useState<TeamEmailAccess | null>(null)
  const [isRemovingTeam, setIsRemovingTeam] = useState(false)
  const [activeTab, setActiveTab] = useState("agents")

  useEffect(() => {
    if (emailAddressId) {
      fetchEmailAddressData()
      fetchAvailableAgents()
      fetchTeamAccess()
    }
  }, [emailAddressId])

  useEffect(() => {
    if (activeTab === "teams") {
      fetchAvailableTeams()
    }
  }, [activeTab, teamAccess])

  const fetchEmailAddressData = async () => {
    try {
      setLoading(true)

      // Fetch email address details
      const emailResponse = await fetch(`/api/admin/email-addresses/${emailAddressId}`, {
        credentials: 'include'
      })

      if (emailResponse.ok) {
        const emailData = await emailResponse.json()
        setEmailAddress(emailData.emailAddress)
      }

      // Fetch agent access for this email address
      const accessResponse = await fetch(`/api/admin/email-addresses/${emailAddressId}/agents`, {
        credentials: 'include'
      })

      if (accessResponse.ok) {
        const accessData = await accessResponse.json()
        setAgentAccess(accessData.agentAccess || [])
      }
    } catch (error) {
      console.error("Error fetching email address data:", error)
      toast({
        title: "Error",
        description: "Failed to fetch email address data",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const fetchAvailableAgents = async () => {
    try {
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
    }
  }

  const handleAddAgent = async () => {
    if (!selectedAgentId) return

    try {
      const response = await fetch(`/api/admin/email-addresses/${emailAddressId}/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: 'include',
        body: JSON.stringify({
          agentId: selectedAgentId,
          ...newAgentPermissions
        }),
      })

      if (response.ok) {
        toast({
          title: "Success",
          description: "Agent access granted successfully",
        })
        setIsAddModalOpen(false)
        setSelectedAgentId("")
        setNewAgentPermissions({ canRead: true, canWrite: true, canManage: false })
        fetchEmailAddressData()
        fetchAvailableAgents() // Refresh available agents list
      } else {
        const errorData = await response.json()
        throw new Error(errorData.error || "Failed to grant agent access")
      }
    } catch (error) {
      console.error("Error adding agent:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to grant agent access",
        variant: "destructive",
      })
    }
  }

  const handleRemoveClick = (access: AgentAccess) => {
    setAgentToRemove(access)
    setRemoveConfirmOpen(true)
  }

  const handleRemoveConfirm = async () => {
    if (!agentToRemove) return

    try {
      setIsRemoving(true)
      const response = await fetch(`/api/admin/email-addresses/${emailAddressId}/agents?agentId=${agentToRemove.agent.id}`, {
        method: "DELETE",
        credentials: 'include'
      })

      if (response.ok) {
        toast({
          title: "Success",
          description: `${agentToRemove.agent.name}'s access has been removed successfully`,
        })
        fetchEmailAddressData()
        fetchAvailableAgents() // Refresh available agents list
        setRemoveConfirmOpen(false)
        setAgentToRemove(null)
      } else {
        const errorData = await response.json()
        throw new Error(errorData.error || "Failed to remove agent access")
      }
    } catch (error) {
      console.error("Error removing agent:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to remove agent access",
        variant: "destructive",
      })
    } finally {
      setIsRemoving(false)
    }
  }

  // Team functions
  const fetchTeamAccess = async () => {
    try {
      const response = await fetch(`/api/admin/email-addresses/${emailAddressId}/teams`, {
        credentials: 'include'
      })

      if (response.ok) {
        const data = await response.json()
        setTeamAccess(data.teamAccess || [])
      } else {
        throw new Error("Failed to fetch team access")
      }
    } catch (error) {
      console.error("Error fetching team access:", error)
      toast({
        title: "Error",
        description: "Failed to load team access",
        variant: "destructive",
      })
    }
  }

  const fetchAvailableTeams = async () => {
    try {
      const response = await fetch("/api/admin/teams", {
        credentials: 'include'
      })

      if (response.ok) {
        const data = await response.json()
        const assignedTeamIds = teamAccess.map(access => access.team.id)
        const available = data.teams.filter((team: Team) =>
          !assignedTeamIds.includes(team.id) && team.isActive
        )
        setAvailableTeams(available)
      } else {
        throw new Error("Failed to fetch available teams")
      }
    } catch (error) {
      console.error("Error fetching available teams:", error)
      toast({
        title: "Error",
        description: "Failed to load available teams",
        variant: "destructive",
      })
    }
  }

  const handleAddTeam = async () => {
    if (!selectedTeamId) return

    try {
      const response = await fetch(`/api/admin/teams/${selectedTeamId}/email-addresses`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: 'include',
        body: JSON.stringify({
          emailAddressId,
          ...newTeamPermissions
        }),
      })

      if (response.ok) {
        toast({
          title: "Success",
          description: "Team access granted successfully",
        })
        setIsAddTeamModalOpen(false)
        setSelectedTeamId("")
        setNewTeamPermissions({ canRead: true, canWrite: true, canManage: false })
        fetchTeamAccess()
        fetchAvailableTeams()
      } else {
        const errorData = await response.json()
        throw new Error(errorData.error || "Failed to grant team access")
      }
    } catch (error) {
      console.error("Error adding team access:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to grant team access",
        variant: "destructive",
      })
    }
  }

  const handleRemoveTeamClick = (access: TeamEmailAccess) => {
    setTeamToRemove(access)
    setRemoveTeamConfirmOpen(true)
  }

  const handleRemoveTeamConfirm = async () => {
    if (!teamToRemove) return

    try {
      setIsRemovingTeam(true)
      const response = await fetch(`/api/admin/teams/${teamToRemove.team.id}/email-addresses`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: 'include',
        body: JSON.stringify({ emailAddressId }),
      })

      if (response.ok) {
        toast({
          title: "Success",
          description: "Team access removed successfully",
        })
        fetchTeamAccess()
        fetchAvailableTeams()
        setRemoveTeamConfirmOpen(false)
        setTeamToRemove(null)
      } else {
        const errorData = await response.json()
        throw new Error(errorData.error || "Failed to remove team access")
      }
    } catch (error) {
      console.error("Error removing team:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to remove team access",
        variant: "destructive",
      })
    } finally {
      setIsRemovingTeam(false)
    }
  }

  if (loading) {
    return <EmailAddressAgentsSkeleton />
  }

  if (!emailAddress) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="icon" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Email Address Not Found</h1>
            <p className="text-muted-foreground">The requested email address could not be found.</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Access Management</h1>
          <p className="text-muted-foreground">
            {emailAddress.name} ({emailAddress.email})
          </p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="agents" className="flex items-center gap-2">
            <User className="h-4 w-4" />
            Agents ({agentAccess.length})
          </TabsTrigger>
          <TabsTrigger value="teams" className="flex items-center gap-2">
            <UsersRound className="h-4 w-4" />
            Teams ({teamAccess.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="agents" className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold">Agent Access</h2>
              <p className="text-sm text-muted-foreground">
                Manage which agents can access this email address
              </p>
            </div>
        <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Add Agent
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>Grant Agent Access</DialogTitle>
              <DialogDescription>
                Select an agent and configure their permissions for this email address.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <label htmlFor="agent-select" className="text-sm font-medium">
                  Select Agent
                </label>
                <Select value={selectedAgentId} onValueChange={setSelectedAgentId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose an agent..." />
                  </SelectTrigger>
                  <SelectContent>
                    {availableAgents.map((agent) => (
                      <SelectItem key={agent.id} value={agent.id}>
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4" />
                          <span>{agent.name} ({agent.username})</span>
                          {!agent.isActive && (
                            <Badge variant="secondary" className="ml-2">Inactive</Badge>
                          )}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              
              <div className="space-y-3">
                <label className="text-sm font-medium">Permissions</label>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label htmlFor="canRead" className="text-sm">Can Read Emails</label>
                    <Switch
                      id="canRead"
                      checked={newAgentPermissions.canRead}
                      onCheckedChange={(checked) => 
                        setNewAgentPermissions(prev => ({ ...prev, canRead: checked }))
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="canWrite" className="text-sm">Can Reply/Send Emails</label>
                    <Switch
                      id="canWrite"
                      checked={newAgentPermissions.canWrite}
                      onCheckedChange={(checked) => 
                        setNewAgentPermissions(prev => ({ ...prev, canWrite: checked }))
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="canManage" className="text-sm">Can Manage Settings</label>
                    <Switch
                      id="canManage"
                      checked={newAgentPermissions.canManage}
                      onCheckedChange={(checked) => 
                        setNewAgentPermissions(prev => ({ ...prev, canManage: checked }))
                      }
                    />
                  </div>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button onClick={handleAddAgent} disabled={!selectedAgentId}>
                Grant Access
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Current Agent Access</CardTitle>
          <CardDescription>
            Agents with access to {emailAddress.email}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {agentAccess.length === 0 ? (
            <div className="text-center py-8">
              <User className="mx-auto h-12 w-12 text-muted-foreground" />
              <h3 className="mt-2 text-sm font-semibold text-muted-foreground">No agents assigned</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Grant access to agents so they can manage this email address.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Agent</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Permissions</TableHead>
                  <TableHead>Added</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {agentAccess.map((access) => (
                  <TableRow key={access.id}>
                    <TableCell>
                      <div>
                        <div className="font-medium">{access.agent?.name}</div>
                        <div className="text-sm text-muted-foreground">@{access.agent?.username}</div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={access.agent?.isActive ? "default" : "secondary"}>
                        {access.agent?.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        {access.canRead && <Badge variant="outline">Read</Badge>}
                        {access.canWrite && <Badge variant="outline">Write</Badge>}
                        {access.canManage && <Badge variant="outline">Manage</Badge>}
                      </div>
                    </TableCell>
                    <TableCell>
                      {new Date(access.createdAt).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" className="h-8 w-8 p-0">
                            <span className="sr-only">Open menu</span>
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuLabel>Actions</DropdownMenuLabel>
                          <DropdownMenuItem>
                            <Edit className="mr-2 h-4 w-4" />
                            Edit Permissions
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => handleRemoveClick(access)}
                            className="text-destructive"
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            Remove Access
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
        </TabsContent>

        <TabsContent value="teams" className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold">Team Access</h2>
              <p className="text-sm text-muted-foreground">
                Manage which teams can access this email address
              </p>
            </div>
            <Dialog open={isAddTeamModalOpen} onOpenChange={setIsAddTeamModalOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="mr-2 h-4 w-4" />
                  Add Team
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                  <DialogTitle>Grant Team Access</DialogTitle>
                  <DialogDescription>
                    Select a team and configure their permissions for this email address.
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid gap-2">
                    <label htmlFor="team-select" className="text-sm font-medium">
                      Select Team
                    </label>
                    <Select value={selectedTeamId} onValueChange={setSelectedTeamId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Choose a team" />
                      </SelectTrigger>
                      <SelectContent>
                        {availableTeams.map((team) => (
                          <SelectItem key={team.id} value={team.id}>
                            <div className="flex items-center gap-2">
                              {team.color && (
                                <div
                                  className="w-3 h-3 rounded-full"
                                  style={{ backgroundColor: team.color }}
                                />
                              )}
                              <div>
                                <div className="font-medium">{team.name}</div>
                                {team.description && (
                                  <div className="text-sm text-muted-foreground">{team.description}</div>
                                )}
                              </div>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-3">
                    <label className="text-sm font-medium">Permissions</label>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label htmlFor="team-read" className="text-sm">Read</label>
                        <Switch
                          id="team-read"
                          checked={newTeamPermissions.canRead}
                          onCheckedChange={(checked) =>
                            setNewTeamPermissions({ ...newTeamPermissions, canRead: checked })
                          }
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <label htmlFor="team-write" className="text-sm">Write</label>
                        <Switch
                          id="team-write"
                          checked={newTeamPermissions.canWrite}
                          onCheckedChange={(checked) =>
                            setNewTeamPermissions({ ...newTeamPermissions, canWrite: checked })
                          }
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <label htmlFor="team-manage" className="text-sm">Manage</label>
                        <Switch
                          id="team-manage"
                          checked={newTeamPermissions.canManage}
                          onCheckedChange={(checked) =>
                            setNewTeamPermissions({ ...newTeamPermissions, canManage: checked })
                          }
                        />
                      </div>
                    </div>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsAddTeamModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={handleAddTeam} disabled={!selectedTeamId}>
                    Grant Access
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Team Access</CardTitle>
              <CardDescription>
                Teams with access to {emailAddress.email}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {teamAccess.length === 0 ? (
                <div className="text-center py-8">
                  <UsersRound className="mx-auto h-12 w-12 text-muted-foreground" />
                  <h3 className="mt-2 text-sm font-semibold text-muted-foreground">No teams assigned</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Grant access to teams so their members can manage this email address.
                  </p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Team</TableHead>
                      <TableHead>Members</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Permissions</TableHead>
                      <TableHead>Added</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {teamAccess.map((access) => (
                      <TableRow key={access.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            {access.team.color && (
                              <div
                                className="w-3 h-3 rounded-full"
                                style={{ backgroundColor: access.team.color }}
                              />
                            )}
                            <div>
                              <div className="font-medium">{access.team.name}</div>
                              {access.team.description && (
                                <div className="text-sm text-muted-foreground">{access.team.description}</div>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <User className="h-4 w-4 text-muted-foreground" />
                            {access.team._count?.members || 0}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={access.team.isActive ? "default" : "secondary"}>
                            {access.team.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            {access.canRead && <Badge variant="outline">Read</Badge>}
                            {access.canWrite && <Badge variant="outline">Write</Badge>}
                            {access.canManage && <Badge variant="outline">Manage</Badge>}
                          </div>
                        </TableCell>
                        <TableCell>
                          {new Date(access.createdAt).toLocaleDateString()}
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" className="h-8 w-8 p-0">
                                <span className="sr-only">Open menu</span>
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuLabel>Actions</DropdownMenuLabel>
                              <DropdownMenuItem onClick={() => router.push(`/admin-dashboard/dashboard/teams/${access.team.id}`)}>
                                <UsersRound className="mr-2 h-4 w-4" />
                                View Team
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => handleRemoveTeamClick(access)}
                                className="text-destructive"
                              >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Remove Access
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <ConfirmationDialog
        open={removeConfirmOpen}
        onOpenChange={setRemoveConfirmOpen}
        title="Remove Agent Access"
        description={`Are you sure you want to remove ${agentToRemove?.agent.name}'s access to "${emailAddress?.name}"? They will no longer be able to manage emails for this address.`}
        confirmText="Remove Access"
        cancelText="Cancel"
        variant="destructive"
        onConfirm={handleRemoveConfirm}
        loading={isRemoving}
      />

      <ConfirmationDialog
        open={removeTeamConfirmOpen}
        onOpenChange={setRemoveTeamConfirmOpen}
        title="Remove Team Access"
        description={`Are you sure you want to remove ${teamToRemove?.team.name}'s access to "${emailAddress?.name}"? All team members will lose access to this email address.`}
        confirmText="Remove Access"
        cancelText="Cancel"
        variant="destructive"
        onConfirm={handleRemoveTeamConfirm}
        loading={isRemovingTeam}
      />
    </div>
  )
}
