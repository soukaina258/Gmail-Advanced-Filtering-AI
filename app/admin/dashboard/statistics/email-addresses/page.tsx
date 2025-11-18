"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useToast } from "@/components/ui/use-toast"
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer
} from "recharts"
import { 
  Mail, 
  Users, 
  TrendingUp, 
  Clock, 
  Filter,
  Download,
  ArrowUpDown
} from "lucide-react"

interface EmailAddressStat {
  emailAddress: {
    id: string
    email: string
    name: string
    description?: string
    isActive: boolean
    createdAt: string
    _count?: {
      emails: number
      agents: number
    }
  }
  statistics: {
    totalHandled: number
    totalReplied: number
    totalCategorized: number
    totalTransferred: number
    averageResponseTime: number
    recordCount: number
  }
  recentActivity: {
    handledLast7Days: number
    repliedLast7Days: number
  }
  agentCount: number
  topAgents: any[]
  emailCount: number
}

interface EmailAddressStatsData {
  emailAddressStats: EmailAddressStat[]
  summary: {
    totalEmailAddresses: number
    totalHandled: number
    totalReplied: number
    totalCategorized: number
    totalTransferred: number
    totalEmails: number
    totalAgents: number
    averageResponseTime: number
  }
  filters: {
    startDate?: string
    endDate?: string
    includeInactive: boolean
  }
}

