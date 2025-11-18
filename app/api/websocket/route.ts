// app/api/websocket/route.ts
// WebSocket API route for real-time email presence indicators

import { NextRequest } from "next/server"
import { WebSocketServer, WebSocket } from "ws"
import { IncomingMessage } from "http"
import { verify } from "jsonwebtoken"
import { prisma } from "@/lib/prisma"
import { getAgentAccessibleEmailAddresses } from "@/lib/agent-auth"
import {
  presenceMetrics,
  messageRateLimiter,
  connectionRateLimiter,
  logPresenceEvent
} from "@/lib/presence-metrics"

interface ViewerData {
  lastActive: Date
  agentId: string
  initials: string
}

interface PresenceMessage {
  type: 'subscribe' | 'start_viewing' | 'keep_alive' | 'stop_viewing' | 'unsubscribe'
  emailId: string
  token?: string
}

interface ViewersUpdateMessage {
  type: 'viewers_update'
  emailId: string
  viewers: Array<{ agentId: string; initials: string }>
}

// In-memory data structures for presence tracking
const emailViewers = new Map<string, Map<string, ViewerData>>()
const emailSubscribers = new Map<string, Set<WebSocket>>()
const connectionAgents = new Map<WebSocket, { agentId: string; initials: string }>()

// WebSocket server instance
let wss: WebSocketServer | null = null

// Helper function to generate initials from agent name
function generateInitials(name: string): string {
  return name
    .split(' ')
    .map(word => word.charAt(0).toUpperCase())
    .slice(0, 2) // Take first 2 initials
    .join('')
}

// Helper function to get current viewers for an email
function getCurrentViewers(emailId: string): Array<{ agentId: string; initials: string }> {
  const viewers = emailViewers.get(emailId) || new Map()
  const now = new Date()
  
  return Array.from(viewers.entries())
    .filter(([_, data]) => now.getTime() - data.lastActive.getTime() <= 15000) // 15 seconds timeout
    .map(([agentId, data]) => ({ agentId, initials: data.initials }))
}

// Helper function to broadcast viewers update to all subscribers
function broadcastViewersUpdate(emailId: string) {
  const subscribers = emailSubscribers.get(emailId) || new Set()
  const viewers = getCurrentViewers(emailId)
  
  const message: ViewersUpdateMessage = {
    type: 'viewers_update',
    emailId,
    viewers
  }
  
  const messageStr = JSON.stringify(message)
  
  for (const ws of subscribers) {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(messageStr)
      } catch (error) {
        console.error('Error sending viewers update:', error)
        // Remove broken connection
        subscribers.delete(ws)
      }
    } else {
      // Remove closed connection
      subscribers.delete(ws)
    }
  }
}

// Helper function to authenticate agent from token
async function authenticateAgent(token: string): Promise<{ agentId: string; initials: string } | null> {
  try {
    const decoded = verify(token, process.env.NEXTAUTH_SECRET!) as any
    
    if (!decoded.agentId) {
      return null
    }
    
    // Fetch agent details from database
    const agent = await prisma.agent.findUnique({
      where: { id: decoded.agentId },
      select: { id: true, name: true, initials: true, isActive: true }
    })

    if (!agent || !agent.isActive) {
      return null
    }

    return {
      agentId: agent.id,
      initials: agent.initials || generateInitials(agent.name)
    }
  } catch (error) {
    console.error('Token verification failed:', error)
    return null
  }
}

// Helper function to check if agent has access to email
async function checkEmailAccess(agentId: string, emailId: string): Promise<boolean> {
  try {
    // Get the email to find its userEmail
    const email = await prisma.email.findUnique({
      where: { id: emailId },
      select: { userEmail: true }
    })
    
    if (!email) {
      return false
    }
    
    // Get all accessible email addresses for this agent
    const accessibleEmailAddresses = await getAgentAccessibleEmailAddresses(
      agentId,
      'canRead'
    )
    
    // Check if the email's userEmail is in the accessible addresses
    return accessibleEmailAddresses.includes(email.userEmail)
  } catch (error) {
    console.error('Error checking email access:', error)
    return false
  }
}

