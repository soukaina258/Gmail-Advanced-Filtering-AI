"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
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
import { useToast } from "@/components/ui/use-toast"
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell
} from "recharts"
import { 
  TrendingUp, 
  Users, 
  Mail, 
  Clock, 
  Filter,
  Download,
  Calendar
} from "lucide-react"

interface StatisticsSummary {
  _sum: {
    emailsHandled: number
    emailsReplied: number
    emailsCategorized: number
    emailsTransferred: number
  }
  _avg: {
    averageResponseTime: number
  }
  _count: {
    _all: number
  }
}

interface TopAgent {
  agentId: string
  _sum: {
    emailsHandled: number
    emailsReplied: number
  }
  _avg: {
    averageResponseTime: number
  }
  agent: {
    id: string
    username: string
    name: string
    isActive: boolean
  }
}

interface StatisticsData {
  statistics: any[]
  summary: StatisticsSummary
  topAgents: TopAgent[]
  filters: {
    agentId?: string
    emailAddressId?: string
    startDate?: string
    endDate?: string
    groupBy: string
  }
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8']

export default function StatisticsPage() {
  const [data, setData] = useState<StatisticsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [agents, setAgents] = useState<any[]>([])
  const [teams, setTeams] = useState<any[]>([])
  const [emailAddresses, setEmailAddresses] = useState<any[]>([])
  const { toast } = useToast()

  // Filter state
  const [filters, setFilters] = useState({
    agentId: '',
    teamId: '',
    emailAddressId: '',
    startDate: '',
    endDate: '',
    groupBy: 'team'
  })

  useEffect(() => {
    fetchAgents()
    fetchTeams()
    fetchEmailAddresses()
    fetchStatistics()
  }, [])

  const fetchAgents = async () => {
    try {
      const response = await fetch('/api/admin/agents')
      if (response.ok) {
        const data = await response.json()
        setAgents(data.agents)
      }
    } catch (error) {
      console.error('Error fetching agents:', error)
    }
  }

  const fetchTeams = async () => {
    try {
      const response = await fetch('/api/admin/teams')
      if (response.ok) {
        const data = await response.json()
        setTeams(data.teams)
      }
    } catch (error) {
      console.error('Error fetching teams:', error)
    }
  }

  const fetchEmailAddresses = async () => {
    try {
      const response = await fetch('/api/admin/email-addresses')
      if (response.ok) {
        const data = await response.json()
        setEmailAddresses(data.emailAddresses)
      }
    } catch (error) {
      console.error('Error fetching email addresses:', error)
    }
  }

  const fetchStatistics = async () => {
    try {
      setLoading(true)
      const params = new URLSearchParams()
      
      Object.entries(filters).forEach(([key, value]) => {
        if (value) {
          params.append(key, value)
        }
      })

      const response = await fetch(`/api/admin/statistics?${params}`)
      if (response.ok) {
        const statisticsData = await response.json()
        setData(statisticsData)
      } else {
        throw new Error('Failed to fetch statistics')
      }
    } catch (error) {
      console.error('Error fetching statistics:', error)
      toast({
        title: "Error",
        description: "Failed to fetch statistics",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleFilterChange = (key: string, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }))
  }

  const applyFilters = () => {
    fetchStatistics()
  }

  const clearFilters = () => {
    setFilters({
      agentId: '',
      emailAddressId: '',
      startDate: '',
      endDate: '',
      groupBy: 'agent'
    })
  }

  // Prepare chart data
  const chartData = data?.statistics?.slice(0, 10).map((stat, index) => {
    if (filters.groupBy === 'agent') {
      return {
        name: stat.agent?.name || 'Unknown',
        handled: stat._sum?.emailsHandled || 0,
        replied: stat._sum?.emailsReplied || 0,
        responseTime: stat._avg?.averageResponseTime || 0,
      }
    } else if (filters.groupBy === 'emailAddress') {
      return {
        name: stat.emailAddress?.name || 'Unknown',
        handled: stat._sum?.emailsHandled || 0,
        replied: stat._sum?.emailsReplied || 0,
        responseTime: stat._avg?.averageResponseTime || 0,
      }
    } else {
      return {
        name: new Date(stat.date).toLocaleDateString(),
        handled: stat._sum?.emailsHandled || 0,
        replied: stat._sum?.emailsReplied || 0,
        responseTime: stat._avg?.averageResponseTime || 0,
      }
    }
  }) || []

  // Prepare pie chart data
  const pieData = [
    { name: 'Handled', value: data?.summary?._sum?.emailsHandled || 0 },
    { name: 'Replied', value: data?.summary?._sum?.emailsReplied || 0 },
    { name: 'Categorized', value: data?.summary?._sum?.emailsCategorized || 0 },
    { name: 'Transferred', value: data?.summary?._sum?.emailsTransferred || 0 },
  ].filter(item => item.value > 0)

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-lg">Loading statistics...</div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Statistics Dashboard</h1>
          <p className="text-muted-foreground">
            View performance metrics and analytics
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
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
            <div className="space-y-2">
              <Label>Group By</Label>
              <Select value={filters.groupBy} onValueChange={(value) => handleFilterChange('groupBy', value)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="team">Team</SelectItem>
                  <SelectItem value="agent">Agent</SelectItem>
                  <SelectItem value="emailAddress">Email Address</SelectItem>
                  <SelectItem value="date">Date</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="space-y-2">
              <Label>Agent</Label>
              <Select value={filters.agentId} onValueChange={(value) => handleFilterChange('agentId', value)}>
                <SelectTrigger>
                  <SelectValue placeholder="All agents" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All agents</SelectItem>
                  {agents.map((agent) => (
                    <SelectItem key={agent.id} value={agent.id}>
                      {agent.name} (@{agent.username})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Team</Label>
              <Select value={filters.teamId} onValueChange={(value) => handleFilterChange('teamId', value)}>
                <SelectTrigger>
                  <SelectValue placeholder="All teams" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All teams</SelectItem>
                  {teams.map((team) => (
                    <SelectItem key={team.id} value={team.id}>
                      <div className="flex items-center gap-2">
                        {team.color && (
                          <div
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: team.color }}
                          />
                        )}
                        {team.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Email Address</Label>
              <Select value={filters.emailAddressId} onValueChange={(value) => handleFilterChange('emailAddressId', value)}>
                <SelectTrigger>
                  <SelectValue placeholder="All addresses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All addresses</SelectItem>
                  {emailAddresses.map((ea) => (
                    <SelectItem key={ea.id} value={ea.id}>
                      {ea.name} ({ea.email})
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
            <CardTitle className="text-sm font-medium">Total Handled</CardTitle>
            <Mail className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{data?.summary?._sum?.emailsHandled || 0}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Replied</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{data?.summary?._sum?.emailsReplied || 0}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg Response Time</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {data?.summary?._avg?.averageResponseTime ? 
                `${Math.round(data.summary._avg.averageResponseTime)}m` : 
                '0m'
              }
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Records</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{data?.summary?._count?._all || 0}</div>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Performance Overview</CardTitle>
            <CardDescription>Emails handled and replied by {filters.groupBy}</CardDescription>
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

        <Card>
          <CardHeader>
            <CardTitle>Activity Distribution</CardTitle>
            <CardDescription>Breakdown of email activities</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Top Performers */}
      <Card>
        <CardHeader>
          <CardTitle>Top Performing Agents</CardTitle>
          <CardDescription>Agents with the highest email handling activity</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Agent</TableHead>
                <TableHead>Handled</TableHead>
                <TableHead>Replied</TableHead>
                <TableHead>Avg Response Time</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data?.topAgents?.map((agent) => (
                <TableRow key={agent.agentId}>
                  <TableCell className="font-medium">
                    <div>
                      <div>{agent.agent.name}</div>
                      <div className="text-sm text-muted-foreground">@{agent.agent.username}</div>
                    </div>
                  </TableCell>
                  <TableCell>{agent._sum.emailsHandled}</TableCell>
                  <TableCell>{agent._sum.emailsReplied}</TableCell>
                  <TableCell>
                    {agent._avg.averageResponseTime ? 
                      `${Math.round(agent._avg.averageResponseTime)}m` : 
                      'N/A'
                    }
                  </TableCell>
                  <TableCell>
                    <Badge variant={agent.agent.isActive ? "default" : "secondary"}>
                      {agent.agent.isActive ? "Active" : "Inactive"}
                    </Badge>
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
