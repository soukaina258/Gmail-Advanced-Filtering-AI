import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import type { EmailStatusType } from "@/lib/email-status"
import { verifyAgentToken, hasAgentEmailAccess, getAgentAccessibleEmailAddresses } from "@/lib/agent-auth"
import { trackAgentAction } from "@/lib/agent-tracking"
import { checkWritePermission } from "@/lib/agent-permissions"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

// GET: Fetch email status data
export async function GET(
  req: NextRequest,
  context: Promise<{ params: { emailId: string } }>
) {
  const { params } = await context
  const { emailId } = await params
  const userEmail = req.nextUrl.searchParams.get("userEmail") || ""

  try {
    // Check authentication and permissions
    const agentAuth = await verifyAgentToken(req)
    const session = await getServerSession(authOptions)

    if (!agentAuth.success && !session?.user?.email) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      )
    }

    const email = await prisma.email.findUnique({
      where: { id: emailId }
    })

    if (!email) {
      return NextResponse.json(
        { error: "Email not found" },
        { status: 404 }
      )
    }

    // Check agent access permissions
    if (agentAuth.success) {
      // Get all accessible email addresses for this agent
      const accessibleEmailAddresses = await getAgentAccessibleEmailAddresses(
        agentAuth.agent!.id,
        'canRead'
      )

      // Check if the email's userEmail is in the accessible addresses
      const hasAccess = accessibleEmailAddresses.includes(email.userEmail)

      if (!hasAccess) {
        console.log(`🚫 Agent ${agentAuth.agent!.id} denied access to email status ${emailId} from ${email.userEmail}`)
        console.log(`📧 Agent accessible emails:`, accessibleEmailAddresses)
        return NextResponse.json(
          { error: "Access denied: You don't have permission to view this email" },
          { status: 403 }
        )
      }
    } else {
      // For regular users, they can only access their own emails
      if (session!.user!.email !== email.userEmail) {
        return NextResponse.json(
          { error: "Access denied: You can only access your own emails" },
          { status: 403 }
        )
      }
    }


    // Return status data in the format expected by the client
    return NextResponse.json({
      isHandled: email.isHandled,
      reason: email.reason || undefined,
      handledAt: email.handledAt?.toISOString(),
      status: (email.status as EmailStatusType) || "à traiter",
    })
  } catch (error) {
    console.error("Error fetching email status data:", error)
    return NextResponse.json(
      { error: "Failed to fetch email status data" },
      { status: 500 }
    )
  }
}



// PUT: Update email status data
export async function PUT(
    req: NextRequest,
    context: Promise<{ params: { emailId: string } }>
  ) {
    const { params } = await context
    const { emailId } = await params
    const userEmail = req.nextUrl.searchParams.get("userEmail") || ""

    try {
        const { isHandled, reason, handledAt, status } = await req.json()

        // First get the email to check which email address it belongs to
        const email = await prisma.email.findUnique({
          where: { id: emailId },
          select: { userEmail: true }
        })

        if (!email) {
          return NextResponse.json(
            { error: "Email not found" },
            { status: 404 }
          )
        }

        // Check write permissions for the email address
        const agentAuth = await verifyAgentToken(req)
        const session = await getServerSession(authOptions)
        
        if (agentAuth.success) {
          // Get all accessible email addresses for this agent
          const accessibleEmailAddresses = await getAgentAccessibleEmailAddresses(
            agentAuth.agent!.id,
            'canWrite'
          )

          // Check if the email's userEmail is in the accessible addresses
          const hasAccess = accessibleEmailAddresses.includes(email.userEmail)

          if (!hasAccess) {
            console.log(`🚫 Agent ${agentAuth.agent!.id} denied write access to email status ${emailId} from ${email.userEmail}`)
            console.log(`📧 Agent accessible emails:`, accessibleEmailAddresses)
            return NextResponse.json(
              { error: "Access denied: You don't have permission to update this email" },
              { status: 403 }
            )
          }
        } else if (session?.user?.email) {
          // For regular users, they can only access their own emails
          if (session.user.email !== email.userEmail) {
            return NextResponse.json(
              { error: "Access denied: You can only update your own emails" },
              { status: 403 }
            )
          }
        } else {
          return NextResponse.json(
            { error: "Authentication required" },
            { status: 401 }
          )
        }

        // agentAuth already checked above

        const updatedEmail = await prisma.email.update({
          where: { id: emailId },
          data: {
            isHandled: isHandled ?? true,
            reason: reason,
            handledAt: handledAt ? new Date(handledAt) : new Date(),
            status: status || null,
          },
        })

        // Track agent action if this was performed by an agent
        if (agentAuth.success && agentAuth.agent) {
          await trackAgentAction({
            emailId,
            agentId: agentAuth.agent.id,
            action: 'STATUS_CHANGED',
            details: {
              status,
              isHandled,
              reason
            }
          })
        }

        return NextResponse.json({
          isHandled: updatedEmail.isHandled,
          reason: updatedEmail.reason || undefined,
          handledAt: updatedEmail.handledAt?.toISOString(),
          status: updatedEmail.status as EmailStatusType,
        })
  
    } catch (error) {
      console.error("Error updating email status data:", error)
      return NextResponse.json(
        { error: "Failed to update email status data" },
        { status: 500 }
      )
    }
  }