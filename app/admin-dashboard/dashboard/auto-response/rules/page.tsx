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
  Filter, 
  Plus, 
  Edit, 
  Trash2, 
  Settings, 
  ArrowUp,
  ArrowDown,
  Play,
  Pause,
  AlertCircle,
  CheckCircle,
  Loader2,
  Search,
  X,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"

interface Rule {
  id: string
  name: string
  description: string
  ruleType: string
  isActive: boolean
  priority: number
  conditions: Array<{
    id: string
    fieldType: string
    operator: string
    value: string
    isNegated: boolean
  }>
  template?: {
    id: string
    title: string
    tone: string
  }
  _count: {
    logs: number
  }
}

const RULE_TYPES = [
  { value: "KEYWORD_BASED", label: "Keyword Based" },
  { value: "SUBJECT_FILTER", label: "Subject Filter" },
  { value: "SENDER_FILTER", label: "Sender Filter" },
  { value: "TIME_BASED", label: "Time Based" },
  { value: "PRIORITY_BASED", label: "Priority Based" },
  { value: "CUSTOM", label: "Custom" },
]

const FIELD_TYPES = [
  { value: "SUBJECT", label: "Subject" },
  { value: "BODY", label: "Email Body" },
  { value: "SENDER", label: "Sender" },
  { value: "SENDER_DOMAIN", label: "Sender Domain" },
  { value: "TIME_OF_DAY", label: "Time of Day" },
  { value: "DAY_OF_WEEK", label: "Day of Week" },
  { value: "CATEGORY", label: "Category" },
  { value: "PRIORITY", label: "Priority" },
]

const OPERATORS = [
  { value: "CONTAINS", label: "Contains" },
  { value: "NOT_CONTAINS", label: "Does Not Contain" },
  { value: "EQUALS", label: "Equals" },
  { value: "NOT_EQUALS", label: "Does Not Equal" },
  { value: "STARTS_WITH", label: "Starts With" },
  { value: "ENDS_WITH", label: "Ends With" },
  { value: "REGEX_MATCH", label: "Regex Match" },
]