// Handle WebSocket message
async function handleMessage(ws: WebSocket, message: string) {
  const startTime = Date.now()

  try {
    const data: PresenceMessage = JSON.parse(message)
    const { type, emailId, token } = data

    // Get agent info from connection
    let agentInfo = connectionAgents.get(ws)

    // Rate limiting check
    if (agentInfo && !messageRateLimiter.isAllowed(agentInfo.agentId)) {
      logPresenceEvent('warn', 'Rate limit exceeded for agent', { agentId: agentInfo.agentId, type })
      ws.send(JSON.stringify({ type: 'error', message: 'Rate limit exceeded' }))
      return
    }

    // If no agent info and token provided, authenticate
    if (!agentInfo && token) {
      agentInfo = await authenticateAgent(token) || undefined
      if (agentInfo) {
        connectionAgents.set(ws, agentInfo)
        logPresenceEvent('info', 'Agent authenticated via WebSocket', { agentId: agentInfo.agentId })
      }
    }

    if (!agentInfo) {
      logPresenceEvent('warn', 'Unauthenticated WebSocket message', { type, emailId })
      ws.send(JSON.stringify({ type: 'error', message: 'Authentication required' }))
      return
    }
    
    // Check if agent has access to this email
    const hasAccess = await checkEmailAccess(agentInfo.agentId, emailId)
    if (!hasAccess) {
      logPresenceEvent('warn', 'Access denied for email', { agentId: agentInfo.agentId, emailId })
      ws.send(JSON.stringify({ type: 'error', message: 'Access denied' }))
      return
    }

    const { agentId, initials } = agentInfo

    // Record message received
    presenceMetrics.recordMessageReceived(type, emailId, agentId, Date.now() - startTime)
    
    switch (type) {
      case 'subscribe':
        // Add connection to subscribers
        if (!emailSubscribers.has(emailId)) {
          emailSubscribers.set(emailId, new Set())
        }
        emailSubscribers.get(emailId)!.add(ws)
        
        // Send current viewers
        ws.send(JSON.stringify({
          type: 'viewers_update',
          emailId,
          viewers: getCurrentViewers(emailId)
        }))
        break
        
      case 'start_viewing':
        // Add agent to viewers
        if (!emailViewers.has(emailId)) {
          emailViewers.set(emailId, new Map())
        }
        
        const viewers = emailViewers.get(emailId)!
        const wasNewViewer = !viewers.has(agentId)
        
        viewers.set(agentId, {
          lastActive: new Date(),
          agentId,
          initials
        })
        
        // Broadcast update if this is a new viewer
        if (wasNewViewer) {
          broadcastViewersUpdate(emailId)
        }
        break
        
      case 'keep_alive':
        // Update last active time
        if (emailViewers.has(emailId) && emailViewers.get(emailId)!.has(agentId)) {
          const viewerData = emailViewers.get(emailId)!.get(agentId)!
          viewerData.lastActive = new Date()
        }
        break
        
      case 'stop_viewing':
        // Remove agent from viewers
        if (emailViewers.has(emailId) && emailViewers.get(emailId)!.has(agentId)) {
          emailViewers.get(emailId)!.delete(agentId)
          broadcastViewersUpdate(emailId)
        }
        break
        
      case 'unsubscribe':
        // Remove connection from subscribers
        if (emailSubscribers.has(emailId)) {
          emailSubscribers.get(emailId)!.delete(ws)
        }
        break
        
      default:
        ws.send(JSON.stringify({ type: 'error', message: 'Unknown message type' }))
    }
  } catch (error) {
    console.error('Error handling WebSocket message:', error)
    ws.send(JSON.stringify({ type: 'error', message: 'Invalid message format' }))
  }
}

// Handle WebSocket connection close
function handleConnectionClose(ws: WebSocket) {
  // Remove from all subscribers
  for (const [emailId, subscribers] of emailSubscribers) {
    if (subscribers.has(ws)) {
      subscribers.delete(ws)
    }
  }
  
  // Remove agent info
  connectionAgents.delete(ws)
  
  // Note: Stale viewers will be cleaned up by periodic cleanup
}

