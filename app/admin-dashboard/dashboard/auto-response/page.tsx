"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { 
  Bot, 
  Filter, 
  MessageSquare, 
  Zap, 
  Plus, 
  Settings, 
  AlertCircle,
  CheckCircle,
  Clock,
  Activity,
  Loader2,
  ScrollText,
} from "lucide-react"
import Link from "next/link"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts"
import { useToast } from "@/components/ui/use-toast"

const COLORS = ["#0088FE", "#00C49F", "#FFBB28", "#FF8042", "#8884d8"]

export default function AutoResponseDashboard() {
  const [dashboardData, setDashboardData] = useState<any>(null)
  const [config, setConfig] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  const { toast } = useToast()

  useEffect(() => {
    fetchDashboardData()
    fetchConfig()
  }, [])

  const fetchDashboardData = async () => {
    try {
      // Analytics feature has been removed
      // Keeping a minimal data structure to avoid breaking the UI
      setDashboardData({
        overview: {
          totalResponses: 0,
          successRate: 0,
          averageProcessingTime: 0,
          failedResponses: 0
        },
        trends: {
          responsesByDay: [],
          responsesByStatus: []
        }
      });
    } catch (error) {
      console.error("Fetch dashboard data error:", error)
    }
  }

  const fetchConfig = async () => {
    try {
      const response = await fetch("/api/admin/auto-response/config")
      if (response.ok) {
        const data = await response.json()
        setConfig(data.config)
      }
    } catch (error) {
      console.error("Fetch config error:", error)
    } finally {
      setIsLoading(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
          <p className="mt-2 text-sm text-muted-foreground">Loading AI dashboard...</p>
          <p className="mt-1 text-xs text-muted-foreground">Please wait while we prepare your analytics</p>
        </div>
      </div>
    )
  }

  const kpiData = dashboardData ? [
    {
      title: "Total Auto Responses",
      value: dashboardData.overview.totalResponses,
      description: "Last 7 days",
      icon: <Bot className="h-6 w-6 text-muted-foreground" />,
      trend: "+12%"
    },
    {
      title: "Success Rate",
      value: `${dashboardData.overview.successRate}%`,
      description: "Response success rate",
      icon: <CheckCircle className="h-6 w-6 text-green-500" />,
      trend: "+5%"
    },
    {
      title: "Avg Response Time",
      value: `${dashboardData.overview.averageProcessingTime}ms`,
      description: "Processing time",
      icon: <Clock className="h-6 w-6 text-blue-500" />,
      trend: "-8%"
    },
    {
      title: "Failed Responses",
      value: dashboardData.overview.failedResponses,
      description: "Requires attention",
      icon: <AlertCircle className="h-6 w-6 text-red-500" />,
      trend: "-3%"
    },
  ] : []

  return (
    <div className="grid auto-rows-max items-start gap-4 md:gap-8 lg:col-span-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">AI Auto Response</h1>
          <p className="text-muted-foreground">
            Manage automated email responses and AI-powered reply generation
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin-dashboard/dashboard/auto-response/settings">
            <Button variant="outline">
              <Settings className="mr-2 h-4 w-4" />
              Configure
            </Button>
          </Link>
          <Link href="/admin-dashboard/dashboard/auto-response/rules">
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              New Rule
            </Button>
          </Link>
        </div>
      </div>

      {/* System Status */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5" />
            System Status
          </CardTitle>
        </CardHeader>
        <CardContent className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <div className={`h-3 w-3 rounded-full ${config?.enableAutoResponse ? 'bg-green-500' : 'bg-gray-400'}`} />
            <span className="text-sm">
              Auto Response: {config?.enableAutoResponse ? 'Enabled' : 'Disabled'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className={`h-3 w-3 rounded-full ${config?.enableAISuggestions ? 'bg-green-500' : 'bg-gray-400'}`} />
            <span className="text-sm">
              AI Suggestions: {config?.enableAISuggestions ? 'Enabled' : 'Disabled'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline">
              Confidence: {Math.round((config?.aiConfidenceThreshold || 0.8) * 100)}%
            </Badge>
            <Badge variant="outline">
              Tone: {config?.aiTonePreference || 'Professional'}
            </Badge>
          </div>
        </CardContent>
      </Card>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
        {kpiData.map((kpi, index) => (
          <Card key={index}>
            <CardHeader className="pb-2">
              <CardDescription className="flex justify-between items-center">
                {kpi.title}
                {kpi.icon}
              </CardDescription>
              <CardTitle className="text-4xl">{kpi.value}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xs text-muted-foreground flex justify-between">
                <span>{kpi.description}</span>
                <span className="text-green-600">{kpi.trend}</span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Quick Actions */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="cursor-pointer hover:shadow-md transition-shadow">
          <Link href="/admin-dashboard/dashboard/auto-response/rules">
            <CardHeader className="pb-2">
              <CardDescription className="flex justify-between items-center">
                Rules & Filters
                <Filter className="h-6 w-6 text-muted-foreground" />
              </CardDescription>
              <CardTitle className="text-2xl">Manage Rules</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xs text-muted-foreground">
                Create and manage email response rules
              </div>
            </CardContent>
          </Link>
        </Card>

        <Card className="cursor-pointer hover:shadow-md transition-shadow">
          <Link href="/admin-dashboard/dashboard/auto-response/templates">
            <CardHeader className="pb-2">
              <CardDescription className="flex justify-between items-center">
                Response Templates
                <MessageSquare className="h-6 w-6 text-muted-foreground" />
              </CardDescription>
              <CardTitle className="text-2xl">Edit Templates</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xs text-muted-foreground">
                Create and customize response templates
              </div>
            </CardContent>
          </Link>
        </Card>

        <Card className="cursor-pointer hover:shadow-md transition-shadow">
          <Link href="/admin-dashboard/dashboard/auto-response/logs">
            <CardHeader className="pb-2">
              <CardDescription className="flex justify-between items-center">
                Activity Logs
                <ScrollText className="h-6 w-6 text-muted-foreground" />
              </CardDescription>
              <CardTitle className="text-2xl">View Logs</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xs text-muted-foreground">
                Monitor auto-response activity
              </div>
            </CardContent>
          </Link>
        </Card>
      </div>

      {/* Charts */}
      {dashboardData && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Response Trends</CardTitle>
              <CardDescription>Daily auto-response activity</CardDescription>
            </CardHeader>
            <CardContent>
              <ChartContainer config={{}} className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={dashboardData.trends.responsesByDay}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Line
                      type="monotone"
                      dataKey="count"
                      stroke="hsl(var(--chart-1))"
                      activeDot={{ r: 8 }}
                      name="Responses"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </ChartContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Response Status</CardTitle>
              <CardDescription>Distribution of response outcomes</CardDescription>
            </CardHeader>
            <CardContent>
              <ChartContainer config={{}} className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={dashboardData.trends.responsesByStatus}
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      innerRadius={40}
                      fill="#8884d8"
                      dataKey="count"
                      label={({ status, percent }) => `${status} ${(percent * 100).toFixed(0)}%`}
                    >
                      {dashboardData.trends.responsesByStatus.map((_: any, index: number) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <ChartTooltip content={<ChartTooltipContent />} />
                  </PieChart>
                </ResponsiveContainer>
              </ChartContainer>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}