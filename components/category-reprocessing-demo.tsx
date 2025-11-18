"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/hooks/use-toast"
import { Loader2, CheckCircle, AlertCircle } from "lucide-react"

interface ProcessingStatus {
  queueSize: number
  isProcessing: boolean
  processingEmails: string[]
  nextJobs: Array<{
    id: string
    subject: string
    priority: number
    type: string
  }>
}

export default function CategoryReprocessingDemo() {
  const [processingStatus, setProcessingStatus] = useState<ProcessingStatus | null>(null)
  const [processingEmails, setProcessingEmails] = useState<Set<string>>(new Set())
  const [isLoading, setIsLoading] = useState(false)
  const { toast } = useToast()

  // Poll processing status
  useEffect(() => {
    const pollStatus = async () => {
      try {
        const response = await fetch('/api/emails/processing-status')
        if (response.ok) {
          const status = await response.json()
          setProcessingStatus(status)
        }
      } catch (error) {
        console.error('Error polling processing status:', error)
      }
    }

    // Poll every 2 seconds
    const interval = setInterval(pollStatus, 2000)
    pollStatus() // Initial poll

    return () => clearInterval(interval)
  }, [])

  // Listen for reprocessing events
  useEffect(() => {
    const handleReprocessingStarted = (event: CustomEvent) => {
      const { emailIds, categoryName, queuedCount } = event.detail
      
      // Mark emails as processing
      setProcessingEmails(new Set(emailIds))
      
      toast({
        title: "Reprocessing Started",
        description: `${queuedCount} emails are being reprocessed for category "${categoryName}"`,
        duration: 5000,
      })
    }

    const handleEmailProcessed = (event: CustomEvent) => {
      const { emailId, jobType } = event.detail
      
      if (jobType === 'reprocess') {
        setProcessingEmails(prev => {
          const newSet = new Set(prev)
          newSet.delete(emailId)
          return newSet
        })
      }
    }

    window.addEventListener('category-reprocessing-started', handleReprocessingStarted as EventListener)
    window.addEventListener('email-processed', handleEmailProcessed as EventListener)

    return () => {
      window.removeEventListener('category-reprocessing-started', handleReprocessingStarted as EventListener)
      window.removeEventListener('email-processed', handleEmailProcessed as EventListener)
    }
  }, [toast])

  const triggerTestReprocessing = async () => {
    setIsLoading(true)
    try {
      const response = await fetch('/api/emails/reprocess-autre', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userEmail: 'test@example.com', // This would normally come from session
          newCategoryName: 'Test Category',
          newCategoryTags: ['test', 'demo']
        }),
      })

      if (response.ok) {
        const data = await response.json()
        toast({
          title: "Test Reprocessing Triggered",
          description: `${data.queuedCount} emails queued for reprocessing`,
        })
      } else {
        throw new Error('Failed to trigger reprocessing')
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to trigger test reprocessing",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Card className="w-full max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <AlertCircle className="h-5 w-5" />
          Category Reprocessing Demo
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Processing Status */}
        <div className="space-y-2">
          <h3 className="text-sm font-medium">Processing Status</h3>
          {processingStatus ? (
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <div className="text-xs text-muted-foreground">Queue Size</div>
                <Badge variant={processingStatus.queueSize > 0 ? "default" : "secondary"}>
                  {processingStatus.queueSize}
                </Badge>
              </div>
              <div className="space-y-1">
                <div className="text-xs text-muted-foreground">Is Processing</div>
                <Badge variant={processingStatus.isProcessing ? "default" : "secondary"}>
                  {processingStatus.isProcessing ? (
                    <>
                      <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                      Active
                    </>
                  ) : (
                    <>
                      <CheckCircle className="h-3 w-3 mr-1" />
                      Idle
                    </>
                  )}
                </Badge>
              </div>
            </div>
          ) : (
            <div className="text-sm text-muted-foreground">Loading status...</div>
          )}
        </div>

        {/* Processing Emails */}
        {processingEmails.size > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-medium">Emails Being Processed</h3>
            <div className="flex flex-wrap gap-1">
              {Array.from(processingEmails).map(emailId => (
                <Badge key={emailId} variant="outline" className="text-xs">
                  <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                  {emailId.substring(0, 8)}...
                </Badge>
              ))}
            </div>
          </div>
        )}

        {/* Next Jobs */}
        {processingStatus?.nextJobs && processingStatus.nextJobs.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-medium">Next Jobs in Queue</h3>
            <div className="space-y-1">
              {processingStatus.nextJobs.map(job => (
                <div key={job.id} className="flex items-center justify-between text-xs p-2 bg-muted rounded">
                  <span className="truncate">{job.subject}</span>
                  <div className="flex items-center gap-1">
                    <Badge variant="outline" className="text-xs">
                      {job.type}
                    </Badge>
                    <Badge variant="secondary" className="text-xs">
                      P{job.priority}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Test Button */}
        <div className="pt-4 border-t">
          <Button 
            onClick={triggerTestReprocessing} 
            disabled={isLoading}
            className="w-full"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Triggering Test...
              </>
            ) : (
              "Trigger Test Reprocessing"
            )}
          </Button>
          <p className="text-xs text-muted-foreground mt-2 text-center">
            This will test the reprocessing system with mock data
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