// Periodic cleanup function
function startPeriodicCleanup() {
  setInterval(() => {
    const now = new Date()
    let cleanedViewers = 0

    for (const [emailId, viewers] of emailViewers) {
      let changed = false

      for (const [agentId, data] of viewers) {
        if (now.getTime() - data.lastActive.getTime() > 15000) { // 15 seconds timeout
          viewers.delete(agentId)
          changed = true
          cleanedViewers++
        }
      }

      if (changed) {
        broadcastViewersUpdate(emailId)
      }

      // Clean up empty viewer maps
      if (viewers.size === 0) {
        emailViewers.delete(emailId)
      }
    }

    // Clean up empty subscriber sets
    for (const [emailId, subscribers] of emailSubscribers) {
      if (subscribers.size === 0) {
        emailSubscribers.delete(emailId)
      }
    }

    // Update metrics
    const totalActiveViewers = Array.from(emailViewers.values())
      .reduce((sum, viewers) => sum + viewers.size, 0)
    const totalActiveSubscriptions = Array.from(emailSubscribers.values())
      .reduce((sum, subscribers) => sum + subscribers.size, 0)

    presenceMetrics.updateActiveViewers(totalActiveViewers)
    presenceMetrics.updateActiveSubscriptions(totalActiveSubscriptions)

    if (cleanedViewers > 0) {
      presenceMetrics.recordCleanup(cleanedViewers)
      logPresenceEvent('info', 'Periodic cleanup completed', { cleanedViewers })
    }

    // Clean up rate limiters
    messageRateLimiter.cleanup()
    connectionRateLimiter.cleanup()
  }, 5000) // Run every 5 seconds
}

// Initialize WebSocket server
function initializeWebSocketServer() {
  if (wss) {
    return wss
  }
  
  wss = new WebSocketServer({ 
    port: 8080,
    host: '0.0.0.0'
  })
  
  wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
    const clientIP = req.socket.remoteAddress || 'unknown'

    // Rate limiting for connections
    if (!connectionRateLimiter.isAllowed(clientIP)) {
      logPresenceEvent('warn', 'Connection rate limit exceeded', { clientIP })
      ws.close(1008, 'Rate limit exceeded')
      return
    }

    logPresenceEvent('info', 'New WebSocket connection established', { clientIP })
    presenceMetrics.recordConnection('unknown') // Will be updated when authenticated

    ws.on('message', (message: Buffer) => {
      handleMessage(ws, message.toString())
    })

    ws.on('close', () => {
      const agentInfo = connectionAgents.get(ws)
      logPresenceEvent('info', 'WebSocket connection closed', {
        agentId: agentInfo?.agentId,
        clientIP
      })
      if (agentInfo) {
        presenceMetrics.recordDisconnection(agentInfo.agentId)
      }
      handleConnectionClose(ws)
    })

    ws.on('error', (error) => {
      const agentInfo = connectionAgents.get(ws)
      logPresenceEvent('error', 'WebSocket error', {
        error: error.message,
        agentId: agentInfo?.agentId,
        clientIP
      })
      handleConnectionClose(ws)
    })
  })
  
  // Start periodic cleanup
  startPeriodicCleanup()
  
  console.log('WebSocket server initialized on port 8080')
  return wss
}

// API route handlers
export async function GET(req: NextRequest) {
  // Initialize WebSocket server if not already done
  initializeWebSocketServer()

  const metrics = presenceMetrics.exportMetrics()

  return new Response(JSON.stringify({
    status: 'WebSocket server running',
    port: 8080,
    activeConnections: wss?.clients.size || 0,
    activeViewers: emailViewers.size,
    activeSubscriptions: emailSubscribers.size,
    metrics: metrics.metrics,
    performance: metrics.performance,
    timestamp: metrics.timestamp
  }), {
    headers: { 'Content-Type': 'application/json' }
  })
}

// For development/testing - allow POST to trigger cleanup
export async function POST(req: NextRequest) {
  const now = new Date()
  let cleanedViewers = 0
  
  for (const [emailId, viewers] of emailViewers) {
    for (const [agentId, data] of viewers) {
      if (now.getTime() - data.lastActive.getTime() > 15000) {
        viewers.delete(agentId)
        cleanedViewers++
      }
    }
    
    if (viewers.size === 0) {
      emailViewers.delete(emailId)
    }
  }
  
  return new Response(JSON.stringify({ 
    message: 'Manual cleanup completed',
    cleanedViewers,
    activeViewers: emailViewers.size
  }), {
    headers: { 'Content-Type': 'application/json' }
  })
}
