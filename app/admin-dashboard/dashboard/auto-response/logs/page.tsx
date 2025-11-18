"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
  ScrollText, 
  Search, 
  Filter, 
  RefreshCw, 
  Eye, 
  Download,
  Calendar,
  Clock,
  Mail,
  User,
  Bot,
  CheckCircle,
  XCircle,
  AlertCircle,
  Pause,
  Play,
  Ban,
  Loader2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"

interface LogEntry {
  id: string
  emailId: string
  ruleId?: string
  templateId?: string
  status: string
  triggerReason?: string
  aiConfidence?: number
  responseContent?: string
  errorMessage?: string
  processingTime?: number
  createdAt: string
  email: {
    id: string
    subject: string
    sender: string
    date: string
  }
  rule?: {
    id: string
    name: string
    ruleType: string
  }
  template?: {
    id: string
    title: string
    tone: string
  }
}

interface LogsResponse {
  logs: LogEntry[]
  pagination: {
    page: number
    limit: number
    total: number
    pages: number
  }
  stats: Record<string, number>
}

const STATUS_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "TRIGGERED", label: "Triggered" },
  { value: "SENT", label: "Sent" },
  { value: "FAILED", label: "Failed" },
  { value: "SKIPPED", label: "Skipped" },
  { value: "PENDING", label: "Pending" },
  { value: "CANCELLED", label: "Cancelled" },
]

const STATUS_ICONS = {
  TRIGGERED: <Play className="h-4 w-4" />,
  SENT: <CheckCircle className="h-4 w-4" />,
  FAILED: <XCircle className="h-4 w-4" />,
  SKIPPED: <Ban className="h-4 w-4" />,
  PENDING: <Pause className="h-4 w-4" />,
  CANCELLED: <AlertCircle className="h-4 w-4" />,
}

const STATUS_COLORS = {
  TRIGGERED: "bg-blue-100 text-blue-800",
  SENT: "bg-green-100 text-green-800",
  FAILED: "bg-red-100 text-red-800",
  SKIPPED: "bg-gray-100 text-gray-800",
  PENDING: "bg-yellow-100 text-yellow-800",
  CANCELLED: "bg-orange-100 text-orange-800",
}

