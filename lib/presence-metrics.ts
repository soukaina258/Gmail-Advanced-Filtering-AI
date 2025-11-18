// lib/presence-metrics.ts
// Performance monitoring and metrics for email presence system

interface PresenceMetrics {
  totalConnections: number
  activeViewers: number
  activeSubscriptions: number
  messagesSent: number
  messagesReceived: number
  errors: number
  averageResponseTime: number
  peakConcurrentUsers: number
  lastUpdated: Date
}

interface PresenceEvent {
  type: 'connection' | 'disconnection' | 'message' | 'error' | 'cleanup'
  timestamp: Date
  emailId?: string
  agentId?: string
  duration?: number
  error?: string
}

class PresenceMetricsCollector {
  private metrics: PresenceMetrics = {
    totalConnections: 0,
    activeViewers: 0,
    activeSubscriptions: 0,
    messagesSent: 0,
    messagesReceived: 0,
    errors: 0,
    averageResponseTime: 0,
    peakConcurrentUsers: 0,
    lastUpdated: new Date()
  }

  private events: PresenceEvent[] = []
  private responseTimes: number[] = []
  private maxEvents = 1000 // Keep last 1000 events

  // Record a new connection
  recordConnection(agentId: string) {
    this.metrics.totalConnections++
    this.updatePeakUsers()
    this.addEvent({
      type: 'connection',
      timestamp: new Date(),
      agentId
    })
    this.updateMetrics()
  }

  // Record a disconnection
  recordDisconnection(agentId: string) {
    this.addEvent({
      type: 'disconnection',
      timestamp: new Date(),
      agentId
    })
    this.updateMetrics()
  }

  // Record a message sent
  recordMessageSent(type: string, emailId?: string, agentId?: string) {
    this.metrics.messagesSent++
    this.addEvent({
      type: 'message',
      timestamp: new Date(),
      emailId,
      agentId
    })
    this.updateMetrics()
  }

  // Record a message received
  recordMessageReceived(type: string, emailId?: string, agentId?: string, responseTime?: number) {
    this.metrics.messagesReceived++
    
    if (responseTime) {
      this.responseTimes.push(responseTime)
      // Keep only last 100 response times for average calculation
      if (this.responseTimes.length > 100) {
        this.responseTimes = this.responseTimes.slice(-100)
      }
      this.updateAverageResponseTime()
    }

    this.addEvent({
      type: 'message',
      timestamp: new Date(),
      emailId,
      agentId,
      duration: responseTime
    })
    this.updateMetrics()
  }

  // Record an error
  recordError(error: string, emailId?: string, agentId?: string) {
    this.metrics.errors++
    this.addEvent({
      type: 'error',
      timestamp: new Date(),
      emailId,
      agentId,
      error
    })
    this.updateMetrics()
  }

  // Update active viewer count
  updateActiveViewers(count: number) {
    this.metrics.activeViewers = count
    this.updatePeakUsers()
    this.updateMetrics()
  }

  // Update active subscription count
  updateActiveSubscriptions(count: number) {
    this.metrics.activeSubscriptions = count
    this.updateMetrics()
  }

  // Record cleanup operation
  recordCleanup(cleanedCount: number) {
    this.addEvent({
      type: 'cleanup',
      timestamp: new Date(),
      duration: cleanedCount
    })
  }

  // Get current metrics
  getMetrics(): PresenceMetrics {
    return { ...this.metrics }
  }

  // Get recent events
  getRecentEvents(limit: number = 50): PresenceEvent[] {
    return this.events.slice(-limit)
  }

  // Get performance summary
  getPerformanceSummary() {
    const now = new Date()
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000)
    
    const recentEvents = this.events.filter(event => event.timestamp > oneHourAgo)
    const recentErrors = recentEvents.filter(event => event.type === 'error')
    const recentConnections = recentEvents.filter(event => event.type === 'connection')
    
