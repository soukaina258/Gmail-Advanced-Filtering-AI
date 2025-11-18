"use client"

import { useState, useEffect } from "react"
import { useParams, useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useToast } from "@/hooks/use-toast"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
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
import { ArrowLeft, Plus, MoreHorizontal, User, Shield, Edit, Trash2, Mail, Users } from "lucide-react"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"

interface Agent {
  id: string
  username: string
  name: string
  email?: string
  isActive: boolean
  lastLoginAt?: string
}

interface TeamMember {
  id: string
  role: string
  createdAt: string
  agent: Agent
}

interface EmailAddress {
  id: string
  email: string
  name: string
  isActive: boolean
}

interface TeamEmailAccess {
  id: string
  canRead: boolean
  canWrite: boolean
  canManage: boolean
  createdAt: string
  emailAddress: EmailAddress
}

interface Team {
  id: string
  name: string
  description?: string
  color?: string
  isActive: boolean
  createdAt: string
  updatedAt: string
  members: TeamMember[]
  emailAccess: TeamEmailAccess[]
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
    teamMembers: number
  }
}

export default function TeamDetailsPage() {
  const params = useParams()
  const router = useRouter()
  const teamId = params.id as string
  const { toast } = useToast()

  const [team, setTeam] = useState<Team | null>(null)
  const [loading, setLoading] = useState(true)
  const [isAddMemberModalOpen, setIsAddMemberModalOpen] = useState(false)
  const [availableAgents, setAvailableAgents] = useState<AvailableAgent[]>([])
  const [selectedAgentId, setSelectedAgentId] = useState("")
  const [selectedRole, setSelectedRole] = useState("member")
  const [deleteMemberId, setDeleteMemberId] = useState<string | null>(null)

  const fetchTeamData = async () => {
    try {
      const response = await fetch(`/api/admin/teams/${teamId}`, {
        credentials: 'include'
      })

      if (response.ok) {
        const data = await response.json()
        setTeam(data.team)
      } else {
        throw new Error("Failed to fetch team data")
      }
    } catch (error) {
      console.error("Error fetching team data:", error)
      toast({
        title: "Error",
        description: "Failed to load team data",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const fetchAvailableAgents = async () => {
    try {
      const response = await fetch(`/api/admin/teams/${teamId}/available-agents`, {
        credentials: 'include'
      })

      if (response.ok) {
        const data = await response.json()
        setAvailableAgents(data.availableAgents)
      } else {
        throw new Error("Failed to fetch available agents")
      }
    } catch (error) {
      console.error("Error fetching available agents:", error)
      toast({
        title: "Error",
        description: "Failed to load available agents",
        variant: "destructive",
      })
    }
  }

  useEffect(() => {
    fetchTeamData()
  }, [teamId])

  const handleAddMember = async () => {
    if (!selectedAgentId) return

    try {
      const response = await fetch(`/api/admin/teams/${teamId}/members`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: 'include',
        body: JSON.stringify({
          agentId: selectedAgentId,
          role: selectedRole
        }),
      })

      if (response.ok) {
        toast({
          title: "Success",
          description: "Agent added to team successfully",
        })
        setIsAddMemberModalOpen(false)
        setSelectedAgentId("")
        setSelectedRole("member")
        fetchTeamData()
      } else {
        const errorData = await response.json()
        throw new Error(errorData.error || "Failed to add team member")
      }
    } catch (error) {
      console.error("Error adding team member:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to add team member",
        variant: "destructive",
      })
    }
  }

  const handleRemoveMember = async (memberId: string) => {
    try {
      const response = await fetch(`/api/admin/teams/${teamId}/members/${memberId}`, {
        method: "DELETE",
        credentials: 'include'
      })

      if (response.ok) {
        toast({
          title: "Success",
          description: "Team member removed successfully",
        })
        fetchTeamData()
      } else {
        const errorData = await response.json()
        throw new Error(errorData.error || "Failed to remove team member")
      }
    } catch (error) {
      console.error("Error removing team member:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to remove team member",
        variant: "destructive",
      })
    } finally {
      setDeleteMemberId(null)
    }
  }

  const getStatusFromLastLogin = (lastLoginAt?: string, isActive?: boolean) => {
    if (!isActive) return { text: "Inactive", variant: "secondary" as const }
    if (!lastLoginAt) return { text: "Never", variant: "outline" as const }
    
    const lastLogin = new Date(lastLoginAt)
    const now = new Date()
    const diffInHours = (now.getTime() - lastLogin.getTime()) / (1000 * 60 * 60)
    
    if (diffInHours < 1) return { text: "Online", variant: "default" as const }
    if (diffInHours < 24) return { text: "Recent", variant: "default" as const }
    if (diffInHours < 168) return { text: "This week", variant: "outline" as const }
    return { text: "Inactive", variant: "secondary" as const }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="icon" disabled>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="h-6 bg-muted rounded w-32 animate-pulse"></div>
            <div className="h-4 bg-muted rounded w-48 mt-1 animate-pulse"></div>
          </div>
        </div>
        <div className="grid gap-4">
          {[...Array(2)].map((_, i) => (
            <Card key={i} className="animate-pulse">
              <CardHeader>
                <div className="h-4 bg-muted rounded w-1/4"></div>
                <div className="h-3 bg-muted rounded w-1/2"></div>
              </CardHeader>
              <CardContent>
                <div className="h-3 bg-muted rounded w-3/4"></div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    )
  }

  if (!team) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="icon" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold">Team Not Found</h1>
            <p className="text-muted-foreground">The requested team could not be found.</p>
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
        <div className="flex items-center gap-2">
          {team.color && (
            <div 
              className="w-4 h-4 rounded-full" 
              style={{ backgroundColor: team.color }}
            />
          )}
          <div>
            <h1 className="text-2xl font-bold">{team.name}</h1>
            <p className="text-muted-foreground">
              {team.description || "Team details and member management"}
            </p>
          </div>
        </div>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" onClick={() => router.push(`/admin-dashboard/dashboard/teams/${team.id}/edit`)}>
            <Edit className="mr-2 h-4 w-4" />
            Edit Team
          </Button>
          <Button onClick={() => router.push(`/admin-dashboard/dashboard/teams/${team.id}/email-addresses`)}>
            <Mail className="mr-2 h-4 w-4" />
            Manage Email Access
          </Button>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Team Members</CardTitle>
                <CardDescription>
                  {team.members.length} member{team.members.length !== 1 ? 's' : ''}
                </CardDescription>
              </div>
              <Dialog open={isAddMemberModalOpen} onOpenChange={(open) => {
                setIsAddMemberModalOpen(open)
                if (open) fetchAvailableAgents()
              }}>
                <DialogTrigger asChild>
                  <Button size="sm">
                    <Plus className="mr-2 h-4 w-4" />
                    Add Member
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[425px]">
                  <DialogHeader>
                    <DialogTitle>Add Team Member</DialogTitle>
                    <DialogDescription>
                      Select an agent to add to this team.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-4 py-4">
                    <div className="grid gap-2">
                      <Label htmlFor="agent-select">Select Agent</Label>
                      <Select value={selectedAgentId} onValueChange={setSelectedAgentId}>
                        <SelectTrigger>
                          <SelectValue placeholder="Choose an agent" />
                        </SelectTrigger>
                        <SelectContent>
                          {availableAgents.map((agent) => (
                            <SelectItem key={agent.id} value={agent.id}>
                              <div className="flex items-center gap-2">
                                <div>
                                  <div className="font-medium">{agent.name}</div>
                                  <div className="text-sm text-muted-foreground">@{agent.username}</div>
                                </div>
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="role-select">Role</Label>
                      <Select value={selectedRole} onValueChange={setSelectedRole}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="member">Member</SelectItem>
                          <SelectItem value="lead">Team Lead</SelectItem>
                          <SelectItem value="admin">Admin</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => setIsAddMemberModalOpen(false)}>
                      Cancel
                    </Button>
                    <Button onClick={handleAddMember} disabled={!selectedAgentId}>
                      Add Member
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          </CardHeader>
          <CardContent>
            {team.members.length === 0 ? (
              <div className="text-center py-8">
                <User className="mx-auto h-12 w-12 text-muted-foreground" />
                <h3 className="mt-2 text-sm font-semibold text-muted-foreground">No members</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Add agents to this team to get started.
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Agent</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {team.members.map((member) => {
                    const status = getStatusFromLastLogin(member.agent.lastLoginAt, member.agent.isActive)
                    return (
                      <TableRow key={member.id}>
                        <TableCell>
                          <div>
                            <div className="font-medium">{member.agent.name}</div>
                            <div className="text-sm text-muted-foreground">@{member.agent.username}</div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="capitalize">
                            {member.role}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={status.variant}>
                            {status.text}
                          </Badge>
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
                              <DropdownMenuItem onClick={() => router.push(`/admin-dashboard/dashboard/manage-agents/${member.agent.id}`)}>
                                <User className="mr-2 h-4 w-4" />
                                View Agent
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem 
                                onClick={() => setDeleteMemberId(member.id)}
                                className="text-destructive"
                              >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Remove from Team
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Email Access</CardTitle>
            <CardDescription>
              {team.emailAccess.length} email address{team.emailAccess.length !== 1 ? 'es' : ''} assigned
            </CardDescription>
          </CardHeader>
          <CardContent>
            {team.emailAccess.length === 0 ? (
              <div className="text-center py-8">
                <Mail className="mx-auto h-12 w-12 text-muted-foreground" />
                <h3 className="mt-2 text-sm font-semibold text-muted-foreground">No email access</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Assign email addresses to this team.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {team.emailAccess.map((access) => (
                  <div key={access.id} className="flex items-center justify-between p-3 border rounded-lg">
                    <div>
                      <div className="font-medium">{access.emailAddress.name}</div>
                      <div className="text-sm text-muted-foreground">{access.emailAddress.email}</div>
                    </div>
                    <div className="flex gap-1">
                      {access.canRead && <Badge variant="outline">Read</Badge>}
                      {access.canWrite && <Badge variant="outline">Write</Badge>}
                      {access.canManage && <Badge variant="outline">Manage</Badge>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmationDialog
        open={deleteMemberId !== null}
        onOpenChange={(open) => !open && setDeleteMemberId(null)}
        title="Remove Team Member"
        description="Are you sure you want to remove this agent from the team? They will lose access to all team-assigned email addresses."
        onConfirm={() => deleteMemberId && handleRemoveMember(deleteMemberId)}
        confirmText="Remove Member"
        variant="destructive"
      />
    </div>
  )
}