export default function EmailAddressStatisticsPage() {
  const [data, setData] = useState<EmailAddressStatsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [sortBy, setSortBy] = useState<'handled' | 'replied' | 'responseTime' | 'emails'>('handled')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const { toast } = useToast()

  // Filter state
  const [filters, setFilters] = useState({
    startDate: '',
    endDate: '',
    includeInactive: false
  })

  useEffect(() => {
    fetchStatistics()
  }, [])

  const fetchStatistics = async () => {
    try {
      setLoading(true)
      const params = new URLSearchParams()
      
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== '' && value !== false) {
          params.append(key, value.toString())
        }
      })

      const response = await fetch(`/api/admin/statistics/email-addresses?${params}`)
      if (response.ok) {
        const statisticsData = await response.json()
        setData(statisticsData)
      } else {
        throw new Error('Failed to fetch email address statistics')
      }
    } catch (error) {
      console.error('Error fetching email address statistics:', error)
      toast({
        title: "Error",
        description: "Failed to fetch email address statistics",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleFilterChange = (key: string, value: string | boolean) => {
    setFilters(prev => ({ ...prev, [key]: value }))
  }

  const applyFilters = () => {
    fetchStatistics()
  }

  const clearFilters = () => {
    setFilters({
      startDate: '',
      endDate: '',
      includeInactive: false
    })
  }

  const handleSort = (column: typeof sortBy) => {
    if (sortBy === column) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(column)
      setSortOrder('desc')
    }
  }

  // Sort data
  const sortedData = data?.emailAddressStats?.slice().sort((a, b) => {
    let aValue: number, bValue: number
    
    switch (sortBy) {
      case 'handled':
        aValue = a.statistics.totalHandled
        bValue = b.statistics.totalHandled
        break
      case 'replied':
        aValue = a.statistics.totalReplied
        bValue = b.statistics.totalReplied
        break
      case 'responseTime':
        aValue = a.statistics.averageResponseTime
        bValue = b.statistics.averageResponseTime
        break
      case 'emails':
        aValue = a.emailCount
        bValue = b.emailCount
        break
      default:
        return 0
    }
    
    return sortOrder === 'asc' ? aValue - bValue : bValue - aValue
  }) || []

  // Prepare chart data
  const chartData = sortedData.slice(0, 10).map(stat => ({
    name: stat.emailAddress.name,
    handled: stat.statistics.totalHandled,
    replied: stat.statistics.totalReplied,
    emails: stat.emailCount,
  }))

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-lg">Loading email address statistics...</div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Email Address Statistics</h1>
          <p className="text-muted-foreground">
            Performance metrics for each email address
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm">
            <Download className="mr-2 h-4 w-4" />
            Export
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Filter className="h-5 w-5" />
            Filters
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="space-y-2">
              <Label>Start Date</Label>
              <Input
                type="date"
                value={filters.startDate}
                onChange={(e) => handleFilterChange('startDate', e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>End Date</Label>
              <Input
                type="date"
                value={filters.endDate}
                onChange={(e) => handleFilterChange('endDate', e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>Include Inactive</Label>
              <div className="flex items-center space-x-2">
                <Switch
                  checked={filters.includeInactive}
                  onCheckedChange={(checked) => handleFilterChange('includeInactive', checked)}
                />
                <span className="text-sm">Show inactive email addresses</span>
              </div>
            </div>

            <div className="space-y-2 flex items-end gap-2">
              <Button onClick={applyFilters} className="flex-1">
                Apply
              </Button>
              <Button variant="outline" onClick={clearFilters}>
                Clear
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Email Addresses</CardTitle>
            <Mail className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{data?.summary?.totalEmailAddresses || 0}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Handled</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{data?.summary?.totalHandled || 0}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Agents</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{data?.summary?.totalAgents || 0}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg Response Time</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {data?.summary?.averageResponseTime ? 
                `${Math.round(data.summary.averageResponseTime)}m` : 
                '0m'
              }
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Chart */}
      <Card>
        <CardHeader>
          <CardTitle>Email Address Performance</CardTitle>
          <CardDescription>Top 10 email addresses by activity</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="handled" fill="#8884d8" name="Handled" />
              <Bar dataKey="replied" fill="#82ca9d" name="Replied" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Detailed Table */}
      <Card>
        <CardHeader>
          <CardTitle>Email Address Details</CardTitle>
          <CardDescription>Detailed statistics for each email address</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Email Address</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="cursor-pointer" onClick={() => handleSort('emails')}>
                  <div className="flex items-center gap-1">
                    Total Emails (inbox, handled, en attente client)
                    <ArrowUpDown className="h-4 w-4" />
                  </div>
                </TableHead>
                <TableHead className="cursor-pointer" onClick={() => handleSort('handled')}>
                  <div className="flex items-center gap-1">
                    Handled
                    <ArrowUpDown className="h-4 w-4" />
                  </div>
                </TableHead>
                <TableHead className="cursor-pointer" onClick={() => handleSort('replied')}>
                  <div className="flex items-center gap-1">
                    Replied
                    <ArrowUpDown className="h-4 w-4" />
                  </div>
                </TableHead>
                <TableHead className="cursor-pointer" onClick={() => handleSort('responseTime')}>
                  <div className="flex items-center gap-1">
                    Avg Response
                    <ArrowUpDown className="h-4 w-4" />
                  </div>
                </TableHead>
                <TableHead>Agents</TableHead>
                <TableHead>Recent Activity</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedData.map((stat) => (
                <TableRow key={stat.emailAddress.id}>
                  <TableCell className="font-medium">
                    <div>
                      <div>{stat.emailAddress.name}</div>
                      <div className="text-sm text-muted-foreground">{stat.emailAddress.email}</div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={stat.emailAddress.isActive ? "default" : "secondary"}>
                      {stat.emailAddress.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </TableCell>
                  <TableCell>{stat.emailCount}</TableCell>
                  <TableCell>{stat.statistics.totalHandled}</TableCell>
                  <TableCell>{stat.statistics.totalReplied}</TableCell>
                  <TableCell>
                    {stat.statistics.averageResponseTime ? 
                      `${Math.round(stat.statistics.averageResponseTime)}m` : 
                      'N/A'
                    }
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Users className="h-4 w-4 text-muted-foreground" />
                      {stat.agentCount}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">
                      <div>{stat.recentActivity.handledLast7Days} handled</div>
                      <div className="text-muted-foreground">{stat.recentActivity.repliedLast7Days} replied</div>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {sortedData.length === 0 && (
            <div className="text-center py-8 text-muted-foreground">
              No email address statistics found.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
