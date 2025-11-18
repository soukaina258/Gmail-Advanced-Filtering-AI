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
  const router = useRouter()
  const [emailAddresses, setEmailAddresses] = useState<EmailAddress[]>([])
  const [loading, setLoading] = useState(true)
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [editingEmailAddress, setEditingEmailAddress] = useState<EmailAddress | null>(null)
  const { toast } = useToast()

  // Form state
  const [formData, setFormData] = useState({
    email: "",
    name: "",
    description: "",
    isActive: true
  })

  useEffect(() => {
    fetchEmailAddresses()
  }, [])

  const fetchEmailAddresses = async () => {
    try {
      setLoading(true)
      const response = await fetch("/api/admin/email-addresses")
      if (response.ok) {
        const data = await response.json()
        setEmailAddresses(data.emailAddresses)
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

  const handleAddEmailAddress = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const response = await fetch("/api/admin/email-addresses", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(formData),
      })

      if (response.ok) {
        const data = await response.json()
        setEmailAddresses([data.emailAddress, ...emailAddresses])
        setIsAddModalOpen(false)
        setFormData({ email: "", name: "", description: "", isActive: true })
        toast({
          title: "Success",
          description: "Email address added successfully",
        })
      } else {
        const error = await response.json()
        throw new Error(error.error || "Failed to add email address")
      }
    } catch (error: any) {
      console.error("Error adding email address:", error)
      toast({
        title: "Error",
        description: error.message || "Failed to add email address",
        variant: "destructive",
      })
    }
  }

  const handleEditEmailAddress = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingEmailAddress) return

    try {
      const response = await fetch("/api/admin/email-addresses", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: editingEmailAddress.id,
          ...formData
        }),
      })

      if (response.ok) {
        const data = await response.json()
        setEmailAddresses(emailAddresses.map(ea => 
          ea.id === editingEmailAddress.id ? { ...ea, ...data.emailAddress } : ea
        ))
        setIsEditModalOpen(false)
        setEditingEmailAddress(null)
        setFormData({ email: "", name: "", description: "", isActive: true })
        toast({
          title: "Success",
          description: "Email address updated successfully",
        })
      } else {
        const error = await response.json()
        throw new Error(error.error || "Failed to update email address")
      }
    } catch (error: any) {
      console.error("Error updating email address:", error)
      toast({
        title: "Error",
        description: error.message || "Failed to update email address",
        variant: "destructive",
      })
    }
  }

  const handleDeleteEmailAddress = async (emailAddress: EmailAddress) => {
    if (!confirm(`Are you sure you want to delete "${emailAddress.name}" (${emailAddress.email})?`)) {
      return
    }

    try {
      const response = await fetch(`/api/admin/email-addresses?id=${emailAddress.id}`, {
        method: "DELETE",
      })

      if (response.ok) {
        setEmailAddresses(emailAddresses.filter(ea => ea.id !== emailAddress.id))
        toast({
          title: "Success",
          description: "Email address deleted successfully",
        })
      } else {
        const error = await response.json()
        throw new Error(error.error || "Failed to delete email address")
      }
    } catch (error: any) {
      console.error("Error deleting email address:", error)
      toast({
        title: "Error",
        description: error.message || "Failed to delete email address",
        variant: "destructive",
      })
    }
  }

  const openEditModal = (emailAddress: EmailAddress) => {
    setEditingEmailAddress(emailAddress)
    setFormData({
      email: emailAddress.email,
      name: emailAddress.name,
      description: emailAddress.description || "",
      isActive: emailAddress.isActive
    })
    setIsEditModalOpen(true)
  }

  const resetForm = () => {
    setFormData({ email: "", name: "", description: "", isActive: true })
    setEditingEmailAddress(null)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-lg">Loading email addresses...</div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Email Addresses</h1>
          <p className="text-muted-foreground">
            Manage email addresses and assign them to agents
          </p>
        </div>
        <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
          <DialogTrigger asChild>
            <Button onClick={resetForm}>
              <Plus className="mr-2 h-4 w-4" />
              Add Email Address
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <form onSubmit={handleAddEmailAddress}>
              <DialogHeader>
                <DialogTitle>Add Email Address</DialogTitle>
                <DialogDescription>
                  Add a new email address to the system
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label htmlFor="email">Email Address</Label>
                  <Input
                    id="email"
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="example@company.com"
                    required
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="name">Display Name</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Support Team"
                    required
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Optional description..."
                    rows={3}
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
                <Button type="button" variant="outline" onClick={() => setIsAddModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit">Add Email Address</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Email Addresses ({emailAddresses.length})</CardTitle>
          <CardDescription>
            Manage email addresses and their agent assignments
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Email Address</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Emails</TableHead>
                <TableHead>Agents</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="w-[70px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {emailAddresses.map((emailAddress) => (
                <TableRow key={emailAddress.id}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4 text-muted-foreground" />
                      {emailAddress.email}
                    </div>
                  </TableCell>
                  <TableCell>{emailAddress.name}</TableCell>
                  <TableCell>
                    <Badge variant={emailAddress.isActive ? "default" : "secondary"}>
                      {emailAddress.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </TableCell>
                  <TableCell>{emailAddress._count?.emails || 0}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Users className="h-4 w-4 text-muted-foreground" />
                      {emailAddress._count?.agents || 0}
                    </div>
                  </TableCell>
                  <TableCell>
                    {new Date(emailAddress.createdAt).toLocaleDateString()}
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
                        <DropdownMenuItem onClick={() => openEditModal(emailAddress)}>
                          <Edit className="mr-2 h-4 w-4" />
                          Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => router.push(`/admin/dashboard/email-addresses/${emailAddress.id}/agents`)}>
                          <Settings className="mr-2 h-4 w-4" />
                          Manage Agents
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem 
                          onClick={() => handleDeleteEmailAddress(emailAddress)}
                          className="text-red-600"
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
        </CardContent>
      </Card>

      {/* Edit Modal */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <form onSubmit={handleEditEmailAddress}>
            <DialogHeader>
              <DialogTitle>Edit Email Address</DialogTitle>
              <DialogDescription>
                Update email address information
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
                <Label htmlFor="edit-description">Description</Label>
                <Textarea
                  id="edit-description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={3}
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
              <Button type="button" variant="outline" onClick={() => setIsEditModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Update Email Address</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
