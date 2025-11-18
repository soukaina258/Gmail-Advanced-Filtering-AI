"use client"
import { useState, useEffect, useRef } from "react"
import { CardContent } from "@/components/ui/card"
import { Card } from "@/components/ui/card"
import type React from "react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { MoreHorizontal, UserPlus, Loader2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { useToast } from "@/components/ui/use-toast"
import { Skeleton } from "@/components/ui/skeleton"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"

interface Agent {
  id: string
  username: string
  name: string
  email?: string
  isActive: boolean
  lastLoginAt?: string
  createdAt: string
  updatedAt: string
  emailsHandled: number
  avgResponseTime: string
  weeklyActions: number
  _count: {
    emailActions: number
    agentStatistics: number
    emailAccess: number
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
  teamId?: string
  teamName?: string
  teamColor?: string
  canCreateTemplates?: boolean
  canAddCategories?: boolean
  canAddSignature?: boolean
}

const getAgentStatus = (agent: Agent): "Online" | "Offline" | "Away" => {
  if (!agent.lastLoginAt) return "Offline"

  const lastLogin = new Date(agent.lastLoginAt)
  const now = new Date()
  const diffMinutes = (now.getTime() - lastLogin.getTime()) / (1000 * 60)

  if (diffMinutes < 30) return "Online"
  if (diffMinutes < 120) return "Away"
  return "Offline"
}

const statusVariant: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  Online: "default",
  Offline: "secondary",
  Away: "outline",
}

