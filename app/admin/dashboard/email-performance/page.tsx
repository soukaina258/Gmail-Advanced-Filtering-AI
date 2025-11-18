"use client"
import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Mail, CheckSquare, Clock, Smile, Loader2 } from "lucide-react"
import type { DateRange } from "react-day-picker"
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, XAxis, YAxis } from "recharts"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"
import { DatePickerWithRange } from "@/components/ui/date-picker-with-range"
import { useToast } from "@/components/ui/use-toast"

export default function EmailPerformancePage() {
  const [performanceData, setPerformanceData] = useState<any[]>([])
  const [agents, setAgents] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedAgent, setSelectedAgent] = useState("all")
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined)
  const { toast } = useToast()

  useEffect(() => {
    fetchPerformanceData()
  }, [selectedAgent, dateRange])

  const fetchPerformanceData = async () => {
    try {
      setIsLoading(true)
      const params = new URLSearchParams()

      if (selectedAgent !== "all") {
        params.append("agentId", selectedAgent)
      }

      if (dateRange?.from) {
        params.append("startDate", dateRange.from.toISOString())
      }

      if (dateRange?.to) {
        params.append("endDate", dateRange.to.toISOString())
      }

      const response = await fetch(`/api/admin/email-performance?${params}`)
      if (response.ok) {
        const data = await response.json()
        setPerformanceData(data.performanceData || [])
        setAgents(data.agents || [])
      } else {
        toast({
          title: "Error",
          description: "Failed to fetch performance data",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Fetch performance data error:", error)
      toast({
        title: "Error",
        description: "Failed to fetch performance data",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const filteredData = performanceData.filter((item) => {
    const matchesSearch = item.agentName.toLowerCase().includes(searchTerm.toLowerCase())
    return matchesSearch
  })

  // No longer using satisfaction chart data

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin" />
        <span className="ml-2">Loading performance data...</span>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Email Performance</h1>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Agent Actions Overview</CardTitle>
            <CardDescription>Breakdown of different actions performed by each agent.</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={{}} className="h-[300px] w-full">
              <ResponsiveContainer>
                <BarChart data={filteredData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="agentName" tick={{ fontSize: 12 }} />
                  <YAxis />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Legend />
                  <Bar dataKey="emailsHandled" name="Handled" fill="hsl(var(--chart-1))" />
                  <Bar dataKey="emailsReplied" name="Replied" fill="hsl(var(--chart-2))" />
                  <Bar dataKey="emailsCategorized" name="Categorized" fill="hsl(var(--chart-3))" />
                  <Bar dataKey="emailsTransferred" name="Transferred" fill="hsl(var(--chart-4))" />
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Performance Efficiency</CardTitle>
            <CardDescription>Resolution and response rates per agent.</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={{}} className="h-[300px] w-full">
              <ResponsiveContainer>
                <BarChart data={filteredData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="agentName" tick={{ fontSize: 12 }} />
                  <YAxis domain={[0, 100]} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Legend />
                  <Bar dataKey="resolutionRate" name="Resolution Rate %" fill="hsl(var(--chart-1))" />
                  <Bar dataKey="responseRate" name="Response Rate %" fill="hsl(var(--chart-2))" />
                  <Bar dataKey="activityScore" name="Activity Score %" fill="hsl(var(--chart-3))" />
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Workload Distribution</CardTitle>
            <CardDescription>Percentage of total workload handled by each agent.</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={{}} className="h-[300px] w-full">
              <ResponsiveContainer>
                <BarChart data={filteredData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="agentName" tick={{ fontSize: 12 }} />
                  <YAxis domain={[0, 100]} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="workloadPercentage" name="Workload %" fill="hsl(var(--chart-5))" />
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
          <CardDescription>Filter email performance data by agent or date range.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Input
              placeholder="Search by agent name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <Select value={selectedAgent} onValueChange={setSelectedAgent}>
              <SelectTrigger>
                <SelectValue placeholder="Select Agent" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Agents</SelectItem>
                {agents.map((agent) => (
                  <SelectItem key={agent.id} value={agent.id}>
                    {agent.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <DatePickerWithRange date={dateRange} setDate={setDateRange} className="[&>button]:w-full" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Agent Performance Stats</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Agent Name</TableHead>
                <TableHead>
                  <div className="flex items-center gap-1">
                    <CheckSquare className="h-4 w-4" /> Handled
                  </div>
                </TableHead>
                <TableHead>
                  <div className="flex items-center gap-1">
                    <Mail className="h-4 w-4" /> Replied
                  </div>
                </TableHead>
                <TableHead>
                  <div className="flex items-center gap-1">
                    <Clock className="h-4 w-4" /> Avg. Reply Time
                  </div>
                </TableHead>
                <TableHead>
                  <div className="flex items-center gap-1">
                    <Smile className="h-4 w-4" /> Resolution Rate
                  </div>
                </TableHead>
                <TableHead>
                  <div className="flex items-center gap-1">
                    <CheckSquare className="h-4 w-4" /> Productivity
                  </div>
                </TableHead>
                <TableHead>
                  <div className="flex items-center gap-1">
                    <CheckSquare className="h-4 w-4" /> Activity Score
                  </div>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredData.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-medium">{item.agentName}</TableCell>
                  <TableCell>{item.emailsHandled}</TableCell>
                  <TableCell>{item.emailsReplied}</TableCell>
                  <TableCell>{item.avgFirstReplyTime}</TableCell>
                  <TableCell>{item.resolutionRate}%</TableCell>
                  <TableCell>{item.productivityScore}%</TableCell>
                  <TableCell>{item.activityScore}%</TableCell>
                </TableRow>
              ))}
              {filteredData.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground">
                    No data available for the selected filters.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
