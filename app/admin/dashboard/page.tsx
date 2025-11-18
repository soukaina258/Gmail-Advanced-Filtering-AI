"use client"
import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Users, CheckCircle, Clock, Activity, Loader2, Mail, Plus, Settings, BarChart3 } from "lucide-react"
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

const COLORS = ["#0088FE", "#00C49F", "#FFBB28", "#FF8042"]

const iconMap = {
  "Total Agents": <Users className="h-6 w-6 text-muted-foreground" />,
  "Active Today": <Activity className="h-6 w-6 text-muted-foreground" />,
  "Emails Resolved": <CheckCircle className="h-6 w-6 text-muted-foreground" />,
  "Avg. Response Time": <Clock className="h-6 w-6 text-muted-foreground" />,
}

export default function DashboardOverviewPage() {
  const [dashboardData, setDashboardData] = useState<any>(null)
  const [emailAddressData, setEmailAddressData] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  const { toast } = useToast()

  useEffect(() => {
    fetchDashboardData()
    fetchEmailAddressData()
  }, [])

  const fetchDashboardData = async () => {
    try {
      setIsLoading(true)
      const response = await fetch("/api/admin/dashboard/stats")
      if (response.ok) {
        const data = await response.json()
        setDashboardData(data)
      } else {
        toast({
          title: "Error",
          description: "Failed to fetch dashboard data",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Fetch dashboard data error:", error)
      toast({
        title: "Error",
        description: "Failed to fetch dashboard data",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const fetchEmailAddressData = async () => {
    try {
      const response = await fetch("/api/admin/email-addresses")
      if (response.ok) {
        const data = await response.json()
        setEmailAddressData(data)
      }
    } catch (error) {
      console.error("Fetch email address data error:", error)
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin" />
        <span className="ml-2">Loading dashboard...</span>
      </div>
    )
  }

  if (!dashboardData) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-muted-foreground">Failed to load dashboard data</p>
      </div>
    )
  }
  return (
    <div className="grid auto-rows-max items-start gap-4 md:gap-8 lg:col-span-2">
      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
        {dashboardData.kpiData.map((kpi: any) => (
          <Card key={kpi.title}>
            <CardHeader className="pb-2">
              <CardDescription className="flex justify-between items-center">
                {kpi.title}
                {iconMap[kpi.title as keyof typeof iconMap]}
              </CardDescription>
              <CardTitle className="text-4xl">{kpi.value}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xs text-muted-foreground">{kpi.description}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Email Address Management Section */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex justify-between items-center">
              Email Addresses
              <Mail className="h-6 w-6 text-muted-foreground" />
            </CardDescription>
            <CardTitle className="text-4xl">
              {emailAddressData?.emailAddresses?.length || 0}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xs text-muted-foreground mb-3">
              {emailAddressData?.emailAddresses?.filter((ea: any) => ea.isActive).length || 0} active
            </div>
            <div className="flex gap-2">
              <Link href="/admin/dashboard/email-addresses">
                <Button size="sm" variant="outline">
                  <Settings className="mr-2 h-4 w-4" />
                  Manage
                </Button>
              </Link>
              <Link href="/admin/dashboard/email-addresses">
                <Button size="sm">
                  <Plus className="mr-2 h-4 w-4" />
                  Add New
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex justify-between items-center">
              Agent Assignments
              <Users className="h-6 w-6 text-muted-foreground" />
            </CardDescription>
            <CardTitle className="text-4xl">
              {emailAddressData?.emailAddresses?.reduce((total: number, ea: any) =>
                total + (ea._count?.agents || 0), 0) || 0}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xs text-muted-foreground mb-3">
              Total agent-email assignments
            </div>
            <Link href="/admin/dashboard/manage-agents">
              <Button size="sm" variant="outline">
                <Users className="mr-2 h-4 w-4" />
                View Agents
              </Button>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex justify-between items-center">
              Email Statistics
              <BarChart3 className="h-6 w-6 text-muted-foreground" />
            </CardDescription>
            <CardTitle className="text-4xl">
              {emailAddressData?.emailAddresses?.reduce((total: number, ea: any) =>
                total + (ea._count?.emails || 0), 0) || 0}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xs text-muted-foreground mb-3">
              Total emails across all addresses (inbox, handled, en attente client)
            </div>
            <Link href="/admin/dashboard/statistics/email-addresses">
              <Button size="sm" variant="outline">
                <BarChart3 className="mr-2 h-4 w-4" />
                View Stats
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Recent Email Addresses */}
      {emailAddressData?.emailAddresses && emailAddressData.emailAddresses.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              Recent Email Addresses
              <Link href="/admin/dashboard/email-addresses">
                <Button variant="outline" size="sm">
                  View All
                </Button>
              </Link>
            </CardTitle>
            <CardDescription>
              Latest email addresses added to the system
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {emailAddressData.emailAddresses.slice(0, 5).map((emailAddress: any) => (
                <div key={emailAddress.id} className="flex items-center justify-between p-3 border rounded-lg">
                  <div className="flex items-center gap-3">
                    <Mail className="h-5 w-5 text-muted-foreground" />
                    <div>
                      <div className="font-medium">{emailAddress.name}</div>
                      <div className="text-sm text-muted-foreground">{emailAddress.email}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={emailAddress.isActive ? "default" : "secondary"}>
                      {emailAddress.isActive ? "Active" : "Inactive"}
                    </Badge>
                    <div className="text-sm text-muted-foreground">
                      {emailAddress._count?.agents || 0} agents
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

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
            <CardTitle>Email Categories</CardTitle>
            <CardDescription>Distribution of incoming emails by category.</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={{}} className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={dashboardData.emailCategoryData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    outerRadius={80}
                    innerRadius={60} // This makes it a donut chart
                    fill="#8884d8"
                    dataKey="value"
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  >
                    {dashboardData.emailCategoryData.map((_: any, index: number) => (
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
