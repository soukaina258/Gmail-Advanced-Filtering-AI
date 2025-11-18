"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useToast } from "@/components/ui/use-toast"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Plus, Mail, Link, Unlink, GitBranch } from "lucide-react"

// Updated interface to match API response
interface EmailAddress {
  id: string
  email: string
  name: string
  description?: string
  isActive: boolean
  createdAt: string
  parentId?: string | null
  children?: EmailAddress[]
}

// Interfaces for API response data
interface ApiEmailAddress {
  id: string
  email: string
  name: string
  description?: string
  isActive: boolean
  createdAt: string
  parentId?: string | null
  children?: ApiEmailAddress[]
}

interface EmailHierarchyResponse {
  emailHierarchy: ApiEmailAddress[]
}

interface EmailAddressesResponse {
  emailAddresses: ApiEmailAddress[]
}

export default function EmailHierarchyPage() {
  const [emailHierarchy, setEmailHierarchy] = useState<EmailAddress[]>([])
  const [allEmailAddresses, setAllEmailAddresses] = useState<EmailAddress[]>([])
  const [loading, setLoading] = useState(true)
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const { toast } = useToast()

  // Form state
  const [formData, setFormData] = useState({
    parentId: "",
    childId: ""
  })

  useEffect(() => {
    fetchEmailHierarchy()
    fetchAllEmailAddresses()
  }, [])

  const fetchEmailHierarchy = async () => {
    try {
      setLoading(true)
      const response = await fetch("/api/admin/email-hierarchy")
      if (response.ok) {
        const data: EmailHierarchyResponse = await response.json()
        // Ensure we have a valid array
        const hierarchy = Array.isArray(data.emailHierarchy) ? data.emailHierarchy : []
        // Ensure each item has the required properties
        const validatedHierarchy = hierarchy.map((item) => ({
          id: item.id || "",
          email: item.email || "",
          name: item.name || "",
          description: item.description || "",
          isActive: item.isActive !== undefined ? item.isActive : true,
          createdAt: item.createdAt || new Date().toISOString(),
          parentId: item.parentId !== undefined ? item.parentId : undefined,
          children: Array.isArray(item.children) ? item.children.map((child) => ({
            id: child.id || "",
            email: child.email || "",
            name: child.name || "",
            description: child.description || "",
            isActive: child.isActive !== undefined ? child.isActive : true,
            createdAt: child.createdAt || new Date().toISOString(),
            parentId: child.parentId !== undefined ? child.parentId : undefined
          })) : []
        }))
        setEmailHierarchy(validatedHierarchy)
      } else {
        throw new Error("Failed to fetch email address hierarchy")
      }
    } catch (error) {
      console.error("Error fetching email address hierarchy:", error)
      toast({
        title: "Error",
        description: "Failed to fetch email address hierarchy",
        variant: "destructive",
      })
      // Set empty array on error to prevent UI issues
      setEmailHierarchy([])
    } finally {
      setLoading(false)
    }
  }

  const fetchAllEmailAddresses = async () => {
    try {
      const response = await fetch("/api/admin/email-addresses")
      if (response.ok) {
        const data: EmailAddressesResponse = await response.json()
        // Ensure we have a valid array
        const addresses = Array.isArray(data.emailAddresses) ? data.emailAddresses : []
        // Ensure each item has the required properties
        const validatedAddresses = addresses.map((item) => ({
          id: item.id || "",
          email: item.email || "",
          name: item.name || "",
          description: item.description || "",
          isActive: item.isActive !== undefined ? item.isActive : true,
          createdAt: item.createdAt || new Date().toISOString(),
          parentId: item.parentId !== undefined ? item.parentId : undefined
        }))
        setAllEmailAddresses(validatedAddresses)
      }
    } catch (error) {
      console.error("Error fetching all email addresses:", error)
      // Set empty array on error to prevent UI issues
      setAllEmailAddresses([])
    }
  }

  const handleCreateRelationship = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const response = await fetch("/api/admin/email-hierarchy", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(formData),
      })

      if (response.ok) {
        await fetchEmailHierarchy()
        setIsAddModalOpen(false)
        setFormData({ parentId: "", childId: "" })
        toast({
          title: "Success",
          description: "Email address relationship created successfully",
        })
      } else {
        const error = await response.json()
        throw new Error(error.error || "Failed to create email address relationship")
      }
    } catch (error: any) {
      console.error("Error creating email address relationship:", error)
      toast({
        title: "Error",
        description: error.message || "Failed to create email address relationship",
        variant: "destructive",
      })
    }
  }

  const handleRemoveRelationship = async (childId: string) => {
    if (!confirm("Are you sure you want to remove this relationship?")) {
      return
    }

    try {
      const response = await fetch(`/api/admin/email-hierarchy?childId=${childId}`, {
        method: "DELETE",
      })

      if (response.ok) {
        await fetchEmailHierarchy()
        toast({
          title: "Success",
          description: "Email address relationship removed successfully",
        })
      } else {
        const error = await response.json()
        throw new Error(error.error || "Failed to remove email address relationship")
      }
    } catch (error: any) {
      console.error("Error removing email address relationship:", error)
      toast({
        title: "Error",
        description: error.message || "Failed to remove email address relationship",
        variant: "destructive",
      })
    }
  }

  const resetForm = () => {
    setFormData({ parentId: "", childId: "" })
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-lg">Loading email address hierarchy...</div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Email Address Hierarchy</h1>
          <p className="text-muted-foreground">
            Manage parent-child relationships between email accounts
          </p>
        </div>
        <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
          <DialogTrigger asChild>
            <Button onClick={resetForm}>
              <Plus className="mr-2 h-4 w-4" />
              Add Relationship
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <form onSubmit={handleCreateRelationship}>
              <DialogHeader>
                <DialogTitle>Add Email Address Relationship</DialogTitle>
                <DialogDescription>
                  Create a parent-child relationship between email accounts
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label htmlFor="parentId">Parent Email</Label>
                  <select
                    id="parentId"
                    value={formData.parentId}
                    onChange={(e) => setFormData({ ...formData, parentId: e.target.value })}
                    className="w-full p-2 border rounded"
                    required
                  >
                    <option value="">Select parent email</option>
                    {allEmailAddresses
                      .filter(email => !email.parentId && email.isActive) // Only show active emails without parents
                      .map((email) => (
                        <option key={email.id} value={email.id}>
                          {email.email} - {email.name || "Unnamed"}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="childId">Child Email</Label>
                  <select
                    id="childId"
                    value={formData.childId}
                    onChange={(e) => setFormData({ ...formData, childId: e.target.value })}
                    className="w-full p-2 border rounded"
                    required
                  >
                    <option value="">Select child email</option>
                    {allEmailAddresses
                      .filter(email => !email.parentId && email.isActive) // Only show active emails without parents
                      .map((email) => (
                        <option key={email.id} value={email.id}>
                          {email.email} - {email.name || "Unnamed"}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsAddModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit">Add Relationship</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Email Address Hierarchy</CardTitle>
          <CardDescription>
            Parent-child relationships between email accounts
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Parent Email</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Children</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {emailHierarchy.map((email) => (
                <TableRow key={email.id}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <div>{email.email || "No email"}</div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>{email.name || "Unnamed"}</TableCell>
                  <TableCell>{email.description || "-"}</TableCell>
                  <TableCell>
                    {email.createdAt 
                      ? new Date(email.createdAt).toLocaleDateString() 
                      : "Unknown"}
                  </TableCell>
                  <TableCell>
                    {email.children && email.children.length > 0 ? (
                      <div className="space-y-1">
                        {email.children.map((child) => (
                          <div key={child.id} className="flex items-center justify-between text-sm">
                            <div className="flex items-center gap-1">
                              <GitBranch className="h-3 w-3 text-muted-foreground" />
                              <span>{child.email || "No email"}</span>
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveRelationship(child.id)}
                            >
                              <Unlink className="h-4 w-4 text-red-500" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">No children</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="sm">
                      <Link className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}