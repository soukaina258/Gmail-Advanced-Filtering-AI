import { type NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { getAgentTokenServer } from "@/lib/agent-token"

// Define the account type to match what the frontend expects
interface Account {
  email: string
  name: string | null
  createdAt: Date
  updatedAt: Date
}

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)

    if (!session || !session.user?.email) {
      console.log("No session or user email found")
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const sessionUserEmail = session.user.email
    // Removed verbose logging

    // Get agent token data to get the agent ID
    const agentTokenData = await getAgentTokenServer()
    
    let accessibleEmailAccounts: Account[] = []

    if (agentTokenData?.agentId) {
      console.log("Agent ID found from token:", agentTokenData.agentId)
      
      // Get email addresses this agent has access to using the agent ID from token
      // Also verify that the agent is still active
      const agent = await prisma.agent.findUnique({
        where: { 
          id: agentTokenData.agentId,
          isActive: true // Verify agent is still active
        },
        include: {
          emailAccess: {
            where: {
              canRead: true,
              emailAddress: {
                isActive: true // Verify email addresses are still active
              }
            },
            select: {
              emailAddress: {
                select: {
                  email: true,
                  name: true
                }
              }
            }
          }
        }
      })

      // Removed verbose logging

      if (agent) {
        // Removed verbose logging
        
        // Extract email addresses from the agent's emailAccess column
        // EXCLUDE the agent's own email
        const accessibleEmails = agent.emailAccess
          .map(access => access.emailAddress)
          .filter(emailAddr => emailAddr.email !== agent.email) // Exclude agent's own email
        
        // Also include the session user email if it's different and not already in the list
        // (but only if it's not the agent's own email)
        if (sessionUserEmail && agent.email && sessionUserEmail !== agent.email && 
            !accessibleEmails.some(addr => addr.email === sessionUserEmail)) {
          // Verify that the session user email is still active
          const sessionEmailRecord = await prisma.emailAddress.findUnique({
            where: { 
              email: sessionUserEmail,
              isActive: true 
            },
            select: { email: true, name: true }
          })
          
          if (sessionEmailRecord) {
            accessibleEmails.push(sessionEmailRecord)
          }
        }

        // Removed verbose logging

        // For each accessible email, create an account object
        accessibleEmailAccounts = accessibleEmails.map(emailAddr => ({
          email: emailAddr.email,
          name: emailAddr.name || null,
          createdAt: new Date(),
          updatedAt: new Date()
        }))

        // Try to get better names from the EmailAddress table if they weren't available
        for (let i = 0; i < accessibleEmailAccounts.length; i++) {
          if (!accessibleEmailAccounts[i].name) {
            const emailAddr = await prisma.emailAddress.findUnique({
              where: { 
                email: accessibleEmailAccounts[i].email,
                isActive: true 
              },
              select: { name: true }
            })
            
            if (emailAddr && emailAddr.name) {
              accessibleEmailAccounts[i].name = emailAddr.name
            }
          }
        }
      } else {
        console.log("Agent not found with provided ID or agent is inactive, showing only user's own account")
        // If agent not found or inactive, only show their own account
        accessibleEmailAccounts = [{
          email: sessionUserEmail,
          name: session.user.name || null,
          createdAt: new Date(),
          updatedAt: new Date()
        }]
      }
    } else {
      console.log("No agent token found, showing only user's own account")
      // If not an agent, only show their own account
      accessibleEmailAccounts = [{
        email: sessionUserEmail,
        name: session.user.name || null,
        createdAt: new Date(),
        updatedAt: new Date()
      }]
    }

    console.log("Final accessible email accounts:", accessibleEmailAccounts)

    return NextResponse.json({
      accounts: accessibleEmailAccounts
    })
  } catch (error) {
    console.error("Account list API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}