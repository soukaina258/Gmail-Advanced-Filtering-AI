import { NextRequest } from 'next/server'
import { verify } from 'jsonwebtoken'
import { dbPresenceStore } from '@/lib/presence-store-db'
import { prisma } from '@/lib/prisma'
import { getAgentAccessibleEmailAddresses } from '@/lib/agent-auth'

// Helper function to generate initials from name
function generateInitials(name: string): string {
  return name
    .split(' ')
    .map(word => word.charAt(0).toUpperCase())
    .join('')
    .substring(0, 2)
}

// Helper function to get agent token from cookies
function getAgentToken(req: NextRequest): string | null {
  const cookieHeader = req.headers.get('cookie')
  if (!cookieHeader) return null
  
  const cookies = cookieHeader.split(';')
  const agentTokenCookie = cookies.find(cookie => 
    cookie.trim().startsWith('agent-token=')
  )
  
  return agentTokenCookie ? agentTokenCookie.split('=')[1] : null
}

// Helper function to authenticate agent from token
async function authenticateAgent(token: string): Promise<{ agentId: string; initials: string; name: string } | null> {
  try {
    const decoded = verify(token, process.env.NEXTAUTH_SECRET!) as any
    
    if (!decoded.agentId) return null
    
    // Fetch agent details from database
    const agent = await prisma.agent.findUnique({
      where: { id: decoded.agentId },
      select: { id: true, name: true, initials: true, isActive: true }
    })

    if (!agent || !agent.isActive) return null

    return {
      agentId: agent.id,
      initials: agent.initials || generateInitials(agent.name),
      name: agent.name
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

// GET /api/presence/[emailId] - Get current viewers for an email (with heartbeat)
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ emailId: string }> }
) {
  try {
    const { emailId } = await params

    // Get agent token for heartbeat
    const token = getAgentToken(req)
    if (token) {
      const agentInfo = await authenticateAgent(token)
      if (agentInfo) {
        // Update heartbeat for this viewer
        await dbPresenceStore.updateHeartbeat(emailId, agentInfo.agentId)
      }
    }

    // Only cleanup very occasionally to reduce server load
    const shouldCleanup = Math.random() < 0.02 // 2% chance (reduced from 10%)
    if (shouldCleanup) {
      await dbPresenceStore.cleanup()
    }

    const viewers = await dbPresenceStore.getViewers(emailId)

    return new Response(JSON.stringify({
      viewers,
      viewerCount: viewers.length
    }), {
      headers: { 'Content-Type': 'application/json' }
    })
  } catch (error) {
    console.error('Error getting email presence:', error)
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    })
  }
}

// POST /api/presence/[emailId] - Start viewing an email
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ emailId: string }> }
) {
  try {
    const { emailId } = await params
    
    // Get agent token
    const token = getAgentToken(req)
    if (!token) {
      return new Response(JSON.stringify({ error: 'Authentication required' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      })
    }

    // Authenticate agent
    const agentInfo = await authenticateAgent(token)
    if (!agentInfo) {
      return new Response(JSON.stringify({ error: 'Invalid authentication' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      })
    }

    // Add viewer to presence store
    await dbPresenceStore.addViewer(emailId, agentInfo.agentId, agentInfo.name, agentInfo.initials)

    // Get updated viewers
    const viewers = await dbPresenceStore.getViewers(emailId)

    return new Response(JSON.stringify({
      success: true,
      viewers,
      viewerCount: viewers.length
    }), {
      headers: { 'Content-Type': 'application/json' }
    })
  } catch (error) {
    console.error('Error starting email viewing:', error)
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    })
  }
}

// DELETE /api/presence/[emailId] - Stop viewing an email
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ emailId: string }> }
) {
  try {
    const { emailId } = await params
    
    // Get agent token
    const token = getAgentToken(req)
    if (!token) {
      return new Response(JSON.stringify({ error: 'Authentication required' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      })
    }

    // Authenticate agent
    const agentInfo = await authenticateAgent(token)
    if (!agentInfo) {
      return new Response(JSON.stringify({ error: 'Invalid authentication' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      })
    }

    // Remove viewer from presence store
    await dbPresenceStore.removeViewer(emailId, agentInfo.agentId)

    // Get updated viewers
    const viewers = await dbPresenceStore.getViewers(emailId)

    return new Response(JSON.stringify({
      success: true,
      viewers,
      viewerCount: viewers.length
    }), {
      headers: { 'Content-Type': 'application/json' }
    })
  } catch (error) {
    console.error('Error stopping email viewing:', error)
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    })
  }
}