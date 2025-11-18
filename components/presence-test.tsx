"use client"

import React, { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { useWebSocket } from '@/hooks/useWebSocket'
import { useEmailPresence } from '@/hooks/useEmailPresence'
import { PresenceIndicator } from './presence-indicator'
import { PresenceErrorBoundary } from './presence-error-boundary'
import { 
  Wifi, 
  WifiOff, 
  Users, 
  Eye, 
  AlertCircle, 
  CheckCircle,
  RefreshCw,
  Play,
  Square
} from 'lucide-react'

export function PresenceTest() {
  const [testEmailId, setTestEmailId] = useState('test-email-123')
  const [isTestingEnabled, setIsTestingEnabled] = useState(false)

  const {
    isConnected,
    isConnecting,
    error: wsError,
    connect,
    disconnect,
    sendMessage
  } = useWebSocket({ autoConnect: false })

  const {
    viewers,
    isSubscribed,
    isViewing,
    error: presenceError,
    hasOtherViewers,
    viewerCount
  } = useEmailPresence({
    emailId: testEmailId,
    enabled: isTestingEnabled && isConnected
  })

  const handleStartTest = () => {
    setIsTestingEnabled(true)
    if (!isConnected) {
      connect()
    }
  }

  const handleStopTest = () => {
    setIsTestingEnabled(false)
    disconnect()
  }

  const sendTestMessage = (type: string) => {
    const message = {
      type,
      emailId: testEmailId
    }
    
    const success = sendMessage(message)
    console.log(`Sent ${type} message:`, message, 'Success:', success)
  }

  return (
    <div className="space-y-6 p-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Email Presence Test
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Connection Status */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2">
              {isConnected ? (
                <CheckCircle className="h-4 w-4 text-green-500" />
              ) : isConnecting ? (
                <RefreshCw className="h-4 w-4 text-blue-500 animate-spin" />
              ) : (
                <WifiOff className="h-4 w-4 text-red-500" />
              )}
              <span className="text-sm font-medium">
                {isConnected ? 'Connected' : isConnecting ? 'Connecting...' : 'Disconnected'}
              </span>
            </div>
            
            {(wsError || presenceError) && (
              <Badge variant="destructive" className="ml-2">
                <AlertCircle className="h-3 w-3 mr-1" />
                Error
              </Badge>
            )}
          </div>

          {/* Error Messages */}
          {wsError && (
            <div className="p-2 bg-red-50 border border-red-200 rounded text-sm text-red-700">
              WebSocket Error: {wsError}
            </div>
          )}
          
          {presenceError && (
            <div className="p-2 bg-red-50 border border-red-200 rounded text-sm text-red-700">
              Presence Error: {presenceError}
            </div>
          )}

          {/* Test Email ID Input */}
          <div className="space-y-2">
            <label className="text-sm font-medium">Test Email ID:</label>
            <Input
              value={testEmailId}
              onChange={(e) => setTestEmailId(e.target.value)}
              placeholder="Enter email ID to test"
              disabled={isTestingEnabled}
            />
          </div>

          {/* Control Buttons */}
          <div className="flex gap-2">
            {!isTestingEnabled ? (
              <Button onClick={handleStartTest} className="flex items-center gap-2">
                <Play className="h-4 w-4" />
                Start Test
              </Button>
            ) : (
              <Button onClick={handleStopTest} variant="destructive" className="flex items-center gap-2">
                <Square className="h-4 w-4" />
                Stop Test
              </Button>
            )}
            
            {isConnected && (
              <>
                <Button
                  onClick={() => sendTestMessage('subscribe')}
                  variant="outline"
                  size="sm"
                >
                  Subscribe
                </Button>
                <Button
                  onClick={() => sendTestMessage('start_viewing')}
                  variant="outline"
                  size="sm"
                >
                  Start Viewing
                </Button>
                <Button
                  onClick={() => sendTestMessage('stop_viewing')}
                  variant="outline"
                  size="sm"
                >
                  Stop Viewing
                </Button>
                <Button
                  onClick={() => sendTestMessage('unsubscribe')}
                  variant="outline"
                  size="sm"
                >
                  Unsubscribe
                </Button>
              </>
            )}
          </div>

          {/* Status Information */}
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="font-medium">Subscribed:</span>
              <Badge variant={isSubscribed ? "default" : "secondary"} className="ml-2">
                {isSubscribed ? 'Yes' : 'No'}
              </Badge>
            </div>
            <div>
              <span className="font-medium">Viewing:</span>
              <Badge variant={isViewing ? "default" : "secondary"} className="ml-2">
                {isViewing ? 'Yes' : 'No'}
              </Badge>
            </div>
            <div>
              <span className="font-medium">Viewer Count:</span>
              <Badge variant="outline" className="ml-2">
                {viewerCount}
              </Badge>
            </div>
            <div>
              <span className="font-medium">Has Others:</span>
              <Badge variant={hasOtherViewers ? "default" : "secondary"} className="ml-2">
                {hasOtherViewers ? 'Yes' : 'No'}
              </Badge>
            </div>
          </div>

          {/* Viewers List */}
          {viewers.length > 0 && (
            <div className="space-y-2">
              <h4 className="font-medium">Current Viewers:</h4>
              <div className="space-y-1">
                {viewers.map((viewer) => (
                  <div key={viewer.agentId} className="flex items-center gap-2 text-sm">
                    <Eye className="h-3 w-3" />
                    <span>Agent {viewer.initials}</span>
                    <Badge variant="outline" className="text-xs">
                      {viewer.agentId}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Presence Indicator Preview */}
      {viewers.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Presence Indicator Preview</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <PresenceErrorBoundary>
              <div className="space-y-4">
                <div>
                  <h5 className="font-medium mb-2">Default Variant:</h5>
                  <PresenceIndicator viewers={viewers} />
                </div>
                
                <div>
                  <h5 className="font-medium mb-2">Compact Variant:</h5>
                  <PresenceIndicator viewers={viewers} variant="compact" />
                </div>
                
                <div>
                  <h5 className="font-medium mb-2">Minimal Variant:</h5>
                  <PresenceIndicator viewers={viewers} variant="minimal" />
                </div>
              </div>
            </PresenceErrorBoundary>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