export default function AutoResponseRules() {
  const [rules, setRules] = useState<Rule[]>([])
  const [templates, setTemplates] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [showRuleDialog, setShowRuleDialog] = useState(false)
  const [editingRule, setEditingRule] = useState<Rule | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [ruleToDelete, setRuleToDelete] = useState<string | null>(null)
  const { toast } = useToast()

  // Form state for rule creation/editing
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    ruleType: "",
    isActive: true,
    priority: 0,
    templateId: "none",
    conditions: [{ fieldType: "", operator: "", value: "", isNegated: false }],
  })

  useEffect(() => {
    fetchRules()
    fetchTemplates()
  }, [])

  const fetchRules = async () => {
    try {
      const response = await fetch("/api/admin/auto-response/rules")
      if (response.ok) {
        const data = await response.json()
        setRules(data.rules)
      } else {
        toast({
          title: "Error",
          description: "Failed to fetch rules",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Fetch rules error:", error)
    } finally {
      setIsLoading(false)
    }
  }

  const fetchTemplates = async () => {
    try {
      const response = await fetch("/api/admin/auto-response/templates")
      if (response.ok) {
        const data = await response.json()
        setTemplates(data.templates)
      }
    } catch (error) {
      console.error("Fetch templates error:", error)
    }
  }

  const handleCreateRule = () => {
    setEditingRule(null)
    setFormData({
      name: "",
      description: "",
      ruleType: "",
      isActive: true,
      priority: 0,
      templateId: "none",
      conditions: [{ fieldType: "", operator: "", value: "", isNegated: false }],
    })
    setShowRuleDialog(true)
  }

  const handleEditRule = (rule: Rule) => {
    setEditingRule(rule)
    setFormData({
      name: rule.name,
      description: rule.description,
      ruleType: rule.ruleType,
      isActive: rule.isActive,
      priority: rule.priority,
      templateId: rule.template?.id || "none",
      conditions: rule.conditions.length > 0 ? rule.conditions : [{ fieldType: "", operator: "", value: "", isNegated: false }],
    })
    setShowRuleDialog(true)
  }

  const handleSubmitRule = async () => {
    if (!formData.name || !formData.ruleType) {
      toast({
        title: "Validation Error",
        description: "Name and rule type are required",
        variant: "destructive",
      })
      return
    }

    setIsSubmitting(true)
    try {
      const url = editingRule 
        ? `/api/admin/auto-response/rules/${editingRule.id}`
        : "/api/admin/auto-response/rules"
      
      // Convert templateId "none" to null for API
      const submitData = {
        ...formData,
        templateId: formData.templateId === "none" ? null : formData.templateId,
      }
      
      const response = await fetch(url, {
        method: editingRule ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(submitData),
      })

      if (response.ok) {
        toast({
          title: "Success",
          description: `Rule ${editingRule ? 'updated' : 'created'} successfully`,
        })
        setShowRuleDialog(false)
        fetchRules()
      } else {
        const error = await response.json()
        toast({
          title: "Error",
          description: error.error || `Failed to ${editingRule ? 'update' : 'create'} rule`,
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Submit rule error:", error)
      toast({
        title: "Error",
        description: `Failed to ${editingRule ? 'update' : 'create'} rule`,
        variant: "destructive",
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDeleteRule = async (ruleId: string) => {
    setRuleToDelete(ruleId)
    setShowDeleteDialog(true)
  }

  const confirmDeleteRule = async () => {
    if (!ruleToDelete) return

    try {
      const response = await fetch(`/api/admin/auto-response/rules/${ruleToDelete}`, {
        method: "DELETE",
      })

      if (response.ok) {
        toast({
          title: "Success",
          description: "Rule deleted successfully",
        })
        fetchRules()
      } else {
        const error = await response.json()
        toast({
          title: "Error",
          description: error.error || "Failed to delete rule",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Delete rule error:", error)
      toast({
        title: "Error",
        description: "Failed to delete rule",
        variant: "destructive",
      })
    } finally {
      setShowDeleteDialog(false)
      setRuleToDelete(null)
    }
  }

  const toggleRuleStatus = async (rule: Rule) => {
    try {
      const response = await fetch(`/api/admin/auto-response/rules/${rule.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          ...rule, 
          isActive: !rule.isActive,
          conditions: rule.conditions,
        }),
      })

      if (response.ok) {
        toast({
          title: "Success",
          description: `Rule ${!rule.isActive ? 'enabled' : 'disabled'}`,
        })
        fetchRules()
      }
    } catch (error) {
      console.error("Toggle rule status error:", error)
    }
  }

  const addCondition = () => {
    setFormData({
      ...formData,
      conditions: [...formData.conditions, { fieldType: "", operator: "", value: "", isNegated: false }],
    })
  }

  const removeCondition = (index: number) => {
    setFormData({
      ...formData,
      conditions: formData.conditions.filter((_, i) => i !== index),
    })
  }

  const updateCondition = (index: number, field: string, value: any) => {
    const updatedConditions = [...formData.conditions]
    updatedConditions[index] = { ...updatedConditions[index], [field]: value }
    setFormData({ ...formData, conditions: updatedConditions })
  }

  const filteredRules = rules.filter(rule =>
    rule.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    rule.description.toLowerCase().includes(searchTerm.toLowerCase())
  )

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
          <p className="mt-2 text-sm text-muted-foreground">Loading rules...</p>
          <p className="mt-1 text-xs text-muted-foreground">Please wait while we fetch your rules</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Rules & Filters</h1>
          <p className="text-muted-foreground">
            Create and manage automatic email response rules
          </p>
        </div>
        <Button onClick={handleCreateRule}>
          <Plus className="mr-2 h-4 w-4" />
          Create Rule
        </Button>
      </div>

      {/* Search and Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search rules..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <Button variant="outline">
              <Filter className="mr-2 h-4 w-4" />
              Filter
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Rules Table */}
      <Card>
        <CardHeader>
          <CardTitle>Auto Response Rules</CardTitle>
          <CardDescription>
            {filteredRules.length} rule{filteredRules.length !== 1 ? 's' : ''} configured
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Conditions</TableHead>
                <TableHead>Template</TableHead>
                <TableHead>Usage</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRules.map((rule) => (
                <TableRow key={rule.id}>
                  <TableCell>
                    <div>
                      <div className="font-medium">{rule.name}</div>
                      {rule.description && (
                        <div className="text-sm text-muted-foreground">{rule.description}</div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {RULE_TYPES.find(t => t.value === rule.ruleType)?.label || rule.ruleType}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{rule.priority}</Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      {rule.isActive ? (
                        <CheckCircle className="h-4 w-4 text-green-500" />
                      ) : (
                        <AlertCircle className="h-4 w-4 text-gray-400" />
                      )}
                      <span className="text-sm">
                        {rule.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">
                      {rule.conditions.length} condition{rule.conditions.length !== 1 ? 's' : ''}
                    </div>
                  </TableCell>
                  <TableCell>
                    {rule.template ? (
                      <div className="text-sm">
                        <div className="font-medium">{rule.template.title}</div>
                        <div className="text-muted-foreground">{rule.template.tone}</div>
                      </div>
                    ) : (
                      <span className="text-muted-foreground text-sm">No template</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">
                      {rule._count.logs} response{rule._count.logs !== 1 ? 's' : ''}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center gap-2 justify-end">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleRuleStatus(rule)}
                      >
                        {rule.isActive ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleEditRule(rule)}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteRule(rule.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Rule Creation/Edit Dialog */}
      <Dialog open={showRuleDialog} onOpenChange={setShowRuleDialog}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingRule ? "Edit Rule" : "Create New Rule"}
            </DialogTitle>
            <DialogDescription>
              Configure automatic email response rules with conditions and a response template
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6">
            {/* Basic Information */}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">Rule Name*</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Enter rule name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ruleType">Rule Type*</Label>
                <Select
                  value={formData.ruleType || undefined}
                  onValueChange={(value) => setFormData({ ...formData, ruleType: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select rule type" />
                  </SelectTrigger>
                  <SelectContent>
                    {RULE_TYPES.map((type) => (
                      <SelectItem key={type.value} value={type.value}>
                        {type.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Enter rule description"
                rows={2}
              />
            </div>

            <div className="grid gap-4 md:grid-cols-3">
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
              <div className="space-y-2">
                <Label htmlFor="template">Response Template*</Label>
                <Select
                  value={formData.templateId}
                  onValueChange={(value) => setFormData({ ...formData, templateId: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select template" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No template</SelectItem>
                    {templates.map((template) => (
                      <SelectItem key={template.id} value={template.id}>
                        {template.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center space-x-2 pt-6">
                <Switch
                  id="isActive"
                  checked={formData.isActive}
                  onCheckedChange={(checked) => setFormData({ ...formData, isActive: checked })}
                />
                <Label htmlFor="isActive">Active</Label>
              </div>
            </div>

            {/* Conditions */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-medium">Conditions</h3>
                <Button type="button" variant="outline" size="sm" onClick={addCondition}>
                  <Plus className="h-4 w-4 mr-2" />
                  Add Condition
                </Button>
              </div>
              
              {formData.conditions.map((condition, index) => (
                <Card key={index}>
                  <CardContent className="pt-4">
                    <div className="grid gap-4 md:grid-cols-4">
                      <Select
                        value={condition.fieldType || undefined}
                        onValueChange={(value) => updateCondition(index, "fieldType", value)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Field" />
                        </SelectTrigger>
                        <SelectContent>
                          {FIELD_TYPES.map((field) => (
                            <SelectItem key={field.value} value={field.value}>
                              {field.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <Select
                        value={condition.operator || undefined}
                        onValueChange={(value) => updateCondition(index, "operator", value)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Operator" />
                        </SelectTrigger>
                        <SelectContent>
                          {OPERATORS.map((op) => (
                            <SelectItem key={op.value} value={op.value}>
                              {op.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <Input
                        value={condition.value}
                        onChange={(e) => updateCondition(index, "value", e.target.value)}
                        placeholder="Value"
                      />

                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <Switch
                            checked={condition.isNegated}
                            onCheckedChange={(checked) => updateCondition(index, "isNegated", checked)}
                          />
                          <Label className="text-sm">NOT</Label>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => removeCondition(index)}
                          disabled={formData.conditions.length === 1}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowRuleDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleSubmitRule} disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingRule ? "Update Rule" : "Create Rule"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <ConfirmationDialog
        open={showDeleteDialog}
        onOpenChange={setShowDeleteDialog}
        title="Delete Rule"
        description="Are you sure you want to delete this rule? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        variant="destructive"
        onConfirm={confirmDeleteRule}
      />
    </div>
  )
}