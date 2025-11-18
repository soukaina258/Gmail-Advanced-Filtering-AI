"use client"
import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Inbox, ListChecks, Users, Hourglass, Mail, Loader2 } from "lucide-react"
import { useEmailFilter } from "@/contexts/EmailFilterContext"
import { InboxOverviewSkeleton } from "@/components/skeletons/inbox-overview-skeleton"

const iconMap = {
  "Total Emails in Queue": <Inbox className="h-8 w-8 text-blue-500" />,
  "Unread Emails": <Mail className="h-8 w-8 text-yellow-500" />,
  "In Progress": <Hourglass className="h-8 w-8 text-orange-500" />,
  "Treated Today": <ListChecks className="h-8 w-8 text-green-500" />,
  "Agents Currently Working": <Users className="h-8 w-8 text-purple-500" />,
}

export default function InboxOverviewPage() {
  const [inboxData, setInboxData] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { selectedEmailAddressId } = useEmailFilter()

  useEffect(() => {
    fetchInboxData()
    // Set up polling for real-time updates
    const interval = setInterval(fetchInboxData, 30000) // Update every 30 seconds
    return () => clearInterval(interval)
  }, [selectedEmailAddressId])

  const fetchInboxData = async () => {
    try {
      const params = new URLSearchParams()
      if (selectedEmailAddressId) {
        params.append('emailAddressId', selectedEmailAddressId)
      }

      const url = `/api/admin/inbox-overview${params.toString() ? `?${params.toString()}` : ''}`
      const response = await fetch(url, {
        credentials: 'include'
      })

      if (response.ok) {
        const data = await response.json()
        setInboxData(data)
        setError(null)
      } else {
        setError("Failed to fetch inbox data")
      }
    } catch (error) {
      console.error("Fetch inbox data error:", error)
      setError("Failed to fetch inbox data")
    } finally {
      setIsLoading(false)
    }
  }

  if (isLoading) {
    return <InboxOverviewSkeleton />
  }

  if (error || !inboxData) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold">Inbox Overview</h1>
        <div className="flex items-center justify-center h-64">
          <p className="text-muted-foreground">{error || "Failed to load inbox data"}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Inbox Overview</h1>
        <div className="text-sm text-muted-foreground">
          Last updated: {new Date().toLocaleTimeString()}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {inboxData.inboxStats.map((stat: any) => (
          <Card key={stat.title} className={`${stat.bgColor} border-0`}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-gray-700">{stat.title}</CardTitle>
              {iconMap[stat.title as keyof typeof iconMap]}
            </CardHeader>
            <CardContent>
              <div className={`text-3xl font-bold ${stat.textColor}`}>{stat.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Email Activities</CardTitle>
          <CardDescription>
            Live feed of recent email actions by agents
          </CardDescription>
        </CardHeader>
        <CardContent>
          {inboxData.liveFeed && inboxData.liveFeed.length > 0 ? (
            <div className="space-y-3 max-h-64 overflow-y-auto">
              {inboxData.liveFeed.map((activity: any) => (
                <div key={activity.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                  <div className="flex items-center space-x-3">
                    <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                    <div>
                      <p className="text-sm font-medium">{activity.description}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(activity.timestamp).toLocaleString()}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="h-32 flex items-center justify-center text-muted-foreground">
              <p>No recent activities</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
