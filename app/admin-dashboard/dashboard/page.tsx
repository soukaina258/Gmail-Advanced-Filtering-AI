"use client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Users, CheckCircle, Clock, Activity, UsersRound } from "lucide-react"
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
import { useEffect, useState } from "react"
import { useEmailFilter } from "@/contexts/EmailFilterContext"
import { Badge } from "@/components/ui/badge"
import { DashboardSkeleton } from "@/components/skeletons/dashboard-skeleton"

const COLORS = ["#0088FE", "#00C49F", "#FFBB28", "#FF8042", "#8884D8", "#82CA9D", "#FFC658", "#FF7C7C"]

interface DashboardData {
  kpiData: Array<{
    title: string
    value: string
    description: string
  }>
  responseTimeData: Array<{
    date: string
    time: number
  }>
  resolutionRateData: Array<{
    team: string
    rate: number
  }>
  chartData: {
    data: Array<{
      name: string
      value: number
    }>
    title: string
    type: string
  }
  filterInfo?: {
    emailAddressId: string | null
    emailAddress: { email: string } | null
    agentId: string | null
    agent: { id: string; name: string; username: string } | null
    isFiltered: boolean
  }
}

export default function DashboardOverviewPage() {
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { selectedEmailAddressId, selectedAgentId, selectedTeamId } = useEmailFilter()

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        setLoading(true)
        const params = new URLSearchParams()

        console.log('🔄 Dashboard - Filter changed:', {
          selectedEmailAddressId,
          selectedAgentId,
          selectedTeamId
        })

        if (selectedEmailAddressId) {
          params.append('emailAddressId', selectedEmailAddressId)
        }
        if (selectedAgentId) {
          params.append('agentId', selectedAgentId)
        }
        if (selectedTeamId) {
          params.append('teamId', selectedTeamId)
          console.log('🏢 Fetching dashboard data for team:', selectedTeamId)
        }

        const url = `/api/admin/dashboard/stats${params.toString() ? `?${params.toString()}` : ''}`
        const response = await fetch(url, {
          credentials: 'include'
        })

        if (!response.ok) {
          throw new Error('Failed to fetch dashboard data')
        }

        const data = await response.json()
        setDashboardData(data)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'An error occurred')
      } finally {
        setLoading(false)
      }
    }

    fetchDashboardData()
  }, [selectedEmailAddressId, selectedAgentId, selectedTeamId])

  if (loading) {
    return <DashboardSkeleton />
  }

  if (error) {
    return (
      <div className="grid auto-rows-max items-start gap-4 md:gap-8 lg:col-span-2">
        <div className="text-center py-8 text-red-500">Error: {error}</div>
      </div>
    )
  }

  if (!dashboardData) {
    return (
      <div className="grid auto-rows-max items-start gap-4 md:gap-8 lg:col-span-2">
        <div className="text-center py-8">No data available</div>
      </div>
    )
  }

  return (
    <div className="grid auto-rows-max items-start gap-4 md:gap-8 lg:col-span-2">
      {dashboardData.filterInfo?.isFiltered && (
        <div className="flex items-center gap-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
          <Badge variant="secondary">Filtered</Badge>
          <span className="text-sm text-blue-700">
            Showing data for:
            {dashboardData.filterInfo.team && (
              <strong> Team: {dashboardData.filterInfo.team.name}</strong>
            )}
            {dashboardData.filterInfo.agent && (
              <strong> Agent: {dashboardData.filterInfo.agent.name}</strong>
            )}
            {dashboardData.filterInfo.emailAddress && (
              <strong> Email: {dashboardData.filterInfo.emailAddress.email}</strong>
            )}
          </span>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-3">
        {dashboardData.kpiData.map((kpi) => (
          <Card key={kpi.title}>
            <CardHeader className="pb-2">
              <CardDescription className="flex justify-between items-center">
                {kpi.title}
                {kpi.title === "Total Agents" && <Users className="h-6 w-6 text-muted-foreground" />}
                {kpi.title === "Active Agents" && <Users className="h-6 w-6 text-muted-foreground" />}
                {kpi.title === "Active Teams" && <UsersRound className="h-6 w-6 text-muted-foreground" />}
                {kpi.title === "Active Today" && <Activity className="h-6 w-6 text-muted-foreground" />}
                {kpi.title === "Today's Activity" && <Activity className="h-6 w-6 text-muted-foreground" />}
                {kpi.title === "Emails Resolved" && <CheckCircle className="h-6 w-6 text-muted-foreground" />}
                {kpi.title === "Avg. Response Time" && <Clock className="h-6 w-6 text-muted-foreground" />}
              </CardDescription>
              <CardTitle className="text-4xl">{kpi.value}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xs text-muted-foreground">{kpi.description}</div>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-2">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Response Time Trends</CardTitle>
            <CardDescription>Average response time over the last 7 days (minutes)</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={{}} className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={dashboardData.responseTimeData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="time"
                    stroke="hsl(var(--chart-1))"
                    activeDot={{ r: 8 }}
                    name="Avg. Response Time (min)"
                  />
                </LineChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
        </Card>
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Resolution Rate per Team</CardTitle>
            <CardDescription>Email resolution rate by team (%)</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={{}} className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dashboardData.resolutionRateData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="team" tick={{ fontSize: 12 }} />
                  <YAxis />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Legend />
                  <Bar dataKey="rate" fill="hsl(var(--chart-2))" name="Resolution Rate (%)" />
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
        </Card>
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>{dashboardData.chartData.title}</CardTitle>
            <CardDescription>
              {dashboardData.chartData.type === 'categories'
                ? 'Distribution of incoming emails by category.'
                : 'Email volume across different addresses.'
              }
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={{}} className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={dashboardData.chartData.data}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    outerRadius={80}
                    innerRadius={60}
                    fill="#8884d8"
                    dataKey="value"
                    label={({ name, percent }: { name: string; percent: number }) =>
                      `${name} ${(percent * 100).toFixed(0)}%`
                    }
                  >
                    {dashboardData.chartData.data.map((_, index: number) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