export default function ManageAgentsPage() {
  const [agents, setAgents] = useState<Agent[]>([])
  const [teams, setTeams] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [agentToDelete, setAgentToDelete] = useState<Agent | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [resetPasswordConfirmOpen, setResetPasswordConfirmOpen] = useState(false)
  const [agentToResetPassword, setAgentToResetPassword] = useState<Agent | null>(null)
  const [isResettingPassword, setIsResettingPassword] = useState(false)
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [viewingAgent, setViewingAgent] = useState<Agent | null>(null)
  const [isViewModalOpen, setIsViewModalOpen] = useState(false)
  const [passwordResetResult, setPasswordResetResult] = useState<{password: string, agentName: string} | null>(null)
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false)

  // Edit form state
  const [editFormData, setEditFormData] = useState({
    name: '',
    email: '',
    isActive: true,
    teamId: '',
    canCreateTemplates: false,
    canAddCategories: false,
    canAddSignature: false
  })
  const formRef = useRef<HTMLFormElement>(null)
  const { toast } = useToast()

  useEffect(() => {
    fetchAgents()
    fetchTeams()
  }, [])

  const fetchAgents = async () => {
    try {
      setLoading(true)
      const response = await fetch('/api/admin/agents', {
        credentials: 'include'
      })

      if (response.ok) {
        const data = await response.json()
        setAgents(data.agents || [])
      } else {
        throw new Error('Failed to fetch agents')
      }
    } catch (error) {
      console.error('Error fetching agents:', error)
      toast({
        title: "Error",
        description: "Failed to fetch agents",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const fetchTeams = async () => {
    try {
      const response = await fetch('/api/admin/teams', {
        credentials: 'include'
      })

      if (response.ok) {
        const data = await response.json()
        setTeams(data.teams || [])
      } else {
        throw new Error('Failed to fetch teams')
      }
    } catch (error) {
      console.error('Error fetching teams:', error)
      toast({
        title: "Error",
        description: "Failed to fetch teams",
        variant: "destructive",
      })
    }
  }

  const handleAddAgent = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setIsSubmitting(true)

    const formData = new FormData(event.currentTarget)
    const agentData = {
      username: formData.get("username") as string,
      name: formData.get("name") as string,
      email: formData.get("email") as string,
      password: formData.get("password") as string,
      team: formData.get("team") as string,
      canCreateTemplates: formData.get("canCreateTemplates") === "on",
      canAddCategories: formData.get("canAddCategories") === "on",
      canAddSignature: formData.get("canAddSignature") === "on",
    }

    // Validate required fields
    if (!agentData.team || agentData.team === "none") {
      toast({
        title: "Error",
        description: "Please select a team for the agent",
        variant: "destructive",
      })
      return
    }

    try {
      const response = await fetch('/api/admin/agents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(agentData),
      })

      if (response.ok) {
        const result = await response.json()
        toast({
          title: "Agent Added",
          description: `${result.agent.name} has been successfully added.`,
        })
        // Reset form before closing modal
        formRef.current?.reset()
        setIsModalOpen(false)
        fetchAgents() // Refresh the agents list
      } else {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to create agent')
      }
    } catch (error) {
      console.error('Error creating agent:', error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to create agent",
        variant: "destructive",
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDeleteClick = (agent: Agent) => {
    setAgentToDelete(agent)
    setDeleteConfirmOpen(true)
  }

  const handlePasswordResetClick = (agent: Agent) => {
    setAgentToResetPassword(agent)
    setResetPasswordConfirmOpen(true)
  }

  const handlePasswordResetConfirm = async () => {
    if (!agentToResetPassword) return

    try {
      setIsResettingPassword(true)
      const response = await fetch(`/api/admin/agents/${agentToResetPassword.id}/reset-password`, {
        method: 'POST',
        credentials: 'include'
      })

      if (response.ok) {
        const data = await response.json()
        setPasswordResetResult({
          password: data.newPassword,
          agentName: agentToResetPassword.name
        })
        setPasswordDialogOpen(true)
        toast({
          title: "Password Reset Successful",
          description: `New password generated for ${agentToResetPassword.name}`,
        })
      } else {
        throw new Error('Failed to reset password')
      }
    } catch (error) {
      console.error('Password reset error:', error)
      toast({
        title: "Error",
        description: "Failed to reset password. Please try again.",
        variant: "destructive",
      })
    } finally {
      setIsResettingPassword(false)
      setResetPasswordConfirmOpen(false)
      setAgentToResetPassword(null)
    }
  }

  const handleEditClick = async (agent: Agent) => {
    try {
      // Fetch complete agent data including permissions
      const response = await fetch(`/api/admin/agents/${agent.id}`, {
        credentials: 'include'
      })

      if (response.ok) {
        const data = await response.json()
        console.log('Full agent data for editing:', data)
        const agentData = data.agent
        setEditingAgent(agentData)

        // Populate form state with agent data
        setEditFormData({
          name: agentData.name || '',
          email: agentData.email || '',
          isActive: agentData.isActive ?? true,
          teamId: agentData.team?.id || '',
          canCreateTemplates: agentData.canCreateTemplates || false,
          canAddCategories: agentData.canAddCategories || false,
          canAddSignature: agentData.canAddSignature || false
        })
      } else {
        // Fallback to the agent data from the list
        setEditingAgent(agent)
        setEditFormData({
          name: agent.name || '',
          email: agent.email || '',
          isActive: agent.isActive ?? true,
          teamId: agent.teamId || '',
          canCreateTemplates: agent.canCreateTemplates || false,
          canAddCategories: agent.canAddCategories || false,
          canAddSignature: agent.canAddSignature || false
        })
      }
    } catch (error) {
      console.error('Error fetching agent details:', error)
      // Fallback to the agent data from the list
      setEditingAgent(agent)
      setEditFormData({
        name: agent.name || '',
        email: agent.email || '',
        isActive: agent.isActive ?? true,
        teamId: agent.teamId || '',
        canCreateTemplates: agent.canCreateTemplates || false,
        canAddCategories: agent.canAddCategories || false,
        canAddSignature: agent.canAddSignature || false
      })
    }

    setIsEditModalOpen(true)
  }

  const handleViewClick = (agent: Agent) => {
    setViewingAgent(agent)
    setIsViewModalOpen(true)
  }

  const handleEditSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editingAgent) return

    const agentData = {
      name: editFormData.name,
      email: editFormData.email,
      isActive: editFormData.isActive,
      teamId: editFormData.teamId,
      canCreateTemplates: editFormData.canCreateTemplates,
      canAddCategories: editFormData.canAddCategories,
      canAddSignature: editFormData.canAddSignature,
    }

    console.log('Edit form data:', agentData) // Debug log

    // Validate required fields
    if (!agentData.name || !agentData.name.trim()) {
      toast({
        title: "Error",
        description: "Please enter the agent's name",
        variant: "destructive",
      })
      return
    }

    try {
      const response = await fetch(`/api/admin/agents/${editingAgent.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          ...agentData,
          teamId: agentData.teamId === "none" ? null : agentData.teamId
        }),
      })

      if (response.ok) {
        toast({
          title: "Success",
          description: "Agent updated successfully",
        })
        // Close modal and cleanup
        setIsEditModalOpen(false)
        setEditingAgent(null)
        fetchAgents() // Refresh the list
      } else {
        const data = await response.json()
        throw new Error(data.error || 'Failed to update agent')
      }
    } catch (error) {
      console.error('Update agent error:', error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to update agent",
        variant: "destructive",
      })
    }
  }

  const handleDeleteConfirm = async () => {
    if (!agentToDelete) return

    try {
      setIsDeleting(true)
      const response = await fetch(`/api/admin/agents/${agentToDelete.id}`, {
        method: 'DELETE',
        credentials: 'include'
      })

      if (response.ok) {
        toast({
          title: "Agent Deleted",
          description: `${agentToDelete.name} has been successfully deleted.`,
          variant: "destructive",
        })
        fetchAgents() // Refresh the agents list
        setDeleteConfirmOpen(false)
        setAgentToDelete(null)
      } else {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to delete agent')
      }
    } catch (error) {
      console.error('Error deleting agent:', error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to delete agent",
        variant: "destructive",
      })
    } finally {
      setIsDeleting(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-10 w-40" />
        </div>
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead><Skeleton className="h-4 w-16" /></TableHead>
                  <TableHead className="hidden md:table-cell"><Skeleton className="h-4 w-20" /></TableHead>
                  <TableHead><Skeleton className="h-4 w-16" /></TableHead>
                  <TableHead><Skeleton className="h-4 w-16" /></TableHead>
                  <TableHead className="hidden lg:table-cell"><Skeleton className="h-4 w-24" /></TableHead>
                  <TableHead className="hidden sm:table-cell"><Skeleton className="h-4 w-24" /></TableHead>
                  <TableHead className="hidden sm:table-cell"><Skeleton className="h-4 w-20" /></TableHead>
                  <TableHead><Skeleton className="h-4 w-16" /></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[1, 2, 3, 4, 5].map((i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                    <TableCell className="hidden md:table-cell"><Skeleton className="h-4 w-48" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-16 rounded-full" /></TableCell>
                    <TableCell className="hidden lg:table-cell"><Skeleton className="h-4 w-20" /></TableCell>
                    <TableCell className="hidden sm:table-cell"><Skeleton className="h-4 w-16" /></TableCell>
                    <TableCell className="hidden sm:table-cell"><Skeleton className="h-4 w-12" /></TableCell>
                    <TableCell><Skeleton className="h-8 w-8" /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Manage Agents</h1>
        <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
          <DialogTrigger asChild>
            <Button>
              <UserPlus className="mr-2 h-4 w-4" /> Add New Agent
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[600px] max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Add New Agent</DialogTitle>
              <DialogDescription>Fill in the details for the new agent.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleAddAgent}>
              <div className="grid gap-2 py-2">
                <div className="space-y-1">
                  <Label htmlFor="username">
                    Username *
                  </Label>
                  <Input id="username" name="username" required />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="name">
                    Name *
                  </Label>
                  <Input id="name" name="name" required />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="email">
                    Email
                  </Label>
                  <Input id="email" name="email" type="email" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="password">
                    Password *
                  </Label>
                  <Input id="password" name="password" type="password" required />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="team">
                    Team *
                  </Label>
                  <Select name="team" required>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a team *" />
                    </SelectTrigger>
                    <SelectContent>
                      {teams.map((team) => (
                        <SelectItem key={team.id} value={team.id}>
                          <div className="flex items-center gap-2">
                            {team.color && (
                              <div
                                className="w-3 h-3 rounded-full"
                                style={{ backgroundColor: team.color }}
                              />
                            )}
                            <span>{team.name}</span>
                            {team.description && (
                              <span className="text-xs text-muted-foreground">
                                - {team.description}
                              </span>
                            )}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Agent Permissions Section */}
                <div className="border-t pt-2 mt-1">
                  <Label className="text-sm font-medium mb-1 block">Agent Permissions</Label>
                  <p className="text-xs text-muted-foreground mb-2">Control which features this agent can access</p>
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <Checkbox id="canCreateTemplates" name="canCreateTemplates" />
                      <Label htmlFor="canCreateTemplates" className="text-sm font-normal">
                        Can create email templates
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox id="canAddCategories" name="canAddCategories" />
                      <Label htmlFor="canAddCategories" className="text-sm font-normal">
                        Can add new email categories
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox id="canAddSignature" name="canAddSignature" />
                      <Label htmlFor="canAddSignature" className="text-sm font-normal">
                        Can add/edit email signature
                      </Label>
                    </div>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    "Add Agent"
                  )}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Agent</TableHead>
                <TableHead className="hidden md:table-cell">Email</TableHead>
                <TableHead>Email Access</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden lg:table-cell">Permissions</TableHead>
                <TableHead className="hidden sm:table-cell">Avg. Response</TableHead>
                <TableHead className="hidden sm:table-cell">Handled</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {agents.map((agent) => {
                const status = getAgentStatus(agent)
                return (
                  <TableRow key={agent.id}>
                    <TableCell className="font-medium">
                      <div>
                        <div className="font-medium">{agent.name}</div>
                        <div className="text-sm text-muted-foreground">@{agent.username}</div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{agent.email || "N/A"}</TableCell>
                    <TableCell>
                      <div className="text-sm">
                        <div>{agent.emailAccess.length} email{agent.emailAccess.length !== 1 ? 's' : ''}</div>
                        <div className="text-xs text-muted-foreground">
                          {agent.emailAccess.slice(0, 2).map(access => access.emailAddress.name).join(', ')}
                          {agent.emailAccess.length > 2 && ` +${agent.emailAccess.length - 2} more`}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusVariant[status]}>{status}</Badge>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {agent.canCreateTemplates && (
                          <Badge variant="secondary" className="text-xs">
                            Templates
                          </Badge>
                        )}
                        {agent.canAddCategories && (
                          <Badge variant="secondary" className="text-xs">
                            Categories
                          </Badge>
                        )}
                        {agent.canAddSignature && (
                          <Badge variant="secondary" className="text-xs">
                            Signature
                          </Badge>
                        )}
                        {!agent.canCreateTemplates && !agent.canAddCategories && !agent.canAddSignature && (
                          <span className="text-xs text-muted-foreground">No permissions</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">{agent.avgResponseTime}</TableCell>
                    <TableCell className="hidden sm:table-cell">{agent.emailsHandled}</TableCell>
                    <TableCell>
                      <DropdownMenu modal={false}>
                        <DropdownMenuTrigger asChild>
                          <Button aria-haspopup="true" size="icon" variant="ghost">
                            <MoreHorizontal className="h-4 w-4" />
                            <span className="sr-only">Toggle menu</span>
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuLabel>Actions</DropdownMenuLabel>
                          <DropdownMenuItem
                            onClick={(e) => {
                              e.preventDefault()
                              handleViewClick(agent)
                            }}
                          >
                            View Details
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={(e) => {
                              e.preventDefault()
                              handleEditClick(agent)
                            }}
                          >
                            Edit Agent
                          </DropdownMenuItem>
                          <DropdownMenuItem>
                            {agent.isActive ? 'Deactivate' : 'Activate'}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-orange-600"
                            onClick={(e) => {
                              e.preventDefault()
                              handlePasswordResetClick(agent)
                            }}
                          >
                            Reset Password
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-red-600"
                            onClick={(e) => {
                              e.preventDefault()
                              handleDeleteClick(agent)
                            }}
                          >
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <ConfirmationDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Delete Agent"
        description={`Are you sure you want to delete ${agentToDelete?.name}? This action cannot be undone and will remove all associated data.`}
        confirmText="Delete Agent"
        cancelText="Cancel"
        variant="destructive"
        onConfirm={handleDeleteConfirm}
        loading={isDeleting}
      />

      <ConfirmationDialog
        open={resetPasswordConfirmOpen}
        onOpenChange={setResetPasswordConfirmOpen}
        title="Reset Password"
        description={`Are you sure you want to reset the password for ${agentToResetPassword?.name}? A new temporary password will be generated and displayed.`}
        confirmText="Reset Password"
        cancelText="Cancel"
        variant="default"
        onConfirm={handlePasswordResetConfirm}
        loading={isResettingPassword}
      />

      {/* Password Display Dialog */}
      <Dialog
        open={passwordDialogOpen}
        onOpenChange={setPasswordDialogOpen}
        modal={true}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New Password Generated</DialogTitle>
            <DialogDescription>
              A new temporary password has been generated for {passwordResetResult?.agentName}.
              The agent will be required to change this password on their next login.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center space-x-2">
              <Input
                value={passwordResetResult?.password || ''}
                readOnly
                className="font-mono"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (passwordResetResult?.password) {
                    navigator.clipboard.writeText(passwordResetResult.password)
                    toast({
                      title: "Copied!",
                      description: "Password copied to clipboard",
                    })
                  }
                }}
              >
                Copy
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Make sure to share this password securely with the agent.
            </p>
          </div>
          <DialogFooter>
            <Button onClick={() => setPasswordDialogOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Agent Dialog */}
      <Dialog
        open={isEditModalOpen}
        onOpenChange={(open) => {
          setIsEditModalOpen(open)
          if (!open) {
            setEditingAgent(null)
            // Reset form state
            setEditFormData({
              name: '',
              email: '',
              isActive: true,
              teamId: '',
              canCreateTemplates: false,
              canAddCategories: false,
              canAddSignature: false
            })
          }
        }}
      >
        <DialogContent className="sm:max-w-[600px] max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Agent</DialogTitle>
            <DialogDescription>
              Update agent information and modify their access permissions. All fields marked with * are required.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditSubmit}>
            <div className="grid gap-2 py-2">
              <div className="space-y-1">
                <Label htmlFor="edit-name">
                  Name *
                </Label>
                <Input
                  id="edit-name"
                  name="edit-name"
                  value={editFormData.name}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, name: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="edit-email">
                  Email
                </Label>
                <Input
                  id="edit-email"
                  name="edit-email"
                  type="email"
                  value={editFormData.email}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, email: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="edit-team">
                  Team
                </Label>
                <Select
                  name="edit-team"
                  value={editFormData.teamId || 'none'}
                  onValueChange={(value) => setEditFormData(prev => ({ ...prev, teamId: value === 'none' ? '' : value }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select a team *" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No Team</SelectItem>
                    {teams.map((team) => (
                      <SelectItem key={team.id} value={team.id}>
                        <div className="flex items-center gap-2">
                          {team.color && (
                            <div
                              className="w-3 h-3 rounded-full"
                              style={{ backgroundColor: team.color }}
                            />
                          )}
                          <span>{team.name}</span>
                          {team.description && (
                            <span className="text-xs text-muted-foreground">
                              - {team.description}
                            </span>
                          )}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="edit-active">
                  Status
                </Label>
                <Select
                  name="edit-active"
                  value={editFormData.isActive ? "true" : "false"}
                  onValueChange={(value) => setEditFormData(prev => ({ ...prev, isActive: value === "true" }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="true">Active</SelectItem>
                    <SelectItem value="false">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Agent Permissions Section */}
              <div className="border-t pt-2 mt-1">
                <Label className="text-sm font-medium mb-1 block">Agent Permissions</Label>
                <p className="text-xs text-muted-foreground mb-2">Control which features this agent can access</p>
                <div className="space-y-1">
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="edit-canCreateTemplates"
                      name="edit-canCreateTemplates"
                      checked={editFormData.canCreateTemplates}
                      onCheckedChange={(checked) => setEditFormData(prev => ({ ...prev, canCreateTemplates: !!checked }))}
                    />
                    <Label htmlFor="edit-canCreateTemplates" className="text-sm font-normal">
                      Can create email templates
                    </Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="edit-canAddCategories"
                      name="edit-canAddCategories"
                      checked={editFormData.canAddCategories}
                      onCheckedChange={(checked) => setEditFormData(prev => ({ ...prev, canAddCategories: !!checked }))}
                    />
                    <Label htmlFor="edit-canAddCategories" className="text-sm font-normal">
                      Can add new email categories
                    </Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="edit-canAddSignature"
                      name="edit-canAddSignature"
                      checked={editFormData.canAddSignature}
                      onCheckedChange={(checked) => setEditFormData(prev => ({ ...prev, canAddSignature: !!checked }))}
                    />
                    <Label htmlFor="edit-canAddSignature" className="text-sm font-normal">
                      Can add/edit email signature
                    </Label>
                  </div>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => {
                setIsEditModalOpen(false)
                setEditingAgent(null)
                // Reset form state
                setEditFormData({
                  name: '',
                  email: '',
                  isActive: true,
                  teamId: '',
                  canCreateTemplates: false,
                  canAddCategories: false,
                  canAddSignature: false
                })
              }}>
                Cancel
              </Button>
              <Button type="submit">
                Update Agent
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* View Agent Details Dialog */}
      <Dialog
        open={isViewModalOpen}
        onOpenChange={(open) => {
          setIsViewModalOpen(open)
          if (!open) {
            setViewingAgent(null)
          }
        }}
      >
        <DialogContent className="sm:max-w-[700px] max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Agent Details</DialogTitle>
            <DialogDescription>
              Detailed information about {viewingAgent?.name}
            </DialogDescription>
          </DialogHeader>
          {viewingAgent && (
            <div className="space-y-6">
              {/* Basic Information */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-sm font-medium text-muted-foreground">Full Name</Label>
                  <p className="text-sm mt-1">{viewingAgent.name}</p>
                </div>
                <div>
                  <Label className="text-sm font-medium text-muted-foreground">Username</Label>
                  <p className="text-sm mt-1">@{viewingAgent.username}</p>
                </div>
                <div>
                  <Label className="text-sm font-medium text-muted-foreground">Email</Label>
                  <p className="text-sm mt-1">{viewingAgent.email || 'Not provided'}</p>
                </div>
                <div>
                  <Label className="text-sm font-medium text-muted-foreground">Status</Label>
                  <div className="mt-1">
                    <Badge variant={viewingAgent.isActive ? "default" : "secondary"}>
                      {viewingAgent.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                </div>
                {viewingAgent.teamName && (
                  <div>
                    <Label className="text-sm font-medium text-muted-foreground">Team</Label>
                    <div className="flex items-center gap-2 mt-1">
                      {viewingAgent.teamColor && (
                        <div
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: viewingAgent.teamColor }}
                        />
                      )}
                      <span className="text-sm">{viewingAgent.teamName}</span>
                    </div>
                  </div>
                )}
                <div>
                  <Label className="text-sm font-medium text-muted-foreground">Last Login</Label>
                  <p className="text-sm mt-1">
                    {viewingAgent.lastLoginAt
                      ? new Date(viewingAgent.lastLoginAt).toLocaleString()
                      : 'Never'
                    }
                  </p>
                </div>
              </div>

              {/* Performance Statistics */}
              <div>
                <Label className="text-sm font-medium text-muted-foreground">Performance Statistics</Label>
                <div className="grid grid-cols-3 gap-4 mt-2">
                  <div className="text-center p-3 border rounded-lg">
                    <p className="text-2xl font-bold">{viewingAgent.emailsHandled}</p>
                    <p className="text-xs text-muted-foreground">Emails Handled</p>
                  </div>
                  <div className="text-center p-3 border rounded-lg">
                    <p className="text-2xl font-bold">{viewingAgent.avgResponseTime}</p>
                    <p className="text-xs text-muted-foreground">Avg Response Time</p>
                  </div>
                  <div className="text-center p-3 border rounded-lg">
                    <p className="text-2xl font-bold">{viewingAgent.weeklyActions}</p>
                    <p className="text-xs text-muted-foreground">Weekly Actions</p>
                  </div>
                </div>
              </div>

              {/* Account Information */}
              <div>
                <Label className="text-sm font-medium text-muted-foreground">Account Information</Label>
                <div className="grid grid-cols-2 gap-4 mt-2">
                  <div>
                    <Label className="text-xs text-muted-foreground">Created</Label>
                    <p className="text-sm">{new Date(viewingAgent.createdAt).toLocaleString()}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Last Updated</Label>
                    <p className="text-sm">{new Date(viewingAgent.updatedAt).toLocaleString()}</p>
                  </div>
                </div>
              </div>

              {/* Email Access */}
              {viewingAgent.emailAccess && viewingAgent.emailAccess.length > 0 && (
                <div>
                  <Label className="text-sm font-medium text-muted-foreground">Email Access</Label>
                  <div className="space-y-2 mt-2">
                    {viewingAgent.emailAccess.map((access) => (
                      <div key={access.id} className="flex items-center justify-between p-2 border rounded">
                        <div>
                          <p className="text-sm font-medium">{access.emailAddress.name}</p>
                          <p className="text-xs text-muted-foreground">{access.emailAddress.email}</p>
                        </div>
                        <div className="flex gap-1">
                          {access.canRead && <Badge variant="outline" className="text-xs">Read</Badge>}
                          {access.canWrite && <Badge variant="outline" className="text-xs">Write</Badge>}
                          {access.canManage && <Badge variant="outline" className="text-xs">Manage</Badge>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsViewModalOpen(false)}>
              Close
            </Button>
            <Button onClick={() => {
              setIsViewModalOpen(false)
              if (viewingAgent) {
                handleEditClick(viewingAgent)
              }
            }}>
              Edit Agent
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
