"use client"

import { useState, useEffect } from "react"
import { useParams, useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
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
import { ArrowLeft, Plus, MoreHorizontal, Mail, Shield, Edit, Trash2 } from "lucide-react"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"

interface EmailAddress {
  id: string
  email: string
  name: string
  description?: string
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

export default function TeamEmailAddressesPage() {
  const params = useParams()
  const router = useRouter()
  const teamId = params.id as string
  const { toast } = useToast()

  const [team, setTeam] = useState<Team | null>(null)
  const [emailAccess, setEmailAccess] = useState<TeamEmailAccess[]>([])
  const [loading, setLoading] = useState(true)
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [availableEmailAddresses, setAvailableEmailAddresses] = useState<AvailableEmailAddress[]>([])
  const [selectedEmailAddressId, setSelectedEmailAddressId] = useState("")
  const [newPermissions, setNewPermissions] = useState({
    canRead: true,
    canWrite: true,
    canManage: false
  })
  const [deleteAccessId, setDeleteAccessId] = useState<string | null>(null)

  const fetchTeamEmailAccess = async () => {
    try {
      const response = await fetch(`/api/admin/teams/${teamId}/email-addresses`, {
        credentials: 'include'
      })

      if (response.ok) {
        const data = await response.json()
        setTeam(data.team)
        setEmailAccess(data.emailAccess)
      } else {
        throw new Error("Failed to fetch team email access")
      }
    } catch (error) {
      console.error("Error fetching team email access:", error)
      toast({
        title: "Error",
        description: "Failed to load team email access",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const fetchAvailableEmailAddresses = async () => {
    try {
      // Get all email addresses and filter out ones already assigned to this team
      const response = await fetch("/api/admin/email-addresses", {
        credentials: 'include'
      })

      if (response.ok) {
        const data = await response.json()
        const assignedIds = emailAccess.map(access => access.emailAddress.id)
        const available = data.emailAddresses.filter((addr: AvailableEmailAddress) => 
          !assignedIds.includes(addr.id) && addr.isActive
        )
        setAvailableEmailAddresses(available)
      } else {
        throw new Error("Failed to fetch available email addresses")
      }
    } catch (error) {
      console.error("Error fetching available email addresses:", error)
      toast({
        title: "Error",
        description: "Failed to load available email addresses",
        variant: "destructive",
      })
    }
  }

  useEffect(() => {
    fetchTeamEmailAccess()
  }, [teamId])

  const handleAddEmailAccess = async () => {
    if (!selectedEmailAddressId) return

    try {
      const response = await fetch(`/api/admin/teams/${teamId}/email-addresses`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: 'include',
        body: JSON.stringify({
          emailAddressId: selectedEmailAddressId,
          ...newPermissions
        }),
      })

      if (response.ok) {
        toast({
          title: "Success",
          description: "Email address access granted successfully",
        })
        setIsAddModalOpen(false)
        setSelectedEmailAddressId("")
        setNewPermissions({ canRead: true, canWrite: true, canManage: false })
        fetchTeamEmailAccess()
      } else {
        const errorData = await response.json()
        throw new Error(errorData.error || "Failed to grant email access")
      }
    } catch (error) {
      console.error("Error adding email access:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to grant email access",
        variant: "destructive",
      })
    }
  }

  const handleRemoveEmailAccess = async (emailAddressId: string) => {
    try {
      const response = await fetch(`/api/admin/teams/${teamId}/email-addresses`, {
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
          description: "Email address access removed successfully",
        })
        fetchTeamEmailAccess()
      } else {
        const errorData = await response.json()
        throw new Error(errorData.error || "Failed to remove email access")
      }
    } catch (error) {
      console.error("Error removing email access:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to remove email access",
        variant: "destructive",
      })
    } finally {
      setDeleteAccessId(null)
    }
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
        <Card className="animate-pulse">
          <CardHeader>
            <div className="h-4 bg-muted rounded w-1/4"></div>
            <div className="h-3 bg-muted rounded w-1/2"></div>
          </CardHeader>
          <CardContent>
            <div className="h-32 bg-muted rounded"></div>
          </CardContent>
        </Card>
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
        <div>
          <h1 className="text-2xl font-bold">Email Access - {team.name}</h1>
          <p className="text-muted-foreground">
            Manage which email addresses this team can access
          </p>
        </div>
        <div className="ml-auto">
          <Dialog open={isAddModalOpen} onOpenChange={(open) => {
            setIsAddModalOpen(open)
            if (open) fetchAvailableEmailAddresses()
          }}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Grant Access
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px]">
              <DialogHeader>
                <DialogTitle>Grant Email Access</DialogTitle>
                <DialogDescription>
                  Select an email address and configure permissions for this team.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label htmlFor="email-select">Select Email Address</Label>
                  <Select value={selectedEmailAddressId} onValueChange={setSelectedEmailAddressId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose an email address" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableEmailAddresses.map((emailAddr) => (
                        <SelectItem key={emailAddr.id} value={emailAddr.id}>
                          <div>
                            <div className="font-medium">{emailAddr.name}</div>
                            <div className="text-sm text-muted-foreground">{emailAddr.email}</div>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="space-y-3">
                  <Label>Permissions</Label>
                  <div className="space-y-2">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="can-read"
                        checked={newPermissions.canRead}
                        onCheckedChange={(checked) => 
                          setNewPermissions({ ...newPermissions, canRead: !!checked })
                        }
                      />
                      <Label htmlFor="can-read" className="text-sm">
                        Read - View emails and conversations
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="can-write"
                        checked={newPermissions.canWrite}
                        onCheckedChange={(checked) => 
                          setNewPermissions({ ...newPermissions, canWrite: !!checked })
                        }
                      />
                      <Label htmlFor="can-write" className="text-sm">
                        Write - Send replies and compose emails
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="can-manage"
                        checked={newPermissions.canManage}
                        onCheckedChange={(checked) => 
                          setNewPermissions({ ...newPermissions, canManage: !!checked })
                        }
                      />
                      <Label htmlFor="can-manage" className="text-sm">
                        Manage - Configure settings and categories
                      </Label>
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setIsAddModalOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleAddEmailAccess} disabled={!selectedEmailAddressId}>
                  Grant Access
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Email Address Access</CardTitle>
          <CardDescription>
            {emailAccess.length} email address{emailAccess.length !== 1 ? 'es' : ''} assigned to this team
          </CardDescription>
        </CardHeader>
        <CardContent>
          {emailAccess.length === 0 ? (
            <div className="text-center py-8">
              <Mail className="mx-auto h-12 w-12 text-muted-foreground" />
              <h3 className="mt-2 text-sm font-semibold text-muted-foreground">No email access</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Grant access to email addresses so team members can manage them.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Email Address</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Permissions</TableHead>
                  <TableHead>Granted</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {emailAccess.map((access) => (
                  <TableRow key={access.id}>
                    <TableCell>
                      <div>
                        <div className="font-medium">{access.emailAddress.name}</div>
                        <div className="text-sm text-muted-foreground">{access.emailAddress.email}</div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={access.emailAddress.isActive ? "default" : "secondary"}>
                        {access.emailAddress.isActive ? "Active" : "Inactive"}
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
                          <DropdownMenuItem onClick={() => router.push(`/admin-dashboard/dashboard/email-addresses/${access.emailAddress.id}`)}>
                            <Mail className="mr-2 h-4 w-4" />
                            View Email Address
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem 
                            onClick={() => setDeleteAccessId(access.emailAddress.id)}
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

      <ConfirmationDialog
        open={deleteAccessId !== null}
        onOpenChange={(open) => !open && setDeleteAccessId(null)}
        title="Remove Email Access"
        description="Are you sure you want to remove this team's access to the email address? All team members will lose access to this email address."
        onConfirm={() => deleteAccessId && handleRemoveEmailAccess(deleteAccessId)}
        confirmText="Remove Access"
        variant="destructive"
      />
    </div>
  )
}
