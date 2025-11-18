"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
  MessageSquare, 
  Plus, 
  Edit, 
  Trash2, 
  Copy,
  Eye,
  Search,
  Filter,
  Loader2,
  FileText,
  Hash,
  Braces,
  Quote,
  User,
  Building,
  Calendar,
  Clock,
  Mail,
  Phone,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"

interface Template {
  id: string
  title: string
  content: string
  tone: string
  language: string
  category: string
  placeholders: string[]
  isActive: boolean
  priority: number
  createdAt: string
  updatedAt: string
  _count: {
    rules: number
    logs: number
  }
}

const TONE_OPTIONS = [
  { value: "FORMAL", label: "Formal", description: "Professional and structured" },
  { value: "PROFESSIONAL", label: "Professional", description: "Business-appropriate" },
  { value: "CASUAL", label: "Casual", description: "Relaxed and friendly" },
  { value: "FRIENDLY", label: "Friendly", description: "Warm and approachable" },
  { value: "EMPATHETIC", label: "Empathetic", description: "Understanding and supportive" },
  { value: "NEUTRAL", label: "Neutral", description: "Balanced and objective" },
]

const LANGUAGE_OPTIONS = [
  { value: "en", label: "English" },
  { value: "fr", label: "French" },
  { value: "es", label: "Spanish" },
  { value: "de", label: "German" },
  { value: "it", label: "Italian" },
]

const COMMON_PLACEHOLDERS = [
  { value: "{senderName}", label: "Sender Name", icon: User },
  { value: "{senderEmail}", label: "Sender Email", icon: Mail },
  { value: "{companyName}", label: "Company Name", icon: Building },
  { value: "{subject}", label: "Email Subject", icon: FileText },
  { value: "{date}", label: "Current Date", icon: Calendar },
  { value: "{time}", label: "Current Time", icon: Clock },
  { value: "{ticketNumber}", label: "Ticket Number", icon: Hash },
  { value: "{agentName}", label: "Agent Name", icon: User },
  { value: "{phoneNumber}", label: "Phone Number", icon: Phone },
]

// Categories will be fetched from the database

