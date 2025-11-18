"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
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
import { Plus, MoreHorizontal, Mail, Users, Settings, Trash2, Edit } from "lucide-react"
import { useRouter } from "next/navigation"
import { EmailAddressesSkeleton } from "@/components/skeletons/email-addresses-skeleton"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"

interface EmailAddress {
  id: string
  email: string
  name: string
  description?: string
  isActive: boolean
  createdAt: string
  updatedAt: string
  _count?: {
    emails: number
    agents: number
  }
}

export default function EmailAddressesPage() {
  const [emailAddresses, setEmailAddresses] = useState<EmailAddress[]>([])
  const [loading, setLoading] = useState(true)
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [editingEmailAddress, setEditingEmailAddress] = useState<EmailAddress | null>(null)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [emailToDelete, setEmailToDelete] = useState<EmailAddress | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null)
  const [formData, setFormData] = useState({
    email: "",
    name: "",
    description: "",
    isActive: true
  })
  const { toast } = useToast()
  const router = useRouter()

  useEffect(() => {
    fetchEmailAddresses()
  }, [])

  // Cleanup effect to handle focus and dropdown state
  useEffect(() => {
    if (!isEditDialogOpen) {
      // Ensure dropdown is closed when modal closes
      setOpenDropdownId(null)
    }
  }, [isEditDialogOpen])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      setOpenDropdownId(null)
    }
  }, [])

  const fetchEmailAddresses = async () => {
    try {
      setLoading(true)
      const response = await fetch("/api/admin/email-addresses", {
        credentials: 'include'
      })
      
      if (response.ok) {
        const data = await response.json()
        setEmailAddresses(data.emailAddresses || [])
      } else {
        throw new Error("Failed to fetch email addresses")
      }
    } catch (error) {
      console.error("Error fetching email addresses:", error)
      toast({
        title: "Error",
        description: "Failed to fetch email addresses",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleCreateEmailAddress = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const response = await fetch("/api/admin/email-addresses", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: 'include',
        body: JSON.stringify(formData),
      })

      if (response.ok) {
        toast({
          title: "Success",
          description: "Email address created successfully",
        })
        setIsCreateDialogOpen(false)
        setFormData({ email: "", name: "", description: "", isActive: true })
        fetchEmailAddresses()
      } else {
        const errorData = await response.json()
        throw new Error(errorData.error || "Failed to create email address")
      }
    } catch (error) {
      console.error("Error creating email address:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to create email address",
        variant: "destructive",
      })
    }
  }

  const handleEditEmailAddress = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingEmailAddress) return

    try {
      const response = await fetch(`/api/admin/email-addresses/${editingEmailAddress.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: 'include',
        body: JSON.stringify(formData),
      })

      if (response.ok) {
        toast({
          title: "Success",
          description: "Email address updated successfully",
        })
        closeEditDialog()
        fetchEmailAddresses()
      } else {
        const errorData = await response.json()
        throw new Error(errorData.error || "Failed to update email address")
      }
    } catch (error) {
      console.error("Error updating email address:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to update email address",
        variant: "destructive",
      })
    }
  }

  const handleDeleteClick = (emailAddress: EmailAddress) => {
    setEmailToDelete(emailAddress)
    setDeleteConfirmOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!emailToDelete) return

    try {
      setIsDeleting(true)
      const response = await fetch(`/api/admin/email-addresses/${emailToDelete.id}`, {
        method: "DELETE",
        credentials: 'include'
      })

      if (response.ok) {
        toast({
          title: "Success",
          description: `${emailToDelete.name} has been deleted successfully`,
        })
        fetchEmailAddresses()
        setDeleteConfirmOpen(false)
        setEmailToDelete(null)
      } else {
        const errorData = await response.json()
        throw new Error(errorData.error || "Failed to delete email address")
      }
    } catch (error) {
      console.error("Error deleting email address:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to delete email address",
        variant: "destructive",
      })
    } finally {
      setIsDeleting(false)
    }
  }

  const openEditDialog = (emailAddress: EmailAddress) => {
    // Close any open dropdown first
    setOpenDropdownId(null)
    setEditingEmailAddress(emailAddress)
    setFormData({
      email: emailAddress.email,
      name: emailAddress.name,
      description: emailAddress.description || "",
      isActive: emailAddress.isActive
    })
    setIsEditDialogOpen(true)
  }

  const closeEditDialog = () => {
    setIsEditDialogOpen(false)
    setEditingEmailAddress(null)
    setFormData({ email: "", name: "", description: "", isActive: true })
    // Ensure any dropdown is closed
    setOpenDropdownId(null)
    // Small delay to ensure proper cleanup
    setTimeout(() => {
      // Force focus back to document body to prevent focus trapping
      if (document.activeElement && document.activeElement !== document.body) {
        (document.activeElement as HTMLElement).blur?.()
      }
    }, 100)
  }

  const resetForm = () => {
    setFormData({ email: "", name: "", description: "", isActive: true })
    setEditingEmailAddress(null)
  }

  if (loading) {
    return <EmailAddressesSkeleton />
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Email Addresses</h1>
          <p className="text-muted-foreground">Manage system email addresses and their configurations</p>
        </div>
        <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={resetForm}>
              <Plus className="mr-2 h-4 w-4" />
              Add Email Address
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <form onSubmit={handleCreateEmailAddress}>
              <DialogHeader>
                <DialogTitle>Add New Email Address</DialogTitle>
                <DialogDescription>
                  Add a new email address to the system for agent management.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label htmlFor="email">Email Address</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="example@company.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    required
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="name">Display Name</Label>
                  <Input
                    id="name"
                    placeholder="Support Team"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="description">Description (Optional)</Label>
                  <Textarea
                    id="description"
                    placeholder="Description of this email address..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  />
                </div>
                <div className="flex items-center space-x-2">
                  <Switch
                    id="isActive"
                    checked={formData.isActive}
                    onCheckedChange={(checked) => setFormData({ ...formData, isActive: checked })}
                  />
                  <Label htmlFor="isActive">Active</Label>
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsCreateDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit">
                  Create Email Address
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Email Addresses</CardTitle>
          <CardDescription>
            Manage email addresses that agents can access and monitor.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {emailAddresses.length === 0 ? (
            <div className="text-center py-8">
              <Mail className="mx-auto h-12 w-12 text-muted-foreground" />
              <h3 className="mt-2 text-sm font-semibold text-muted-foreground">No email addresses</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Get started by adding your first email address.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Email Address</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Emails</TableHead>
                  <TableHead>Agents</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {emailAddresses.map((emailAddress) => (
                  <TableRow key={emailAddress.id}>
                    <TableCell>
                      <div>
                        <div className="font-medium">{emailAddress.name}</div>
                        <div className="text-sm text-muted-foreground">{emailAddress.email}</div>
                        {emailAddress.description && (
                          <div className="text-xs text-muted-foreground mt-1">
                            {emailAddress.description}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={emailAddress.isActive ? "default" : "secondary"}>
                        {emailAddress.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell>{emailAddress._count?.emails || 0}</TableCell>
                    <TableCell>{emailAddress._count?.agents || 0}</TableCell>
                    <TableCell>
                      {new Date(emailAddress.createdAt).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu
                        open={openDropdownId === emailAddress.id}
                        onOpenChange={(open) => setOpenDropdownId(open ? emailAddress.id : null)}
                      >
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" className="h-8 w-8 p-0">
                            <span className="sr-only">Open menu</span>
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuLabel>Actions</DropdownMenuLabel>
                          <DropdownMenuItem onClick={() => openEditDialog(emailAddress)}>
                            <Edit className="mr-2 h-4 w-4" />
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => {
                              setOpenDropdownId(null)
                              router.push(`/admin-dashboard/dashboard/email-addresses/${emailAddress.id}`)
                            }}
                          >
                            <Settings className="mr-2 h-4 w-4" />
                            Manage Agents
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => {
                              setOpenDropdownId(null)
                              handleDeleteClick(emailAddress)
                            }}
                            className="text-destructive"
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            Delete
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

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={(open) => {
        if (!open) {
          closeEditDialog()
        }
      }}>
        <DialogContent className="sm:max-w-[425px]">
          <form onSubmit={handleEditEmailAddress}>
            <DialogHeader>
              <DialogTitle>Edit Email Address</DialogTitle>
              <DialogDescription>
                Update the email address information.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="edit-email">Email Address</Label>
                <Input
                  id="edit-email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-name">Display Name</Label>
                <Input
                  id="edit-name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-description">Description (Optional)</Label>
                <Textarea
                  id="edit-description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                />
              </div>
              <div className="flex items-center space-x-2">
                <Switch
                  id="edit-isActive"
                  checked={formData.isActive}
                  onCheckedChange={(checked) => setFormData({ ...formData, isActive: checked })}
                />
                <Label htmlFor="edit-isActive">Active</Label>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeEditDialog}>
                Cancel
              </Button>
              <Button type="submit">
                Update Email Address
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Delete Email Address"
        description={`Are you sure you want to delete "${emailToDelete?.name}" (${emailToDelete?.email})? This action cannot be undone and will affect all associated emails and agent access.`}
        confirmText="Delete Email Address"
        cancelText="Cancel"
        variant="destructive"
        onConfirm={handleDeleteConfirm}
        loading={isDeleting}
      />
    </div>
  )
}
