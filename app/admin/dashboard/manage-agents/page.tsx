"use client"
import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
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
import { useToast } from "@/components/ui/use-toast"

interface EmailAccess {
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
}

interface Agent {
  id: string
  username: string
  name: string
  email?: string
  isActive: boolean
  lastLoginAt?: string
  createdAt: string
  emailsHandled: number
  avgResponseTime: string
  weeklyActions: number
  _count: {
    emailActions: number
    agentStatistics: number
    emailAccess: number
  }
  emailAccess: EmailAccess[]
}

const getStatusFromLastLogin = (lastLoginAt?: string, isActive?: boolean): string => {
  if (!isActive) return "Inactive"
  if (!lastLoginAt) return "Never logged in"

  const lastLogin = new Date(lastLoginAt)
  const now = new Date()
  const diffMinutes = Math.floor((now.getTime() - lastLogin.getTime()) / (1000 * 60))

  if (diffMinutes < 30) return "Online"
  if (diffMinutes < 1440) return "Away" // 24 hours
  return "Offline"
}

const getStatusVariant = (status: string): "default" | "secondary" | "outline" | "destructive" => {
  switch (status) {
    case "Online": return "default"
    case "Away": return "outline"
    case "Offline": return "secondary"
    case "Inactive": return "destructive"
    default: return "secondary"
  }
}

