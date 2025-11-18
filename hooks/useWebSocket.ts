// hooks/useWebSocket.ts
// React hook for managing WebSocket connection

import { useEffect, useRef, useState, useCallback } from 'react'
import { useSession } from 'next-auth/react'

interface WebSocketHookOptions {
  autoConnect?: boolean
  reconnectAttempts?: number
  reconnectDelay?: number
}

interface WebSocketState {
  isConnected: boolean
  isConnecting: boolean
  error: string | null
  lastConnected: Date | null
}

export function useWebSocket(options: WebSocketHookOptions = {}) {
  const {
    autoConnect = true,
    reconnectAttempts = 5,
    reconnectDelay = 3000
  } = options

  const { data: session } = useSession()
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const reconnectCountRef = useRef(0)
  const messageHandlersRef = useRef<Set<(event: MessageEvent) => void>>(new Set())

  const [state, setState] = useState<WebSocketState>({
    isConnected: false,
    isConnecting: false,
    error: null,
    lastConnected: null
  })

  // Get agent token from cookies
  const getAgentToken = useCallback(() => {
    if (typeof window === 'undefined') return null
    
    const cookies = document.cookie.split(';')
    const agentTokenCookie = cookies.find(cookie => 
      cookie.trim().startsWith('agent-token=')
    )
    
    return agentTokenCookie ? agentTokenCookie.split('=')[1] : null
  }, [])

  // Connect to WebSocket
  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return // Already connected
    }

    if (wsRef.current?.readyState === WebSocket.CONNECTING) {
      return // Already connecting
    }

    const agentToken = getAgentToken()
    if (!agentToken) {
      setState(prev => ({ 
        ...prev, 
        error: 'No agent token available',
        isConnecting: false 
      }))
      return
    }

    setState(prev => ({ ...prev, isConnecting: true, error: null }))

    try {
      // Use WebSocket directly to connect to our WebSocket server
      // In production, this would be wss:// and the correct domain
      const wsUrl = process.env.NODE_ENV === 'production' 
        ? `wss://${window.location.hostname}:8080`
        : 'ws://localhost:8080'
      
      const ws = new WebSocket(wsUrl)
      wsRef.current = ws

      ws.onopen = () => {
        console.log('WebSocket connected')
        setState(prev => ({
          ...prev,
          isConnected: true,
          isConnecting: false,
          error: null,
          lastConnected: new Date()
        }))
        reconnectCountRef.current = 0
      }

      ws.onmessage = (event) => {
        // Forward message to all registered handlers
        messageHandlersRef.current.forEach(handler => {
          try {
            handler(event)
          } catch (error) {
            console.error('Error in message handler:', error)
          }
        })
      }

      ws.onclose = (event) => {
        console.log('WebSocket disconnected:', event.code, event.reason)
        setState(prev => ({
          ...prev,
          isConnected: false,
          isConnecting: false,
          error: event.code !== 1000 ? `Connection closed: ${event.reason || 'Unknown reason'}` : null
        }))

        // Attempt to reconnect if not a normal closure and we haven't exceeded attempts
        if (event.code !== 1000 && reconnectCountRef.current < reconnectAttempts) {
          reconnectCountRef.current++
          console.log(`Attempting to reconnect (${reconnectCountRef.current}/${reconnectAttempts})...`)

          // Use exponential backoff for reconnection delay
          const backoffDelay = reconnectDelay * Math.pow(2, reconnectCountRef.current - 1)

          reconnectTimeoutRef.current = setTimeout(() => {
            connect()
          }, Math.min(backoffDelay, 30000)) // Cap at 30 seconds
        } else if (reconnectCountRef.current >= reconnectAttempts) {
          setState(prev => ({
            ...prev,
            error: 'Failed to reconnect after multiple attempts. Please refresh the page.'
          }))
        }
      }

      ws.onerror = (error) => {
        console.error('WebSocket error:', error)
        setState(prev => ({
          ...prev,
          error: 'WebSocket connection error',
          isConnecting: false
        }))
      }

    } catch (error) {
      console.error('Failed to create WebSocket connection:', error)
      setState(prev => ({
        ...prev,
        error: 'Failed to create WebSocket connection',
        isConnecting: false
      }))
    }
  }, [getAgentToken, reconnectAttempts, reconnectDelay])

  // Disconnect from WebSocket
  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current)
      reconnectTimeoutRef.current = null
    }

    if (wsRef.current) {
      wsRef.current.close(1000, 'Manual disconnect')
      wsRef.current = null
    }

    setState(prev => ({
      ...prev,
      isConnected: false,
      isConnecting: false,
      error: null
    }))
  }, [])

  // Send message through WebSocket
  const sendMessage = useCallback((message: any) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      try {
        const messageStr = typeof message === 'string' ? message : JSON.stringify(message)
        wsRef.current.send(messageStr)
        return true
      } catch (error) {
        console.error('Failed to send WebSocket message:', error)
        return false
      }
    } else {
      console.warn('WebSocket is not connected. Cannot send message:', message)
      return false
    }
  }, [])

  // Add message handler
  const addMessageHandler = useCallback((handler: (event: MessageEvent) => void) => {
    messageHandlersRef.current.add(handler)
    
    // Return cleanup function
    return () => {
      messageHandlersRef.current.delete(handler)
    }
  }, [])

  // Auto-connect when session is available
  useEffect(() => {
    if (autoConnect && session && getAgentToken()) {
      connect()
    }

    return () => {
      disconnect()
    }
  }, [session, autoConnect, connect, disconnect, getAgentToken])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      disconnect()
    }
  }, [disconnect])

  return {
    // State
    isConnected: state.isConnected,
    isConnecting: state.isConnecting,
    error: state.error,
    lastConnected: state.lastConnected,
    
    // Methods
    connect,
    disconnect,
    sendMessage,
    addMessageHandler,
    
    // Raw WebSocket reference (use with caution)
    ws: wsRef.current
  }
}
