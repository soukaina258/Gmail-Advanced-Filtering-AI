"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { useSession } from "next-auth/react"
import { Skeleton } from "@/components/ui/skeleton"

interface StatisticsData {
  summary: {
    totalEmails: number
    unreadEmails: number
    avgResponseTime: number
    urgentEmails: number
    emailsHandled?: number
    emailsReplied?: number
    emailsCategorized?: number
    emailsTransferred?: number
  }
  responseTimeData: Array<{
    name: string
    count: number
    color: string
  }>
  topCategoriesData: Array<{
    name: string
    count: number
    color: string
    bgColor: string
  }>
  statusData: Array<{
    name: string
    value: number
    color: string
  }>
  categoryColors: Record<string, { text: string; bg: string; border: string }>
  agentPerformance?: {
    totalHandled: number
    totalReplied: number
    totalCategorized: number
    totalTransferred: number
    avgResponseTime: number
    last30Days: number
  }
}

export default function StatisticsView() {
  const { data: session } = useSession()
  const [statistics, setStatistics] = useState<StatisticsData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Fetch statistics data from API
  useEffect(() => {
    const fetchStatistics = async () => {
      if (!session?.user?.email) return

      setIsLoading(true)
      setError(null)

      try {
        console.log("📊 Fetching statistics from API...")
        const response = await fetch("/api/statistics", {
          credentials: "include",
        })

        if (!response.ok) {
          throw new Error(`Failed to fetch statistics: ${response.statusText}`)
        }

        const data = await response.json()
        setStatistics(data)
        console.log("✅ Statistics loaded successfully")
      } catch (error) {
        console.error("Error fetching statistics:", error)
        setError(error instanceof Error ? error.message : "Failed to load statistics")
      } finally {
        setIsLoading(false)
      }
    }

    fetchStatistics()
  }, [session?.user?.email])

  // Loading state
  if (isLoading) {
    return (
      <div className="space-y-6">
        {/* Top Row - Summary Statistics Skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="shadow-md bg-card border-border">
              <CardContent className="p-4">
                <Skeleton className="h-4 w-20 bg-muted mb-2" />
                <Skeleton className="h-8 w-16 bg-muted" />
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Charts Skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="shadow-md bg-card border-border">
            <CardHeader>
              <Skeleton className="h-6 w-48 bg-muted" />
              <Skeleton className="h-4 w-32 bg-muted" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-64 w-full bg-muted" />
            </CardContent>
          </Card>
          <Card className="shadow-md bg-card border-border">
            <CardHeader>
              <Skeleton className="h-6 w-48 bg-muted" />
              <Skeleton className="h-4 w-32 bg-muted" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-64 w-full bg-muted" />
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  // Error state
  if (error) {
    return (
      <div className="space-y-6">
        <Card className="shadow-md bg-card border-border">
          <CardContent className="p-6 text-center">
            <div className="text-red-400 text-lg font-medium mb-2">Failed to load statistics</div>
            <div className="text-muted-foreground text-sm">{error}</div>
          </CardContent>
        </Card>
      </div>
    )
  }

  // No data state
  if (!statistics) {
    return (
      <div className="space-y-6">
        <Card className="shadow-md bg-[#252b43] border-[#2d3452]">
          <CardContent className="p-6 text-center">
            <div className="text-[#a5adcb] text-lg">No statistics data available</div>
          </CardContent>
        </Card>
      </div>
    )
  }

  // Custom tooltip for charts
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-[#252b43] border border-[#2d3452] p-2 rounded-md text-[#e6e8f0] text-xs shadow-md">
          <p className="font-medium mb-1">{`${label || payload[0].name}`}</p>
          <p className="text-[#a5adcb]">{`Count: ${payload[0].value}`}</p>
        </div>
      )
    }
    return null
  }

  // Render pie chart with custom labels
  const renderCustomizedLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }: any) => {
    const RADIAN = Math.PI / 180
    const radius = innerRadius + (outerRadius - innerRadius) * 0.7
    const x = cx + radius * Math.cos(-midAngle * RADIAN)
    const y = cy + radius * Math.sin(-midAngle * RADIAN)

    return percent > 0.05 ? (
      <text
        x={x}
        y={y}
        fill="#e6e8f0"
        textAnchor={x > cx ? "start" : "end"}
        dominantBaseline="central"
        fontSize="12"
        fontWeight="500"
      >
        {`${(percent * 100).toFixed(0)}%`}
      </text>
    ) : null
  }

  return (
    <div className="space-y-6">
      {/* Agent Performance Header */}
      <Card className="shadow-md bg-card border-border">
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-foreground">Your Performance Dashboard</h2>
              <p className="text-sm text-muted-foreground">
                Statistics showing your personal email handling performance and activity
              </p>
            </div>
            {statistics.agentPerformance && (
              <div className="text-right">
                <div className="text-sm text-muted-foreground">Data from last</div>
                <div className="text-lg font-semibold text-foreground">30 days</div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
      {/* Top Row - Agent Performance Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="shadow-md bg-card border-border">
          <CardContent className="p-4">
            <div className="text-muted-foreground text-sm">Emails Handled</div>
            <div className="text-foreground text-2xl font-bold mt-1">
              {statistics.summary.emailsHandled || statistics.summary.totalEmails}
            </div>
            <div className="text-xs text-muted-foreground mt-1">Last 30 days</div>
          </CardContent>
        </Card>
        <Card className="shadow-md bg-card border-border">
          <CardContent className="p-4">
            <div className="text-muted-foreground text-sm">Emails Replied</div>
            <div className="text-foreground text-2xl font-bold mt-1">
              {statistics.summary.emailsReplied || 0}
            </div>
            <div className="text-xs text-muted-foreground mt-1">Responses sent</div>
          </CardContent>
        </Card>
        <Card className="shadow-md bg-card border-border">
          <CardContent className="p-4">
            <div className="text-muted-foreground text-sm">Avg. Response Time</div>
            <div className="text-foreground text-2xl font-bold mt-1">
              {statistics.summary.avgResponseTime > 0
                ? statistics.summary.avgResponseTime < 60
                  ? `${statistics.summary.avgResponseTime}m`
                  : statistics.summary.avgResponseTime < 1440
                  ? `${Math.round(statistics.summary.avgResponseTime / 60)}h`
                  : `${Math.round(statistics.summary.avgResponseTime / 1440)}d`
                : "N/A"}
            </div>
            <div className="text-xs text-muted-foreground mt-1">Your performance</div>
          </CardContent>
        </Card>
        <Card className="shadow-md bg-card border-border">
          <CardContent className="p-4">
            <div className="text-muted-foreground text-sm">Emails Categorized</div>
            <div className="text-foreground text-2xl font-bold mt-1">
              {statistics.summary.emailsCategorized || 0}
            </div>
            <div className="text-xs text-muted-foreground mt-1">Organized by you</div>
          </CardContent>
        </Card>
      </div>

      {/* Second Row - Response Time Overview and Status Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Response Time Overview */}
        <Card className="shadow-md bg-card border-border overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-foreground text-lg">Your Response Time Performance</CardTitle>
            <CardDescription className="text-muted-foreground">How quickly you respond to emails</CardDescription>
          </CardHeader>
          <CardContent className="aspect-[4/3] w-full" style={{ minHeight: "300px" }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statistics.responseTimeData} margin={{ top: 20, right: 30, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis
                  dataKey="name"
                  tick={{ fill: "hsl(var(--muted-foreground))" }}
                  axisLine={{ stroke: "hsl(var(--border))" }}
                  tickLine={{ stroke: "hsl(var(--border))" }}
                />
                <YAxis tick={{ fill: "hsl(var(--muted-foreground))" }} axisLine={{ stroke: "hsl(var(--border))" }} tickLine={{ stroke: "hsl(var(--border))" }} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="count" maxBarSize={60}>
                  {statistics.responseTimeData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Status Distribution */}
        <Card className="shadow-md bg-card border-border overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-foreground text-lg">Your Email Status Distribution</CardTitle>
            <CardDescription className="text-muted-foreground">Status breakdown of emails you've worked on</CardDescription>
          </CardHeader>
          <CardContent className="aspect-[4/3] w-full" style={{ minHeight: "300px" }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statistics.statusData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={renderCustomizedLabel}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {statistics.statusData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip content={<CustomTooltip />} />
                <Legend
                  verticalAlign="bottom"
                  height={36}
                  formatter={(value) => <span className="text-foreground">{value}</span>}
                />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Middle Row - Top Categories */}
      <div className="grid grid-cols-1 gap-6">
        {/* Top Categories */}
        <Card className="shadow-md bg-card border-border overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-foreground text-lg">Your Top Email Categories</CardTitle>
            <CardDescription className="text-muted-foreground">Categories of emails you've handled</CardDescription>
          </CardHeader>
          <CardContent className="aspect-[4/3] w-full" style={{ minHeight: "300px" }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statistics.topCategoriesData} margin={{ top: 20, right: 30, left: 20, bottom: 60 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis
                  dataKey="name"
                  tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }}
                  axisLine={{ stroke: "hsl(var(--border))" }}
                  tickLine={{ stroke: "hsl(var(--border))" }}
                  angle={-45}
                  textAnchor="end"
                  height={60}
                  interval={0}
                  tickFormatter={(value) => (value.length > 10 ? `${value.substring(0, 10)}...` : value)}
                />
                <YAxis
                  tick={{ fill: "hsl(var(--muted-foreground))" }}
                  axisLine={{ stroke: "hsl(var(--border))" }}
                  tickLine={{ stroke: "hsl(var(--border))" }}
                />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="count" maxBarSize={60} radius={[4, 4, 0, 0]}>
                  {statistics.topCategoriesData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>


    </div>
  )
}