export default function AutoResponseTemplates() {
  const [templates, setTemplates] = useState<Template[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingCategories, setIsLoadingCategories] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedCategory, setSelectedCategory] = useState("")
  const [selectedTone, setSelectedTone] = useState("")
  const [showTemplateDialog, setShowTemplateDialog] = useState(false)
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [showPreview, setShowPreview] = useState(false)
  const [previewContent, setPreviewContent] = useState("")
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [templateToDelete, setTemplateToDelete] = useState<string | null>(null)
  const { toast } = useToast()

  // Form state for template creation/editing
  const [formData, setFormData] = useState({
    title: "",
    content: "",
    tone: "PROFESSIONAL",
    language: "en",
    category: "",
    placeholders: [] as string[],
    isActive: true,
    priority: 0,
  })

  useEffect(() => {
    fetchTemplates()
    fetchCategories()
  }, [])

  const fetchCategories = async () => {
    try {
      setIsLoadingCategories(true)
      const response = await fetch("/api/admin/categories")
      if (response.ok) {
        const data = await response.json()
        // Extract unique category names from all users' categories
        const categoryNames = [...new Set(data.categories.map((cat: any) => cat.name))].sort()
        setCategories(categoryNames)
        console.log("✅ Loaded categories for templates:", categoryNames)
      } else {
        console.error("Failed to fetch categories")
        // Fallback to some default categories
        setCategories(["General", "Support", "Sales", "Billing", "Technical"])
      }
    } catch (error) {
      console.error("Error fetching categories:", error)
      // Fallback to some default categories
      setCategories(["General", "Support", "Sales", "Billing", "Technical"])
    } finally {
      setIsLoadingCategories(false)
    }
  }

  const fetchTemplates = async () => {
    try {
      const response = await fetch("/api/admin/auto-response/templates")
      if (response.ok) {
        const data = await response.json()
        setTemplates(data.templates)
      } else {
        toast({
          title: "Error",
          description: "Failed to fetch templates",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Fetch templates error:", error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleCreateTemplate = () => {
    setEditingTemplate(null)
    setFormData({
      title: "",
      content: "",
      tone: "PROFESSIONAL",
      language: "en",
      category: "",
      placeholders: [],
      isActive: true,
      priority: 0,
    })
    setShowTemplateDialog(true)
  }

  const handleEditTemplate = (template: Template) => {
    setEditingTemplate(template)
    setFormData({
      title: template.title,
      content: template.content,
      tone: template.tone,
      language: template.language,
      category: template.category,
      placeholders: template.placeholders,
      isActive: template.isActive,
      priority: template.priority,
    })
    setShowTemplateDialog(true)
  }

  const handleSubmitTemplate = async () => {
    if (!formData.title || !formData.content) {
      toast({
        title: "Validation Error",
        description: "Title and content are required",
        variant: "destructive",
      })
      return
    }

    setIsSubmitting(true)
    try {
      const url = editingTemplate 
        ? `/api/admin/auto-response/templates/${editingTemplate.id}`
        : "/api/admin/auto-response/templates"
      
      const response = await fetch(url, {
        method: editingTemplate ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      })

      if (response.ok) {
        toast({
          title: "Success",
          description: `Template ${editingTemplate ? 'updated' : 'created'} successfully`,
        })
        setShowTemplateDialog(false)
        fetchTemplates()
      } else {
        const error = await response.json()
        toast({
          title: "Error",
          description: error.error || `Failed to ${editingTemplate ? 'update' : 'create'} template`,
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Submit template error:", error)
      toast({
        title: "Error",
        description: `Failed to ${editingTemplate ? 'update' : 'create'} template`,
        variant: "destructive",
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDeleteTemplate = async (templateId: string) => {
    setTemplateToDelete(templateId)
    setShowDeleteDialog(true)
  }

  const confirmDeleteTemplate = async () => {
    if (!templateToDelete) return

    try {
      const response = await fetch(`/api/admin/auto-response/templates/${templateToDelete}`, {
        method: "DELETE",
      })

      if (response.ok) {
        toast({
          title: "Success",
          description: "Template deleted successfully",
        })
        fetchTemplates()
      } else {
        const error = await response.json()
        toast({
          title: "Error",
          description: error.error || "Failed to delete template",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Delete template error:", error)
      toast({
        title: "Error",
        description: "Failed to delete template",
        variant: "destructive",
      })
    } finally {
      setShowDeleteDialog(false)
      setTemplateToDelete(null)
    }
  }

  const handleCopyTemplate = async (template: Template) => {
    setEditingTemplate(null)
    setFormData({
      title: `${template.title} (Copy)`,
      content: template.content,
      tone: template.tone,
      language: template.language,
      category: template.category,
      placeholders: template.placeholders,
      isActive: true,
      priority: 0,
    })
    setShowTemplateDialog(true)
  }

  const handlePreviewTemplate = (content: string) => {
    // Replace placeholders with sample data for preview
    let preview = content
    const sampleData: Record<string, string> = {
      "{senderName}": "John Doe",
      "{senderEmail}": "john.doe@example.com",
      "{companyName}": "Acme Corp",
      "{subject}": "Support Request",
      "{date}": new Date().toLocaleDateString(),
      "{time}": new Date().toLocaleTimeString(),
      "{ticketNumber}": "TK-12345",
      "{agentName}": "Sarah Wilson",
      "{phoneNumber}": "+1 (555) 123-4567",
    }

    Object.entries(sampleData).forEach(([placeholder, value]) => {
      preview = preview.replace(new RegExp(placeholder, 'g'), value)
    })

    setPreviewContent(preview)
    setShowPreview(true)
  }

  const addPlaceholder = (placeholder: string) => {
    if (!formData.placeholders.includes(placeholder)) {
      setFormData({
        ...formData,
        placeholders: [...formData.placeholders, placeholder],
      })
    }
    // Also add to content at cursor position if possible
    setFormData({
      ...formData,
      content: formData.content + ` ${placeholder}`,
    })
  }

  const removePlaceholder = (placeholder: string) => {
    setFormData({
      ...formData,
      placeholders: formData.placeholders.filter(p => p !== placeholder),
    })
  }

  const filteredTemplates = templates.filter(template => {
    const matchesSearch = template.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         template.content.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesCategory = !selectedCategory || template.category === selectedCategory
    const matchesTone = !selectedTone || template.tone === selectedTone
    
    return matchesSearch && matchesCategory && matchesTone
  })

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin" />
        <span className="ml-2">Loading templates...</span>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Response Templates</h1>
          <p className="text-muted-foreground">
            Create and manage email response templates with placeholders
          </p>
        </div>
        <Button onClick={handleCreateTemplate}>
          <Plus className="mr-2 h-4 w-4" />
          Create Template
        </Button>
      </div>

      {/* Search and Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search templates..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={selectedCategory || "all"} onValueChange={(value) => setSelectedCategory(value === "all" ? "" : value)}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {categories.map(category => (
                  <SelectItem key={category} value={category}>{category}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={selectedTone || "all"} onValueChange={(value) => setSelectedTone(value === "all" ? "" : value)}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Tone" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Tones</SelectItem>
                {TONE_OPTIONS.map(tone => (
                  <SelectItem key={tone.value} value={tone.value}>{tone.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Templates Grid */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {filteredTemplates.map((template) => (
          <Card key={template.id} className="flex flex-col">
            <CardHeader>
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <CardTitle className="text-lg">{template.title}</CardTitle>
                  <CardDescription className="mt-1">
                    {template.category && (
                      <Badge variant="outline" className="mr-2">{template.category}</Badge>
                    )}
                    <Badge 
                      variant="secondary"
                      className={
                        template.tone === 'FORMAL' ? 'bg-blue-100 text-blue-800' :
                        template.tone === 'FRIENDLY' ? 'bg-green-100 text-green-800' :
                        template.tone === 'EMPATHETIC' ? 'bg-purple-100 text-purple-800' :
                        'bg-gray-100 text-gray-800'
                      }
                    >
                      {TONE_OPTIONS.find(t => t.value === template.tone)?.label}
                    </Badge>
                  </CardDescription>
                </div>
                <div className={`h-3 w-3 rounded-full ${template.isActive ? 'bg-green-500' : 'bg-gray-400'}`} />
              </div>
            </CardHeader>
            
            <CardContent className="flex-1">
              <div className="space-y-3">
                <div className="text-sm text-muted-foreground line-clamp-3">
                  {template.content}
                </div>
                
                {template.placeholders.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {template.placeholders.slice(0, 3).map((placeholder) => (
                      <Badge key={placeholder} variant="outline" className="text-xs">
                        {placeholder}
                      </Badge>
                    ))}
                    {template.placeholders.length > 3 && (
                      <Badge variant="outline" className="text-xs">
                        +{template.placeholders.length - 3} more
                      </Badge>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Used in {template._count.rules} rule{template._count.rules !== 1 ? 's' : ''}</span>
                  <span>{template._count.logs} response{template._count.logs !== 1 ? 's' : ''}</span>
                </div>
              </div>
            </CardContent>

            <CardContent className="pt-0">
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handlePreviewTemplate(template.content)}
                >
                  <Eye className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleEditTemplate(template)}
                >
                  <Edit className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleCopyTemplate(template)}
                >
                  <Copy className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDeleteTemplate(template.id)}
                  disabled={template._count.rules > 0}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {filteredTemplates.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center">
            <MessageSquare className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-medium mb-2">No templates found</h3>
            <p className="text-muted-foreground mb-4">
              {searchTerm || selectedCategory || selectedTone 
                ? "Try adjusting your search or filters"
                : "Create your first response template to get started"
              }
            </p>
            <Button onClick={handleCreateTemplate}>
              <Plus className="mr-2 h-4 w-4" />
              Create Template
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Template Creation/Edit Dialog */}
      <Dialog open={showTemplateDialog} onOpenChange={setShowTemplateDialog}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingTemplate ? "Edit Template" : "Create New Template"}
            </DialogTitle>
            <DialogDescription>
              Design email response templates with placeholders and tone customization
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6">
            {/* Basic Information */}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="title">Template Title*</Label>
                <Input
                  id="title"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="Enter template title"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="category">Category</Label>
                <Select
                  value={formData.category}
                  onValueChange={(value) => setFormData({ ...formData, category: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    {isLoadingCategories ? (
                      <SelectItem value="" disabled>
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        Loading categories...
                      </SelectItem>
                    ) : categories.length > 0 ? (
                      categories.map((category) => (
                        <SelectItem key={category} value={category}>
                          {category}
                        </SelectItem>
                      ))
                    ) : (
                      <SelectItem value="" disabled>
                        No categories found
                      </SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="tone">Tone</Label>
                <Select
                  value={formData.tone}
                  onValueChange={(value) => setFormData({ ...formData, tone: value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TONE_OPTIONS.map((tone) => (
                      <SelectItem key={tone.value} value={tone.value}>
                        <div>
                          <div className="font-medium">{tone.label}</div>
                          <div className="text-xs text-muted-foreground">{tone.description}</div>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="language">Language</Label>
                <Select
                  value={formData.language}
                  onValueChange={(value) => setFormData({ ...formData, language: value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LANGUAGE_OPTIONS.map((lang) => (
                      <SelectItem key={lang.value} value={lang.value}>
                        {lang.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="priority">Priority</Label>
                <Input
                  id="priority"
                  type="number"
                  value={formData.priority}
                  onChange={(e) => setFormData({ ...formData, priority: parseInt(e.target.value) || 0 })}
                  placeholder="0"
                />
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <Switch
                id="isActive"
                checked={formData.isActive}
                onCheckedChange={(checked) => setFormData({ ...formData, isActive: checked })}
              />
              <Label htmlFor="isActive">Active</Label>
            </div>

            {/* Content Editor */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Label htmlFor="content">Template Content*</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handlePreviewTemplate(formData.content)}
                  disabled={!formData.content}
                >
                  <Eye className="h-4 w-4 mr-2" />
                  Preview
                </Button>
              </div>
              
              <Textarea
                id="content"
                value={formData.content}
                onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                placeholder="Enter your email template content. Use placeholders like {senderName} for dynamic content."
                rows={8}
                className="font-mono"
              />
            </div>

            {/* Placeholders */}
            <div className="space-y-4">
              <Label>Available Placeholders</Label>
              <div className="grid gap-2 md:grid-cols-3">
                {COMMON_PLACEHOLDERS.map((placeholder) => (
                  <Button
                    key={placeholder.value}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="justify-start"
                    onClick={() => addPlaceholder(placeholder.value)}
                  >
                    <placeholder.icon className="h-4 w-4 mr-2" />
                    {placeholder.label}
                  </Button>
                ))}
              </div>
              
              {formData.placeholders.length > 0 && (
                <div className="space-y-2">
                  <Label>Used Placeholders</Label>
                  <div className="flex flex-wrap gap-2">
                    {formData.placeholders.map((placeholder) => (
                      <Badge
                        key={placeholder}
                        variant="secondary"
                        className="cursor-pointer"
                        onClick={() => removePlaceholder(placeholder)}
                      >
                        {placeholder}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-auto p-0 ml-1"
                          onClick={(e) => {
                            e.stopPropagation()
                            removePlaceholder(placeholder)
                          }}
                        >
                          ×
                        </Button>
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowTemplateDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleSubmitTemplate} disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingTemplate ? "Update Template" : "Create Template"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Preview Dialog */}
      <Dialog open={showPreview} onOpenChange={setShowPreview}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Template Preview</DialogTitle>
            <DialogDescription>
              Preview with sample placeholder data
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="p-4 bg-muted rounded-lg">
              <div className="whitespace-pre-wrap font-mono text-sm">
                {previewContent}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button onClick={() => setShowPreview(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <ConfirmationDialog
        open={showDeleteDialog}
        onOpenChange={setShowDeleteDialog}
        title="Delete Template"
        description="Are you sure you want to delete this template? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        variant="destructive"
        onConfirm={confirmDeleteTemplate}
      />
    </div>
  )
}