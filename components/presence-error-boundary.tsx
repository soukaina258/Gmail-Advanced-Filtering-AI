"use client"

import React from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription } from '@/components/ui/alert'

interface PresenceErrorBoundaryState {
  hasError: boolean
  error: Error | null
  errorInfo: React.ErrorInfo | null
}

interface PresenceErrorBoundaryProps {
  children: React.ReactNode
  fallback?: React.ComponentType<{ error: Error; retry: () => void }>
  onError?: (error: Error, errorInfo: React.ErrorInfo) => void
}

export class PresenceErrorBoundary extends React.Component<
  PresenceErrorBoundaryProps,
  PresenceErrorBoundaryState
> {
  constructor(props: PresenceErrorBoundaryProps) {
    super(props)
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null
    }
  }

  static getDerivedStateFromError(error: Error): PresenceErrorBoundaryState {
    return {
      hasError: true,
      error,
      errorInfo: null
    }
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    this.setState({
      error,
      errorInfo
    })

    // Log error to console in development
    if (process.env.NODE_ENV === 'development') {
      console.error('Presence Error Boundary caught an error:', error, errorInfo)
    }

    // Call optional error handler
    if (this.props.onError) {
      this.props.onError(error, errorInfo)
    }
  }

  retry = () => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null
    })
  }

  render() {
    if (this.state.hasError) {
      // Use custom fallback if provided
      if (this.props.fallback) {
        const FallbackComponent = this.props.fallback
        return <FallbackComponent error={this.state.error!} retry={this.retry} />
      }

      // Default error UI
      return (
        <Alert variant="destructive" className="mb-4">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription className="flex items-center justify-between">
            <span>Failed to load presence indicators</span>
            <Button
              variant="outline"
              size="sm"
              onClick={this.retry}
              className="ml-2"
            >
              <RefreshCw className="h-3 w-3 mr-1" />
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )
    }

    return this.props.children
  }
}

// Simple functional error fallback component
export function PresenceErrorFallback({ 
  error, 
  retry 
}: { 
  error: Error
  retry: () => void 
}) {
  return (
    <div className="flex items-center gap-2 p-2 bg-destructive/10 border border-destructive/20 rounded-md text-sm">
      <AlertTriangle className="h-4 w-4 text-destructive" />
      <span className="text-destructive">Presence unavailable</span>
      <Button
        variant="ghost"
        size="sm"
        onClick={retry}
        className="ml-auto h-6 px-2 text-xs"
      >
        <RefreshCw className="h-3 w-3" />
      </Button>
    </div>
  )
}

// Hook for handling presence errors gracefully
export function usePresenceErrorHandler() {
  const [error, setError] = React.useState<string | null>(null)
  const [retryCount, setRetryCount] = React.useState(0)

  const handleError = React.useCallback((error: Error | string) => {
    const errorMessage = typeof error === 'string' ? error : error.message
    setError(errorMessage)
    
    // Log error for debugging
    console.error('Presence error:', error)
  }, [])

  const clearError = React.useCallback(() => {
    setError(null)
  }, [])

  const retry = React.useCallback(() => {
    setRetryCount(prev => prev + 1)
    setError(null)
  }, [])

  return {
    error,
    retryCount,
    handleError,
    clearError,
    retry,
    hasError: !!error
  }
}
