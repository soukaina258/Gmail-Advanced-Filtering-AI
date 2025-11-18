"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Edit, Trash2, Tag, Save, X, Search } from "lucide-react"
import {
  type EmailTemplate,
  getUserTemplates,
  saveTemplate,
  updateTemplate,
  deleteTemplate,
} from "@/lib/template-manager"
import { useToast } from "@/components/ui/use-toast"
import { useAgentPermissions } from "@/hooks/use-agent-permissions"
import { RichTextEditor } from "@/components/ui/rich-text-editor"

interface AdminReplyTemplate {
  id: string
  title: string
  content: string
  category?: string
  contextGuidelines?: string
  priority: number
  tags: string[]
  createdAt: string
  updatedAt: string
  admin: {
    name: string
  }
}

interface TemplateManagementProps {
  userEmail: string
  onTemplateSelect?: (template: EmailTemplate) => void
}

export default function TemplateManagement({ userEmail, onTemplateSelect }: TemplateManagementProps) {
  const [templates, setTemplates] = useState<EmailTemplate[]>([])
  const [activeTab, setActiveTab] = useState<"browse" | "create" | "edit">("browse")
  const [editingTemplate, setEditingTemplate] = useState<EmailTemplate | null>(null)
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const [tagInput, setTagInput] = useState("")
  const [tags, setTags] = useState<string[]>([])
  const [searchQuery, setSearchQuery] = useState("")
  const [loading, setLoading] = useState(false)
  const { toast } = useToast()
  const agentPermissions = useAgentPermissions()

  // Load templates on mount
  useEffect(() => {
    if (userEmail) {
      const loadedTemplates = getUserTemplates(userEmail)
      setTemplates(loadedTemplates)
    }
  }, [userEmail])

  // Removed admin templates fetching; admin templates are backend-only and should not be shown in agent UI

  // Reset form when switching to create tab
  useEffect(() => {
    if (activeTab === "create") {
      setTitle("")
      setBody("")
      setTags([])
      setTagInput("")
    }
  }, [activeTab])

  // Set form values when editing
  useEffect(() => {
    if (editingTemplate) {
      setTitle(editingTemplate.title)
      setBody(editingTemplate.body)
      setTags(editingTemplate.tags)
      setTagInput("")
      setActiveTab("edit")
    }
  }, [editingTemplate])

  const handleAddTag = () => {
    if (tagInput.trim() && !tags.includes(tagInput.trim())) {
      setTags([...tags, tagInput.trim()])
      setTagInput("")
    }
  }

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter((tag) => tag !== tagToRemove))
  }

  const handleCreateTemplate = async () => {
    // Check permissions first
    if (!agentPermissions.canCreateTemplates) {
      toast({
        title: "Permission Denied",
        description: "You don't have permission to create templates",
        variant: "destructive",
      })
      return
    }

    if (!title.trim() || !body.trim()) {
      toast({
        title: "Error",
        description: "Title and body are required",
        variant: "destructive",
      })
      return
    }

    try {
      // Check server-side permission
      const permissionResponse = await fetch('/api/templates', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ title, body, tags })
      })

      if (!permissionResponse.ok) {
        const errorData = await permissionResponse.json()
        toast({
          title: "Permission Denied",
          description: errorData.error || "You don't have permission to create templates",
          variant: "destructive",
        })
        return
      }

      // If permission check passes, create the template locally
      const newTemplate = saveTemplate(userEmail, {
        title,
        body,
        tags,
      })

      setTemplates([...templates, newTemplate])
      setActiveTab("browse")

      toast({
        title: "Success",
        description: "Template created successfully",
      })
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to create template",
        variant: "destructive",
      })
    }
  }

  const handleUpdateTemplate = () => {
    if (!editingTemplate || !title.trim() || !body.trim()) {
      toast({
        title: "Error",
        description: "Title and body are required",
        variant: "destructive",
      })
      return
    }

    try {
      const updated = updateTemplate(userEmail, {
        ...editingTemplate,
        title,
        body,
        tags,
      })

      setTemplates(templates.map((t) => (t.id === updated.id ? updated : t)))
      setEditingTemplate(null)
      setActiveTab("browse")

      toast({
        title: "Success",
        description: "Template updated successfully",
      })
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update template",
        variant: "destructive",
      })
    }
  }

  const handleDeleteTemplate = (templateId: string) => {
    // Check permissions before allowing deletion
    if (!agentPermissions.canCreateTemplates) {
      toast({
        title: "Permission refusée",
        description: "Vous n'avez pas l'autorisation de supprimer des templates. Contactez votre administrateur.",
        variant: "destructive",
      })
      return
    }

    try {
      deleteTemplate(userEmail, templateId)
      setTemplates(templates.filter((t) => t.id !== templateId))

      toast({
        title: "Success",
        description: "Template deleted successfully",
      })
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete template",
        variant: "destructive",
      })
    }
  }

  const filteredTemplates = searchQuery
    ? templates.filter(
        (t) =>
          t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          t.body.toLowerCase().includes(searchQuery.toLowerCase()) ||
          t.tags.some((tag) => tag.toLowerCase().includes(searchQuery.toLowerCase())),
      )
    : templates

  return (
    <div className="space-y-4">
      <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as any)}>
        <TabsList className="w-full bg-muted">
          <TabsTrigger
            value="browse"
            className="flex-1 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
          >
            My Templates
          </TabsTrigger>
          {agentPermissions.canCreateTemplates && (
            <TabsTrigger
              value="create"
              className="flex-1 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              Create Template
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="browse" className="mt-4">
          <div className="mb-4 relative">
            <Search className="absolute left-2 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search templates..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 bg-background border-border text-foreground"
            />
          </div>

          {filteredTemplates.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              {searchQuery ? "No templates match your search" : "No templates yet. Create your first template!"}
            </div>
          ) : (
            <ScrollArea className="h-[400px] pr-4">
              <div className="space-y-3">
                {filteredTemplates.map((template) => (
                  <Card key={template.id} className="bg-card border-border text-foreground">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-lg flex justify-between items-center">
                        <span>{template.title}</span>
                        <div className="flex gap-2">
                          {agentPermissions.canCreateTemplates && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setEditingTemplate(template)}
                              className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-accent"
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                          )}
                          {agentPermissions.canCreateTemplates && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleDeleteTemplate(template.id)}
                              className="h-8 w-8 text-muted-foreground hover:text-red-500 hover:bg-accent"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </CardTitle>
                      {template.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {template.tags.map((tag) => (
                            <Badge key={tag} variant="outline" className="bg-muted text-muted-foreground border-border">
                              {tag}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </CardHeader>
                    <CardContent className="pb-2">
                      <div
                        className="text-sm text-muted-foreground line-clamp-3"
                        dangerouslySetInnerHTML={{ __html: template.body }}
                      />
                    </CardContent>
                    <CardFooter>
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full border-border text-foreground hover:bg-accent"
                        onClick={() => onTemplateSelect && onTemplateSelect(template)}
                      >
                        Use Template
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            </ScrollArea>
          )}
        </TabsContent>

        {agentPermissions.canCreateTemplates && (
          <TabsContent value="create" className="mt-4">
            <Card className="bg-card border-border text-foreground">
              <CardHeader>
                <CardTitle>Create New Template</CardTitle>
                <CardDescription className="text-muted-foreground">
                  Create a reusable email template for quick responses
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <label htmlFor="title" className="text-sm font-medium text-foreground">
                    Template Title
                  </label>
                  <Input
                    id="title"
                    placeholder="E.g., Follow-up Response"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="bg-background border-border text-foreground"
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="body" className="text-sm font-medium text-foreground">
                    Template Content
                  </label>
                  <RichTextEditor
                    content={body}
                    onChange={setBody}
                    placeholder="Write your template content here..."
                    className="min-h-[200px]"
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="tags" className="text-sm font-medium text-foreground">
                    Tags (optional)
                  </label>
                  <div className="flex gap-2">
                    <Input
                      id="tags"
                      placeholder="Add a tag (e.g., follow-up, pricing)"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault()
                          handleAddTag()
                        }
                      }}
                      className="bg-background border-border text-foreground"
                    />
                    <Button
                      type="button"
                      onClick={handleAddTag}
                      variant="outline"
                      className="border-border text-foreground hover:bg-accent"
                    >
                      <Tag className="h-4 w-4 mr-2" />
                      Add
                    </Button>
                  </div>

                  {tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {tags.map((tag) => (
                        <Badge
                          key={tag}
                          variant="outline"
                          className="bg-muted text-muted-foreground border-border flex items-center gap-1"
                        >
                          {tag}
                          <button onClick={() => handleRemoveTag(tag)} className="ml-1 hover:text-red-500">
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
              <CardFooter className="flex justify-between">
                <Button
                  variant="outline"
                  onClick={() => setActiveTab("browse")}
                  className="border-border text-foreground hover:bg-accent"
                >
                  Cancel
                </Button>
                <Button onClick={handleCreateTemplate} className="bg-primary hover:bg-primary/90 text-primary-foreground">
                  <Save className="h-4 w-4 mr-2" />
                  Save Template
                </Button>
              </CardFooter>
            </Card>
          </TabsContent>
        )}

        <TabsContent value="edit" className="mt-4">
          {editingTemplate && (
            <Card className="bg-card border-border text-foreground">
              <CardHeader>
                <CardTitle>Edit Template</CardTitle>
                <CardDescription className="text-muted-foreground">Update your email template</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <label htmlFor="edit-title" className="text-sm font-medium text-foreground">
                    Template Title
                  </label>
                  <Input
                    id="edit-title"
                    placeholder="E.g., Follow-up Response"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="bg-background border-border text-foreground"
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="edit-body" className="text-sm font-medium text-foreground">
                    Template Content
                  </label>
                  <RichTextEditor
                    content={body}
                    onChange={setBody}
                    placeholder="Write your template content here..."
                    className="min-h-[200px]"
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="edit-tags" className="text-sm font-medium text-foreground">
                    Tags (optional)
                  </label>
                  <div className="flex gap-2">
                    <Input
                      id="edit-tags"
                      placeholder="Add a tag (e.g., follow-up, pricing)"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault()
                          handleAddTag()
                        }
                      }}
                      className="bg-background border-border text-foreground"
                    />
                    <Button
                      type="button"
                      onClick={handleAddTag}
                      variant="outline"
                      className="border-border text-foreground hover:bg-accent"
                    >
                      <Tag className="h-4 w-4 mr-2" />
                      Add
                    </Button>
                  </div>

                  {tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {tags.map((tag) => (
                        <Badge
                          key={tag}
                          variant="outline"
                          className="bg-muted text-muted-foreground border-border flex items-center gap-1"
                        >
                          {tag}
                          <button onClick={() => handleRemoveTag(tag)} className="ml-1 hover:text-red-500">
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
              <CardFooter className="flex justify-between">
                <Button
                  variant="outline"
                  onClick={() => {
                    setEditingTemplate(null)
                    setActiveTab("browse")
                  }}
                  className="border-border text-foreground hover:bg-accent"
                >
                  Cancel
                </Button>
                <Button onClick={handleUpdateTemplate} className="bg-primary hover:bg-primary/90 text-primary-foreground">
                  <Save className="h-4 w-4 mr-2" />
                  Update Template
                </Button>
              </CardFooter>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