export default function ManageAgentsPage() {
  const router = useRouter()
  const [agents, setAgents] = useState<Agent[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { toast } = useToast()

  // Fetch agents on component mount
  useEffect(() => {
    fetchAgents()
  }, [])

  const fetchAgents = async () => {
    try {
      setIsLoading(true)
      const response = await fetch("/api/admin/agents")
      if (response.ok) {
        const data = await response.json()
        setAgents(data.agents || [])
      } else {
        toast({
          title: "Error",
          description: "Failed to fetch agents",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Fetch agents error:", error)
      toast({
        title: "Error",
        description: "Failed to fetch agents",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handleAddAgent = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setIsSubmitting(true)

    const form = event.currentTarget
    const formData = new FormData(form)
    const agentData = {
      username: formData.get("username") as string,
      name: formData.get("name") as string,
      email: formData.get("email") as string,
      password: formData.get("password") as string,
    }

    try {
      const response = await fetch("/api/admin/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(agentData),
      })

      if (response.ok) {
        const data = await response.json()
        toast({
          title: "Success",
          description: data.message || "Agent created successfully",
        })
        setIsAddDialogOpen(false)
        fetchAgents() // Refresh the list
        form.reset() // Reset the form
      } else {
        const error = await response.json()
        toast({
          title: "Error",
          description: error.error || "Failed to create agent",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Add agent error:", error)
      toast({
        title: "Error",
        description: "Failed to create agent",
        variant: "destructive",
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleEditAgent = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedAgent) return

    setIsSubmitting(true)

    const formData = new FormData(event.currentTarget)
    const agentData = {
      username: formData.get("username") as string,
      name: formData.get("name") as string,
      email: formData.get("email") as string,
      password: formData.get("password") as string,
      isActive: formData.get("status") === "active",
    }

    try {
      const response = await fetch(`/api/admin/agents/${selectedAgent.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(agentData),
      })

      if (response.ok) {
        const data = await response.json()
        toast({
          title: "Success",
          description: data.message || "Agent updated successfully",
        })
        setIsEditDialogOpen(false)
        setSelectedAgent(null)
        fetchAgents() // Refresh the list
      } else {
        const error = await response.json()
        toast({
          title: "Error",
          description: error.error || "Failed to update agent",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Edit agent error:", error)
      toast({
        title: "Error",
        description: "Failed to update agent",
        variant: "destructive",
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleForcePasswordReset = async (agentId: string, agentName: string) => {
    if (!confirm(`Force password reset for agent "${agentName}"? They will need to change their password on next login.`)) {
      return
    }

    try {
      const response = await fetch(`/api/admin/agents/${agentId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mustChangePassword: true
        }),
      })

      if (response.ok) {
        const data = await response.json()
        toast({
          title: "Success",
          description: `Password reset forced for ${agentName}. They will need to change their password on next login.`,
        })
        fetchAgents() // Refresh the list
      } else {
        const error = await response.json()
        toast({
          title: "Error",
          description: error.error || "Failed to force password reset",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Force password reset error:", error)
      toast({
        title: "Error",
        description: "Failed to force password reset",
        variant: "destructive",
      })
    }
  }

  const handleDeleteAgent = async (agentId: string, agentName: string) => {
    if (!confirm(`Are you sure you want to delete agent "${agentName}"? This action cannot be undone.`)) {
      return
    }

    try {
      const response = await fetch(`/api/admin/agents/${agentId}`, {
        method: "DELETE",
      })

      if (response.ok) {
        const data = await response.json()
        toast({
          title: "Success",
          description: data.message || "Agent deleted successfully",
        })
        fetchAgents() // Refresh the list
      } else {
        const error = await response.json()
        toast({
          title: "Error",
          description: error.error || "Failed to delete agent",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Delete agent error:", error)
      toast({
        title: "Error",
        description: "Failed to delete agent",
        variant: "destructive",
      })
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin" />
        <span className="ml-2">Loading agents...</span>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Manage Agents</h1>
        <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <UserPlus className="mr-2 h-4 w-4" /> Add New Agent
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>Add New Agent</DialogTitle>
              <DialogDescription>Create a new agent account with login credentials.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleAddAgent}>
              <div className="grid gap-4 py-4">
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="username" className="text-right">
                    Username
                  </Label>
                  <Input id="username" name="username" className="col-span-3" required />
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="name" className="text-right">
                    Full Name
                  </Label>
                  <Input id="name" name="name" className="col-span-3" required />
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="email" className="text-right">
                    Email
                  </Label>
                  <Input id="email" name="email" type="email" className="col-span-3" />
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="password" className="text-right">
                    Password
                  </Label>
                  <Input id="password" name="password" type="password" className="col-span-3" required />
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

        {/* Edit Agent Dialog */}
        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>Edit Agent</DialogTitle>
              <DialogDescription>Update agent information and credentials.</DialogDescription>
            </DialogHeader>
            {selectedAgent && (
              <form onSubmit={handleEditAgent}>
                <div className="grid gap-4 py-4">
                  <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="edit-username" className="text-right">
                      Username
                    </Label>
                    <Input
                      id="edit-username"
                      name="username"
                      defaultValue={selectedAgent.username}
                      className="col-span-3"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="edit-name" className="text-right">
                      Full Name
                    </Label>
                    <Input
                      id="edit-name"
                      name="name"
                      defaultValue={selectedAgent.name}
                      className="col-span-3"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="edit-email" className="text-right">
                      Email
                    </Label>
                    <Input
                      id="edit-email"
                      name="email"
                      type="email"
                      defaultValue={selectedAgent.email || ""}
                      className="col-span-3"
                    />
                  </div>
                  <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="edit-password" className="text-right">
                      New Password
                    </Label>
                    <Input
                      id="edit-password"
                      name="password"
                      type="password"
                      placeholder="Leave blank to keep current"
                      className="col-span-3"
                    />
                  </div>
                  <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="edit-status" className="text-right">
                      Status
                    </Label>
                    <Select name="status" defaultValue={selectedAgent.isActive ? "active" : "inactive"}>
                      <SelectTrigger className="col-span-3">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="inactive">Inactive</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <DialogFooter>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Updating...
                      </>
                    ) : (
                      "Update Agent"
                    )}
                  </Button>
                </DialogFooter>
              </form>
            )}
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="hidden md:table-cell">Username</TableHead>
                <TableHead className="hidden lg:table-cell">Email</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden xl:table-cell">Email Addresses</TableHead>
                <TableHead className="hidden sm:table-cell">Avg. Response</TableHead>
                <TableHead className="hidden sm:table-cell">Emails Handled</TableHead>
                <TableHead className="hidden md:table-cell">Last Login</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {agents.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                    No agents found. Create your first agent to get started.
                  </TableCell>
                </TableRow>
              ) : (
                agents.map((agent) => {
                  const status = getStatusFromLastLogin(agent.lastLoginAt, agent.isActive)
                  return (
                    <TableRow key={agent.id}>
                      <TableCell className="font-medium">{agent.name}</TableCell>
                      <TableCell className="hidden md:table-cell">{agent.username}</TableCell>
                      <TableCell className="hidden lg:table-cell">{agent.email || "—"}</TableCell>
                      <TableCell>
                        <Badge variant={getStatusVariant(status)}>{status}</Badge>
                      </TableCell>
                      <TableCell className="hidden xl:table-cell">
                        <div className="flex flex-wrap gap-1">
                          {agent.emailAccess && agent.emailAccess.length > 0 ? (
                            agent.emailAccess.slice(0, 2).map((access) => (
                              <Badge key={access.id} variant="outline" className="text-xs">
                                {access.emailAddress?.name || 'Unknown'}
                              </Badge>
                            ))
                          ) : (
                            <span className="text-muted-foreground text-sm">No access</span>
                          )}
                          {agent.emailAccess && agent.emailAccess.length > 2 && (
                            <Badge variant="outline" className="text-xs">
                              +{agent.emailAccess.length - 2} more
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">{agent.avgResponseTime}</TableCell>
                      <TableCell className="hidden sm:table-cell">{agent.emailsHandled}</TableCell>
                      <TableCell className="hidden md:table-cell">
                        {agent.lastLoginAt
                          ? new Date(agent.lastLoginAt).toLocaleDateString()
                          : "Never"
                        }
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button aria-haspopup="true" size="icon" variant="ghost">
                              <MoreHorizontal className="h-4 w-4" />
                              <span className="sr-only">Toggle menu</span>
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                            <DropdownMenuItem
                              onClick={() => {
                                setSelectedAgent(agent)
                                setIsEditDialogOpen(true)
                              }}
                            >
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => router.push(`/admin/dashboard/agents/${agent.id}/email-addresses`)}
                            >
                              Manage Email Addresses
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleForcePasswordReset(agent.id, agent.name)}
                            >
                              Force Password Reset
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-red-600"
                              onClick={() => handleDeleteAgent(agent.id, agent.name)}
                            >
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
