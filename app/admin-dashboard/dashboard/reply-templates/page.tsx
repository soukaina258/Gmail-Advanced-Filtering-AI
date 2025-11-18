"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "@/hooks/use-toast"
import { Plus, Edit, Trash2, MoreHorizontal, FileText, Eye, Tag } from "lucide-react"
import { RichTextEditor } from "@/components/ui/rich-text-editor"

interface ReplyTemplate {
  id: string
  title: string
  content: string
  category?: string
  isActive: boolean
  tags: string[]
  createdAt: string
  updatedAt: string
  admin: {
    name: string
  }
}

export default function ReplyTemplatesPage() {
  const [templates, setTemplates] = useState<ReplyTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [selectedTemplate, setSelectedTemplate] = useState<ReplyTemplate | null>(null)
  const [isPreviewDialogOpen, setIsPreviewDialogOpen] = useState(false)
  const [filterCategory, setFilterCategory] = useState<string>("all")
  const [filterActive, setFilterActive] = useState<string>("all")

  // Form state
  const [formData, setFormData] = useState({
    title: "",
    content: "",
    category: "",
    tags: "",
    isActive: true
  })

  // Helper function to strip HTML tags for preview
  const getCleanPreview = (htmlContent: string, maxLength = 60) => {
    const cleanText = htmlContent.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim()
    if (cleanText.length <= maxLength) return cleanText
    return cleanText.substring(0, maxLength) + "..."
  }

  useEffect(() => {
    fetchTemplates()
  }, [])

  const fetchTemplates = async () => {
    try {
      setLoading(true)
      const response = await fetch("/api/admin/reply-templates", {
        credentials: "include",
      })
      if (!response.ok) throw new Error("Failed to fetch templates")
      
      const data = await response.json()
      setTemplates(data.templates)
    } catch (error) {
      console.error("Error fetching templates:", error)
      toast({
        title: "Error",
        description: "Failed to fetch reply templates",
        variant: "destructive"
      })
    } finally {
      setLoading(false)
    }
  }

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault()
    
    try {
      const response = await fetch("/api/admin/reply-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          ...formData,
          tags: formData.tags.split(",").map(tag => tag.trim()).filter(Boolean)
        })
      })

      if (!response.ok) throw new Error("Failed to create template")

      const data = await response.json()
      setTemplates([data.template, ...templates])
      setIsCreateDialogOpen(false)
      resetForm()
      
      toast({
        title: "Success",
        description: "Reply template created successfully"
      })
    } catch (error) {
      console.error("Error creating template:", error)
      toast({
        title: "Error",
        description: "Failed to create reply template",
        variant: "destructive"
      })
    }
  }

  const handleEditTemplate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedTemplate) return

    try {
      const response = await fetch(`/api/admin/reply-templates/${selectedTemplate.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          ...formData,
          tags: formData.tags.split(",").map(tag => tag.trim()).filter(Boolean)
        })
      })

      if (!response.ok) throw new Error("Failed to update template")

      const data = await response.json()
      setTemplates(templates.map(t => t.id === selectedTemplate.id ? data.template : t))
      setIsEditDialogOpen(false)
      setSelectedTemplate(null)
      resetForm()
      
      toast({
        title: "Success",
        description: "Reply template updated successfully"
      })
    } catch (error) {
      console.error("Error updating template:", error)
      toast({
        title: "Error",
        description: "Failed to update reply template",
        variant: "destructive"
      })
    }
  }

  const handleDeleteTemplate = async (templateId: string) => {
    if (!confirm("Are you sure you want to delete this template?")) return

    try {
      const response = await fetch(`/api/admin/reply-templates/${templateId}`, {
        method: "DELETE",
        credentials: "include",
      })

      if (!response.ok) throw new Error("Failed to delete template")

      setTemplates(templates.filter(t => t.id !== templateId))
      
      toast({
        title: "Success",
        description: "Reply template deleted successfully"
      })
    } catch (error) {
      console.error("Error deleting template:", error)
      toast({
        title: "Error",
        description: "Failed to delete reply template",
        variant: "destructive"
      })
    }
  }

  const resetForm = () => {
    setFormData({
      title: "",
      content: "",
      category: "",
      tags: "",
      isActive: true
    })
  }

  const openEditDialog = (template: ReplyTemplate) => {
    setSelectedTemplate(template)
    setFormData({
      title: template.title,
      content: template.content,
      category: template.category || "",
      tags: template.tags.join(", "),
      isActive: template.isActive
    })
    setIsEditDialogOpen(true)
  }

  const openPreviewDialog = (template: ReplyTemplate) => {
    setSelectedTemplate(template)
    setIsPreviewDialogOpen(true)
  }

  // Handlers used from DropdownMenu items to avoid focus conflicts with Dialog
  const blurAndDefer = (fn: () => void) => {
    if (typeof document !== "undefined") {
      const el = document.activeElement as HTMLElement | null
      if (el && typeof el.blur === "function") el.blur()
    }
    // Defer to next frame to allow DropdownMenu to close and remove aria-hidden safely
    requestAnimationFrame(fn)
  }

  const handlePreviewSelect = (template: ReplyTemplate) => {
    blurAndDefer(() => {
      setSelectedTemplate(template)
      setIsPreviewDialogOpen(true)
    })
  }

  const handleEditSelect = (template: ReplyTemplate) => {
    blurAndDefer(() => {
      openEditDialog(template)
    })
  }

  const handleDeleteSelect = (templateId: string) => {
    blurAndDefer(() => {
      handleDeleteTemplate(templateId)
    })
  }

  // Get unique categories for filtering
  const categories = Array.from(new Set(templates.map(t => t.category).filter(Boolean)))

  // Filter templates
  const filteredTemplates = templates.filter(template => {
    if (filterCategory !== "all" && template.category !== filterCategory) return false
    if (filterActive === "active" && !template.isActive) return false
    if (filterActive === "inactive" && template.isActive) return false
    return true
  })

  return (
    <div className="space-y-6">
  <div className="flex items-center justify-between">
    <div>
      <h1 className="text-2xl font-semibold">Reply Templates</h1>
      <p className="text-muted-foreground">
        Manage AI reply templates that provide context for email responses
      </p>
    </div>
    <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="mr-2 h-4 w-4" />
          Add Template
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[600px] max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create Reply Template</DialogTitle>
          <DialogDescription>
            Create a new template that will provide context for AI-generated replies
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleCreateTemplate}>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="title">Title *</Label>
              <Input
                id="title"
                value={formData.title}
                onChange={(e) => setFormData({...formData, title: e.target.value})}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="category">Category</Label>
              <Input
                id="category"
                value={formData.category}
                onChange={(e) => setFormData({...formData, category: e.target.value})}
                placeholder="e.g., Support, Sales, General"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="content">Template Content *</Label>
              <RichTextEditor
                content={formData.content}
                onChange={(content) => setFormData({...formData, content})}
                placeholder="Enter the template content..."
                className="min-h-[200px]"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="tags">Tags (comma-separated)</Label>
              <Input
                id="tags"
                value={formData.tags}
                onChange={(e) => setFormData({...formData, tags: e.target.value})}
                placeholder="urgent, support, billing"
              />
            </div>
            <div className="flex items-center space-x-2">
              <Switch
                id="isActive"
                checked={formData.isActive}
                onCheckedChange={(checked) => setFormData({...formData, isActive: checked})}
              />
              <Label htmlFor="isActive">Active</Label>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsCreateDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Template</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </div>

  {/* Filters */}
  <div className="flex gap-4">
    <Select value={filterCategory} onValueChange={setFilterCategory}>
      <SelectTrigger className="w-[200px]">
        <SelectValue placeholder="Filter by category" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All Categories</SelectItem>
        {categories.map(category => (
          <SelectItem key={category} value={category || ""}>{category}</SelectItem>
        ))}
      </SelectContent>
    </Select>
    <Select value={filterActive} onValueChange={setFilterActive}>
      <SelectTrigger className="w-[150px]">
        <SelectValue placeholder="Filter by status" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All Status</SelectItem>
        <SelectItem value="active">Active</SelectItem>
        <SelectItem value="inactive">Inactive</SelectItem>
      </SelectContent>
    </Select>
  </div>

  {/* Templates Table */}
  <Card>
    <CardHeader>
      <CardTitle className="flex items-center gap-2">
        <FileText className="h-5 w-5" />
        Templates ({filteredTemplates.length})
      </CardTitle>
      <CardDescription>
        Manage reply templates that provide context for AI-generated responses
      </CardDescription>
    </CardHeader>
    <CardContent className="p-0">
      {loading ? (
        <div className="p-8 text-center">Loading templates...</div>
      ) : filteredTemplates.length === 0 ? (
        <div className="p-8 text-center text-muted-foreground">
          No templates found. Create your first template to get started.
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Title</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Tags</TableHead>
              <TableHead>Created By</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredTemplates.map((template) => (
              <TableRow key={template.id}>
                <TableCell className="font-medium">
                  <div>
                    <div className="font-medium">{template.title}</div>
                    <div className="text-sm text-muted-foreground line-clamp-1">
                      {getCleanPreview(template.content)}
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  {template.category ? (
                    <Badge variant="secondary">{template.category}</Badge>
                  ) : (
                    <span className="text-muted-foreground">-</span>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={template.isActive ? "default" : "secondary"}>
                    {template.isActive ? "Active" : "Inactive"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {template.tags.slice(0, 2).map(tag => (
                      <Badge key={tag} variant="outline" className="text-xs">
                        {tag}
                      </Badge>
                    ))}
                    {template.tags.length > 2 && (
                      <Badge variant="outline" className="text-xs">
                        +{template.tags.length - 2}
                      </Badge>
                    )}
                  </div>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {template.admin.name}
                </TableCell>
                <TableCell>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="sm">
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => handlePreviewSelect(template)}>
                        <Eye className="mr-2 h-4 w-4" />
                        Preview
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => handleEditSelect(template)}>
                        <Edit className="mr-2 h-4 w-4" />
                        Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem 
                        onSelect={() => handleDeleteSelect(template.id)}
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
  <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
    <DialogContent className="sm:max-w-[600px] max-h-[80vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Edit Reply Template</DialogTitle>
        <DialogDescription>
          Update the template content and settings
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={handleEditTemplate}>
        <div className="grid gap-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="edit-title">Title *</Label>
            <Input
              id="edit-title"
              value={formData.title}
              onChange={(e) => setFormData({...formData, title: e.target.value})}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-category">Category</Label>
            <Input
              id="edit-category"
              value={formData.category}
              onChange={(e) => setFormData({...formData, category: e.target.value})}
              placeholder="e.g., Support, Sales, General"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-content">Template Content *</Label>
            <RichTextEditor
              content={formData.content}
              onChange={(content) => setFormData({...formData, content})}
              placeholder="Enter the template content..."
              className="min-h-[200px]"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-tags">Tags (comma-separated)</Label>
            <Input
              id="edit-tags"
              value={formData.tags}
              onChange={(e) => setFormData({...formData, tags: e.target.value})}
              placeholder="urgent, support, billing"
            />
          </div>
          <div className="flex items-center space-x-2">
            <Switch
              id="edit-isActive"
              checked={formData.isActive}
              onCheckedChange={(checked) => setFormData({...formData, isActive: checked})}
            />
            <Label htmlFor="edit-isActive">Active</Label>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)}>
            Cancel
          </Button>
          <Button type="submit">Update Template</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>

  {/* Preview Dialog */}
  <Dialog open={isPreviewDialogOpen} onOpenChange={setIsPreviewDialogOpen}>
    <DialogContent className="sm:max-w-[600px]">
      <DialogHeader>
        <DialogTitle>Template Preview</DialogTitle>
        <DialogDescription>
          Preview of the reply template
        </DialogDescription>
      </DialogHeader>
      {selectedTemplate && (
        <div className="space-y-4">
          <div>
            <h3 className="font-semibold">{selectedTemplate.title}</h3>
            {selectedTemplate.category && (
              <Badge variant="secondary" className="mt-1">
                {selectedTemplate.category}
              </Badge>
            )}
          </div>
          <div>
            <Label className="text-sm font-medium">Content:</Label>
            <div className="mt-1 p-3 bg-muted rounded-md">
              <div
                className="whitespace-pre-wrap prose prose-sm max-w-none"
                dangerouslySetInnerHTML={{ __html: selectedTemplate.content }}
              />
            </div>
          </div>
          <div className="flex gap-4 text-sm text-muted-foreground">
            <span>Status: {selectedTemplate.isActive ? "Active" : "Inactive"}</span>
          </div>
          {selectedTemplate.tags.length > 0 && (
            <div>
              <Label className="text-sm font-medium">Tags:</Label>
              <div className="mt-1 flex flex-wrap gap-1">
                {selectedTemplate.tags.map(tag => (
                  <Badge key={tag} variant="outline" className="text-xs">
                    {tag}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={() => setIsPreviewDialogOpen(false)}>
          Close
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</div>
  )
}