export default function AutoResponseLogs() {
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [rules, setRules] = useState<any[]>([])
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 50,
    total: 0,
    pages: 0,
  })
  const [stats, setStats] = useState<Record<string, number>>({})
  const [isLoading, setIsLoading] = useState(true)
  const [selectedLog, setSelectedLog] = useState<LogEntry | null>(null)
  const [showLogDialog, setShowLogDialog] = useState(false)
  
  // Filters
  const [filters, setFilters] = useState({
    status: "all",
    ruleId: "all",
    startDate: "",
    endDate: "",
    page: 1,
    limit: 50,
  })

  const { toast } = useToast()

  useEffect(() => {
    fetchLogs()
    fetchRules()
  }, [filters])

  const fetchLogs = async () => {
    try {
      setIsLoading(true)
      const params = new URLSearchParams()
      
      Object.entries(filters).forEach(([key, value]) => {
        // Don't include "all" values in the API request
        if (value && value !== "all") {
          params.append(key, value.toString())
        }
      })

      const response = await fetch(`/api/admin/auto-response/logs?${params}`)
      if (response.ok) {
        const data: LogsResponse = await response.json()
        setLogs(data.logs)
        setPagination(data.pagination)
        setStats(data.stats)
      } else {
        toast({
          title: "Error",
          description: "Failed to fetch logs",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Fetch logs error:", error)
    } finally {
      setIsLoading(false)
    }
  }

  const fetchRules = async () => {
    try {
      const response = await fetch("/api/admin/auto-response/rules")
      if (response.ok) {
        const data = await response.json()
        setRules(data.rules)
      }
    } catch (error) {
      console.error("Fetch rules error:", error)
    }
  }

  const handleFilterChange = (key: string, value: string) => {
    setFilters(prev => ({
      ...prev,
      [key]: value,
      page: 1, // Reset to first page when filtering
    }))
  }

  const handlePageChange = (newPage: number) => {
    setFilters(prev => ({ ...prev, page: newPage }))
  }

  const handleViewLog = (log: LogEntry) => {
    setSelectedLog(log)
    setShowLogDialog(true)
  }

  const handleExportLogs = () => {
    const csvContent = [
      "Date,Status,Email Subject,Sender,Rule,Template,Processing Time,AI Confidence",
      ...logs.map(log => [
        new Date(log.createdAt).toLocaleString(),
        log.status,
        `"${log.email.subject}"`,
        log.email.sender,
        log.rule?.name || "N/A",
        log.template?.title || "N/A",
        log.processingTime || "N/A",
        log.aiConfidence ? `${Math.round(log.aiConfidence * 100)}%` : "N/A"
      ].join(","))
    ].join("\n")

    const blob = new Blob([csvContent], { type: 'text/csv' })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `auto-response-logs-${new Date().toISOString().split('T')[0]}.csv`
    document.body.appendChild(a)
    a.click()
    window.URL.revokeObjectURL(url)
    document.body.removeChild(a)
  }

  const formatProcessingTime = (ms?: number) => {
    if (!ms) return "N/A"
    if (ms < 1000) return `${ms}ms`
    return `${(ms / 1000).toFixed(1)}s`
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  if (isLoading && logs.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
          <p className="mt-2 text-sm text-muted-foreground">Loading activity logs...</p>
          <p className="mt-1 text-xs text-muted-foreground">Please wait while we fetch the latest data</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Activity Logs</h1>
          <p className="text-muted-foreground">
            View and analyze auto-response activity and debugging information
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleExportLogs} disabled={logs.length === 0}>
            <Download className="mr-2 h-4 w-4" />
            Export
          </Button>
          <Button variant="outline" onClick={fetchLogs}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-5">
        {Object.entries(stats).map(([status, count]) => (
          <Card key={status}>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-full ${STATUS_COLORS[status as keyof typeof STATUS_COLORS] || 'bg-gray-100'}`}>
                  {STATUS_ICONS[status as keyof typeof STATUS_ICONS] || <AlertCircle className="h-4 w-4" />}
                </div>
                <div>
                  <div className="text-2xl font-bold">{count}</div>
                  <div className="text-sm text-muted-foreground capitalize">
                    {status.toLowerCase()}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="grid gap-4 md:grid-cols-6">
            <div className="space-y-2">
              <Label>Status</Label>
              <Select
                value={filters.status}
                onValueChange={(value) => handleFilterChange("status", value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Rule</Label>
              <Select
                value={filters.ruleId}
                onValueChange={(value) => handleFilterChange("ruleId", value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="All rules" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All rules</SelectItem>
                  {rules.map((rule) => (
                    <SelectItem key={rule.id} value={rule.id}>
                      {rule.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Start Date</Label>
              <Input
                type="date"
                value={filters.startDate}
                onChange={(e) => handleFilterChange("startDate", e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>End Date</Label>
              <Input
                type="date"
                value={filters.endDate}
                onChange={(e) => handleFilterChange("endDate", e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>Per Page</Label>
              <Select
                value={filters.limit.toString()}
                onValueChange={(value) => handleFilterChange("limit", value)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="25">25</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="100">100</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="invisible">Actions</Label>
              <Button
                variant="outline"
                onClick={() => setFilters({
                  status: "all",
                  ruleId: "all",
                  startDate: "",
                  endDate: "",
                  page: 1,
                  limit: 50,
                })}
                className="w-full"
              >
                Clear Filters
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Logs Table */}
      <Card>
        <CardHeader>
          <CardTitle>Activity Log</CardTitle>
          <CardDescription>
            Showing {logs.length} of {pagination.total} entries
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Rule</TableHead>
                <TableHead>Template</TableHead>
                <TableHead>Processing</TableHead>
                <TableHead>Confidence</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8">
                    <div className="flex flex-col items-center justify-center">
                      <Loader2 className="h-6 w-6 animate-spin text-primary" />
                      <p className="mt-2 text-sm text-muted-foreground">Refreshing logs...</p>
                      <p className="text-xs text-muted-foreground">Updating activity data</p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : logs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8">
                    <ScrollText className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                    <h3 className="text-lg font-medium mb-2">No logs found</h3>
                    <p className="text-muted-foreground">
                      Try adjusting your filters or check back later
                    </p>
                  </TableCell>
                </TableRow>
              ) : (
                logs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell>
                      <div className="text-sm">
                        {formatDate(log.createdAt)}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge 
                        variant="secondary"
                        className={STATUS_COLORS[log.status as keyof typeof STATUS_COLORS] || 'bg-gray-100 text-gray-800'}
                      >
                        <div className="flex items-center gap-1">
                          {STATUS_ICONS[log.status as keyof typeof STATUS_ICONS]}
                          {log.status}
                        </div>
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="max-w-[200px]">
                        <div className="font-medium text-sm truncate">
                          {log.email.subject}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">
                          {log.email.sender}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {log.rule ? (
                        <div className="text-sm">
                          <div className="font-medium">{log.rule.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {log.rule.ruleType}
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted-foreground text-sm">No rule</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {log.template ? (
                        <div className="text-sm">
                          <div className="font-medium">{log.template.title}</div>
                          <div className="text-xs text-muted-foreground">
                            {log.template.tone}
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted-foreground text-sm">No template</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">
                        {formatProcessingTime(log.processingTime)}
                      </div>
                    </TableCell>
                    <TableCell>
                      {log.aiConfidence ? (
                        <Badge variant="outline">
                          {Math.round(log.aiConfidence * 100)}%
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground text-sm">N/A</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleViewLog(log)}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          {/* Pagination */}
          {pagination.pages > 1 && (
            <div className="flex items-center justify-between mt-6">
              <div className="text-sm text-muted-foreground">
                Page {pagination.page} of {pagination.pages} ({pagination.total} total entries)
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(pagination.page - 1)}
                  disabled={pagination.page <= 1}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(pagination.page + 1)}
                  disabled={pagination.page >= pagination.pages}
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Log Detail Dialog */}
      <Dialog open={showLogDialog} onOpenChange={setShowLogDialog}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Log Entry Details</DialogTitle>
            <DialogDescription>
              Detailed information about this auto-response activity
            </DialogDescription>
          </DialogHeader>

          {selectedLog && (
            <div className="space-y-6">
              {/* Basic Info */}
              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Email Information</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <div>
                      <Label className="text-xs text-muted-foreground">Subject</Label>
                      <div className="text-sm font-medium">{selectedLog.email.subject}</div>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Sender</Label>
                      <div className="text-sm">{selectedLog.email.sender}</div>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Date</Label>
                      <div className="text-sm">{formatDate(selectedLog.email.date)}</div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Processing Information</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <div>
                      <Label className="text-xs text-muted-foreground">Status</Label>
                      <div>
                        <Badge 
                          variant="secondary"
                          className={STATUS_COLORS[selectedLog.status as keyof typeof STATUS_COLORS] || 'bg-gray-100 text-gray-800'}
                        >
                          <div className="flex items-center gap-1">
                            {STATUS_ICONS[selectedLog.status as keyof typeof STATUS_ICONS]}
                            {selectedLog.status}
                          </div>
                        </Badge>
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Processing Time</Label>
                      <div className="text-sm">{formatProcessingTime(selectedLog.processingTime)}</div>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">AI Confidence</Label>
                      <div className="text-sm">
                        {selectedLog.aiConfidence ? 
                          `${Math.round(selectedLog.aiConfidence * 100)}%` : 
                          "N/A"
                        }
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Rule and Template Info */}
              {(selectedLog.rule || selectedLog.template) && (
                <div className="grid gap-4 md:grid-cols-2">
                  {selectedLog.rule && (
                    <Card>
                      <CardHeader className="pb-3">
                        <CardTitle className="text-base">Matched Rule</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2">
                        <div>
                          <Label className="text-xs text-muted-foreground">Name</Label>
                          <div className="text-sm font-medium">{selectedLog.rule.name}</div>
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground">Type</Label>
                          <div className="text-sm">{selectedLog.rule.ruleType}</div>
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {selectedLog.template && (
                    <Card>
                      <CardHeader className="pb-3">
                        <CardTitle className="text-base">Used Template</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2">
                        <div>
                          <Label className="text-xs text-muted-foreground">Title</Label>
                          <div className="text-sm font-medium">{selectedLog.template.title}</div>
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground">Tone</Label>
                          <div className="text-sm">{selectedLog.template.tone}</div>
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </div>
              )}

              {/* Response Content */}
              {selectedLog.responseContent && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Generated Response</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="bg-muted p-4 rounded-lg">
                      <div className="text-sm whitespace-pre-wrap">
                        {selectedLog.responseContent}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Error Message */}
              {selectedLog.errorMessage && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base text-red-600">Error Details</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="bg-red-50 border border-red-200 p-4 rounded-lg">
                      <div className="text-sm text-red-800">
                        {selectedLog.errorMessage}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Trigger Reason */}
              {selectedLog.triggerReason && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Trigger Reason</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-sm">
                      {selectedLog.triggerReason}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}