    return {
      totalEvents: this.events.length,
      recentEvents: recentEvents.length,
      recentErrors: recentErrors.length,
      recentConnections: recentConnections.length,
      errorRate: recentEvents.length > 0 ? (recentErrors.length / recentEvents.length) * 100 : 0,
      averageResponseTime: this.metrics.averageResponseTime,
      peakConcurrentUsers: this.metrics.peakConcurrentUsers,
      currentActiveUsers: this.metrics.activeViewers
    }
  }

  // Export metrics for external monitoring
  exportMetrics() {
    return {
      metrics: this.getMetrics(),
      performance: this.getPerformanceSummary(),
      timestamp: new Date().toISOString()
    }
  }

  // Reset metrics (for testing or periodic reset)
  reset() {
    this.metrics = {
      totalConnections: 0,
      activeViewers: 0,
      activeSubscriptions: 0,
      messagesSent: 0,
      messagesReceived: 0,
      errors: 0,
      averageResponseTime: 0,
      peakConcurrentUsers: 0,
      lastUpdated: new Date()
    }
    this.events = []
    this.responseTimes = []
  }

  private addEvent(event: PresenceEvent) {
    this.events.push(event)
    
    // Keep only the most recent events
    if (this.events.length > this.maxEvents) {
      this.events = this.events.slice(-this.maxEvents)
    }
  }

  private updateMetrics() {
    this.metrics.lastUpdated = new Date()
  }

  private updateAverageResponseTime() {
    if (this.responseTimes.length > 0) {
      const sum = this.responseTimes.reduce((a, b) => a + b, 0)
      this.metrics.averageResponseTime = sum / this.responseTimes.length
    }
  }

  private updatePeakUsers() {
    if (this.metrics.activeViewers > this.metrics.peakConcurrentUsers) {
      this.metrics.peakConcurrentUsers = this.metrics.activeViewers
    }
  }
}

// Singleton instance
export const presenceMetrics = new PresenceMetricsCollector()

// Rate limiting helper
export class RateLimiter {
  private requests: Map<string, number[]> = new Map()
  private maxRequests: number
  private windowMs: number

  constructor(maxRequests: number = 100, windowMs: number = 60000) {
    this.maxRequests = maxRequests
    this.windowMs = windowMs
  }

  // Check if request is allowed
  isAllowed(identifier: string): boolean {
    const now = Date.now()
    const requests = this.requests.get(identifier) || []
    
    // Remove old requests outside the window
    const validRequests = requests.filter(time => now - time < this.windowMs)
    
    if (validRequests.length >= this.maxRequests) {
      return false
    }
    
    // Add current request
    validRequests.push(now)
    this.requests.set(identifier, validRequests)
    
    return true
  }

  // Get remaining requests for identifier
  getRemainingRequests(identifier: string): number {
    const now = Date.now()
    const requests = this.requests.get(identifier) || []
    const validRequests = requests.filter(time => now - time < this.windowMs)
    
    return Math.max(0, this.maxRequests - validRequests.length)
  }

  // Reset rate limit for identifier
  reset(identifier: string) {
    this.requests.delete(identifier)
  }

  // Clean up old entries
  cleanup() {
    const now = Date.now()
    
    for (const [identifier, requests] of this.requests) {
      const validRequests = requests.filter(time => now - time < this.windowMs)
      
      if (validRequests.length === 0) {
        this.requests.delete(identifier)
      } else {
        this.requests.set(identifier, validRequests)
      }
    }
  }
}

// Create rate limiter instances
export const messageRateLimiter = new RateLimiter(50, 60000) // 50 messages per minute
export const connectionRateLimiter = new RateLimiter(10, 60000) // 10 connections per minute

// Logging helper
export function logPresenceEvent(level: 'info' | 'warn' | 'error', message: string, data?: any) {
  const timestamp = new Date().toISOString()
  const logEntry = {
    timestamp,
    level,
    message,
    data,
    service: 'email-presence'
  }
  
  if (level === 'error') {
    console.error(`[PRESENCE ERROR] ${timestamp}: ${message}`, data)
    presenceMetrics.recordError(message, data?.emailId, data?.agentId)
  } else if (level === 'warn') {
    console.warn(`[PRESENCE WARN] ${timestamp}: ${message}`, data)
  } else {
    console.log(`[PRESENCE INFO] ${timestamp}: ${message}`, data)
  }
  
  // In production, you might want to send this to an external logging service
  // like DataDog, LogRocket, or Sentry
}
