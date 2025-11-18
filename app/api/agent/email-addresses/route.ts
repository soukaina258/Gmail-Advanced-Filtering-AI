import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAgentToken } from "@/lib/agent-auth"
import { verifyAdminToken } from "@/lib/admin-auth"

// GET /api/agent/email-addresses - Get email addresses accessible to the current agent or all email addresses for admin
export async function GET(req: NextRequest) {
  try {
    // First try agent authentication
    const agentAuth = await verifyAgentToken(req)

    if (agentAuth.success) {
      // Agent authentication successful - return agent-specific email addresses
      const agentId = agentAuth.agent!.id

      // Get email addresses that the agent has access to
      const agentAccess = await prisma.agentEmailAccess.findMany({
        where: {
          agentId,
          canRead: true, // Agent must have at least read access
          emailAddress: {
            isActive: true // Only active email addresses
          }
        },
        select: {
          emailAddress: {
            select: {
              id: true,
              email: true,
              name: true,
              description: true,
              isActive: true
            }
          },
          canRead: true,
          canWrite: true,
          canManage: true
        },
        orderBy: {
          emailAddress: {
            name: "asc"
          }
        }
      })

      // Transform the data to include permissions
      const emailAddresses = agentAccess.map(access => ({
        ...access.emailAddress,
        permissions: {
          canRead: access.canRead,
          canWrite: access.canWrite,
          canManage: access.canManage
        }
      }))

      console.log(`📧 Agent ${agentAuth.agent!.username} has access to ${emailAddresses.length} email addresses`)

      return NextResponse.json({
        emailAddresses,
        agentInfo: {
          id: agentAuth.agent!.id,
          username: agentAuth.agent!.username,
          name: agentAuth.agent!.name
        }
      })
    }

    // Agent auth failed, try admin authentication
    const adminAuth = await verifyAdminToken(req)

    if (adminAuth.success) {
      // Admin authentication successful - return all active email addresses with full permissions
      const emailAddresses = await prisma.emailAddress.findMany({
        where: {
          isActive: true
        },
        select: {
          id: true,
          email: true,
          name: true,
          description: true,
          isActive: true
        },
        orderBy: {
          name: "asc"
        }
      })

      // Transform the data to include full permissions for admin
      const emailAddressesWithPermissions = emailAddresses.map(emailAddress => ({
        ...emailAddress,
        permissions: {
          canRead: true,
          canWrite: true,
          canManage: true
        }
      }))

      console.log(`📧 Admin ${adminAuth.admin!.email} has access to ${emailAddresses.length} email addresses`)

      return NextResponse.json({
        emailAddresses: emailAddressesWithPermissions,
        adminInfo: {
          id: adminAuth.admin!.id,
          email: adminAuth.admin!.email,
          name: adminAuth.admin!.name
        }
      })
    }

    // Both authentications failed
    return NextResponse.json({ error: "Authentication required" }, { status: 401 })

  } catch (error) {
    console.error("Error fetching email addresses:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
