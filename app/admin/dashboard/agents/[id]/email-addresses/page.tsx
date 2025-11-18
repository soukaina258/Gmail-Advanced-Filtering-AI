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
import { ArrowLeft, Plus, MoreHorizontal, Mail, Shield, Trash2 } from "lucide-react"

interface Agent {
  id: string
  username: string
  name: string
  email?: string
  isActive: boolean
}

interface EmailAddress {
  id: string
  email: string
  name: string
  description?: string
  isActive: boolean
}

interface AgentEmailAccess {
  id: string
  canRead: boolean
  canWrite: boolean
  canManage: boolean
  createdAt: string
  emailAddress?: EmailAddress
}

interface AvailableEmailAddress {
  id: string
  email: string
  name: string
  description?: string
  isActive: boolean
  _count?: {
    emails: number
    agents: number
  }
}

export default function AgentEmailAddressesPage() {
  const params = useParams()
  const router = useRouter()
  const agentId = params?.id as string
  const { toast } = useToast()

  const [agent, setAgent] = useState<Agent | null>(null)
  const [agentEmailAccess, setAgentEmailAccess] = useState<AgentEmailAccess[]>([])
  const [availableEmailAddresses, setAvailableEmailAddresses] = useState<AvailableEmailAddress[]>([])
  const [loading, setLoading] = useState(true)
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [selectedEmailAddressId, setSelectedEmailAddressId] = useState("")
  const [newPermissions, setNewPermissions] = useState({
    canRead: true,
    canWrite: true,
    canManage: false
  })

  useEffect(() => {
    if (agentId) {
      fetchAgentEmailAccess()
      fetchAvailableEmailAddresses()
    }
  }, [agentId])

  const fetchAgentEmailAccess = async () => {
    try {
      const response = await fetch(`/api/admin/agents/${agentId}`)
      if (response.ok) {
        const data = await response.json()
        setAgent(data.agent)
        setAgentEmailAccess(data.agent.emailAccess || [])
      } else {
        throw new Error("Failed to fetch agent email access")
      }
    } catch (error) {
      console.error("Error fetching agent email access:", error)
      toast({
        title: "Error",
        description: "Failed to fetch agent email access",
        variant: "destructive",
      })
    }
  }

  const fetchAvailableEmailAddresses = async () => {
    try {
      setLoading(true)
      const response = await fetch(`/api/admin/email-addresses`)
      if (response.ok) {
        const data = await response.json()
        // Filter out email addresses that the agent already has access to
        const available = data.emailAddresses.filter((ea: AvailableEmailAddress) =>
          !agentEmailAccess.some(access => access.emailAddress?.id === ea.id)
        )
        setAvailableEmailAddresses(available)
      } else {
        throw new Error("Failed to fetch available email addresses")
      }
    } catch (error) {
      console.error("Error fetching available email addresses:", error)
      toast({
        title: "Error",
        description: "Failed to fetch available email addresses",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleAssignEmailAddress = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedEmailAddressId) return

    try {
      const response = await fetch(`/api/admin/email-addresses/${selectedEmailAddressId}/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          agentId,
          ...newPermissions
        }),
      })

      if (response.ok) {
        const data = await response.json()
        setAgentEmailAccess([...agentEmailAccess, data.agentAccess])
        setIsAddModalOpen(false)
        setSelectedEmailAddressId("")
        setNewPermissions({ canRead: true, canWrite: true, canManage: false })
        await fetchAvailableEmailAddresses() // Refresh available email addresses
        toast({
          title: "Success",
          description: "Email address assigned successfully",
        })
      } else {
        const error = await response.json()
        throw new Error(error.error || "Failed to assign email address")
      }
    } catch (error: any) {
      console.error("Error assigning email address:", error)
      toast({
        title: "Error",
        description: error.message || "Failed to assign email address",
        variant: "destructive",
      })
    }
  }

  const handleUpdatePermissions = async (accessId: string, permissions: Partial<typeof newPermissions>) => {
    try {
      const access = agentEmailAccess.find(a => a.id === accessId)
      if (!access || !access.emailAddress?.id) return

      const response = await fetch(`/api/admin/email-addresses/${access.emailAddress.id}/agents`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          agentId,
          ...permissions
        }),
      })

      if (response.ok) {
        const data = await response.json()
        setAgentEmailAccess(agentEmailAccess.map(a => 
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

  const handleRemoveAccess = async (access: AgentEmailAccess) => {
    if (!access.emailAddress?.id || !confirm(`Are you sure you want to remove access to ${access.emailAddress?.name || 'this email address'}?`)) {
      return
    }

    try {
      const response = await fetch(`/api/admin/email-addresses/${access.emailAddress.id}/agents?agentId=${agentId}`, {
        method: "DELETE",
      })

      if (response.ok) {
        setAgentEmailAccess(agentEmailAccess.filter(a => a.id !== access.id))
        await fetchAvailableEmailAddresses() // Refresh available email addresses
        toast({
          title: "Success",
          description: "Access removed successfully",
        })
      } else {
        const error = await response.json()
        throw new Error(error.error || "Failed to remove access")
      }
    } catch (error: any) {
      console.error("Error removing access:", error)
      toast({
        title: "Error",
        description: error.message || "Failed to remove access",
        variant: "destructive",
      })
    }
  }

  if (loading && !agent) {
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
          <h1 className="text-3xl font-bold tracking-tight">Email Address Access</h1>
          <p className="text-muted-foreground">
            Manage email address access for {agent?.name} (@{agent?.username})
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Badge variant="outline" className="text-sm">
            {agentEmailAccess.length} email address{agentEmailAccess.length !== 1 ? 'es' : ''} assigned
          </Badge>
        </div>
        <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
          <DialogTrigger asChild>
            <Button disabled={availableEmailAddresses.length === 0}>
              <Plus className="mr-2 h-4 w-4" />
              Assign Email Address
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <form onSubmit={handleAssignEmailAddress}>
              <DialogHeader>
                <DialogTitle>Assign Email Address</DialogTitle>
                <DialogDescription>
                  Assign an email address to this agent with specific permissions
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <label htmlFor="emailAddress">Select Email Address</label>
                  <Select value={selectedEmailAddressId} onValueChange={setSelectedEmailAddressId} required>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose an email address..." />
                    </SelectTrigger>
                    <SelectContent>
                      {availableEmailAddresses.map((emailAddress) => (
                        <SelectItem key={emailAddress.id} value={emailAddress.id}>
                          <div className="flex items-center gap-2">
                            <Mail className="h-4 w-4" />
                            <span>{emailAddress.name} ({emailAddress.email})</span>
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
                        checked={newPermissions.canRead}
                        onCheckedChange={(checked) => 
                          setNewPermissions({ ...newPermissions, canRead: checked })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="canWrite" className="text-sm">Can Send/Reply</label>
                      <Switch
                        id="canWrite"
                        checked={newPermissions.canWrite}
                        onCheckedChange={(checked) => 
                          setNewPermissions({ ...newPermissions, canWrite: checked })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="canManage" className="text-sm">Can Manage Settings</label>
                      <Switch
                        id="canManage"
                        checked={newPermissions.canManage}
                        onCheckedChange={(checked) => 
                          setNewPermissions({ ...newPermissions, canManage: checked })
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
                <Button type="submit" disabled={!selectedEmailAddressId}>
                  Assign Email Address
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Assigned Email Addresses</CardTitle>
          <CardDescription>
            Email addresses this agent has access to and their permissions
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Email Address</TableHead>
                <TableHead>Read</TableHead>
                <TableHead>Write</TableHead>
                <TableHead>Manage</TableHead>
                <TableHead>Assigned</TableHead>
                <TableHead className="w-[70px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {agentEmailAccess.map((access) => (
                <TableRow key={access.id}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <div>{access.emailAddress?.name || 'Unknown'}</div>
                        <div className="text-sm text-muted-foreground">{access.emailAddress?.email || 'Unknown'}</div>
                      </div>
                    </div>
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
                          onClick={() => handleRemoveAccess(access)}
                          className="text-red-600"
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
          {agentEmailAccess.length === 0 && (
            <div className="text-center py-8 text-muted-foreground">
              No email addresses assigned to this agent yet.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
