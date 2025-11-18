import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"

// GET /api/admin/email-addresses/[id]/agents - Get agents assigned to email address
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { id } = await params
    const emailAddressId = id

    // Check if email address exists
    const emailAddress = await prisma.emailAddress.findUnique({
      where: { id: emailAddressId },
      select: {
        id: true,
        email: true,
        name: true
      }
    })

    if (!emailAddress) {
      return NextResponse.json(
        { error: "Email address not found" },
        { status: 404 }
      )
    }

    // Get agents assigned to this email address
    const agentAccess = await prisma.agentEmailAccess.findMany({
      where: { emailAddressId },
      select: {
        id: true,
        canRead: true,
        canWrite: true,
        canManage: true,
        createdAt: true,
        agent: {
          select: {
            id: true,
            username: true,
            name: true,
            email: true,
            isActive: true,
            lastLoginAt: true
          }
        }
      },
      orderBy: { createdAt: "desc" }
    })

    return NextResponse.json({ 
      emailAddress,
      agentAccess 
    })

  } catch (error) {
    console.error("Error fetching email address agents:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// POST /api/admin/email-addresses/[id]/agents - Assign agent to email address
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { id } = await params
    const emailAddressId = id
    const { agentId, canRead = true, canWrite = true, canManage = false } = await req.json()

    if (!agentId) {
      return NextResponse.json(
        { error: "Agent ID is required" },
        { status: 400 }
      )
    }

    // Check if email address exists
    const emailAddress = await prisma.emailAddress.findUnique({
      where: { id: emailAddressId }
    })

    if (!emailAddress) {
      return NextResponse.json(
        { error: "Email address not found" },
        { status: 404 }
      )
    }

    // Check if agent exists
    const agent = await prisma.agent.findUnique({
      where: { id: agentId }
    })

    if (!agent) {
      return NextResponse.json(
        { error: "Agent not found" },
        { status: 404 }
      )
    }

    // Check if assignment already exists
    const existingAccess = await prisma.agentEmailAccess.findUnique({
      where: {
        agentId_emailAddressId: {
          agentId,
          emailAddressId
        }
      }
    })

    if (existingAccess) {
      return NextResponse.json(
        { error: "Agent is already assigned to this email address" },
        { status: 409 }
      )
    }

    // Create the assignment
    const agentAccess = await prisma.agentEmailAccess.create({
      data: {
        agentId,
        emailAddressId,
        canRead,
        canWrite,
        canManage
      },
      select: {
        id: true,
        canRead: true,
        canWrite: true,
        canManage: true,
        createdAt: true,
        agent: {
          select: {
            id: true,
            username: true,
            name: true,
            email: true,
            isActive: true
          }
        }
      }
    })

    console.log(`✅ Assigned agent ${agent.username} to email address ${emailAddress.email}`)

    return NextResponse.json({ agentAccess }, { status: 201 })

  } catch (error) {
    console.error("Error assigning agent to email address:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// PUT /api/admin/email-addresses/[id]/agents - Update agent permissions
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { id } = await params
    const emailAddressId = id
    const { agentId, canRead, canWrite, canManage } = await req.json()

    if (!agentId) {
      return NextResponse.json(
        { error: "Agent ID is required" },
        { status: 400 }
      )
    }

    // Check if assignment exists
    const existingAccess = await prisma.agentEmailAccess.findUnique({
      where: {
        agentId_emailAddressId: {
          agentId,
          emailAddressId
        }
      }
    })

    if (!existingAccess) {
      return NextResponse.json(
        { error: "Agent assignment not found" },
        { status: 404 }
      )
    }

    // Update the assignment
    const updatedAccess = await prisma.agentEmailAccess.update({
      where: {
        agentId_emailAddressId: {
          agentId,
          emailAddressId
        }
      },
      data: {
        ...(canRead !== undefined && { canRead }),
        ...(canWrite !== undefined && { canWrite }),
        ...(canManage !== undefined && { canManage })
      },
      select: {
        id: true,
        canRead: true,
        canWrite: true,
        canManage: true,
        createdAt: true,
        updatedAt: true,
        agent: {
          select: {
            id: true,
            username: true,
            name: true,
            email: true,
            isActive: true
          }
        }
      }
    })

    console.log(`✅ Updated agent permissions for ${updatedAccess.agent.username}`)

    return NextResponse.json({ agentAccess: updatedAccess })

  } catch (error) {
    console.error("Error updating agent permissions:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// DELETE /api/admin/email-addresses/[id]/agents - Remove agent from email address
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { id } = await params
    const emailAddressId = id
    const { searchParams } = new URL(req.url)
    const agentId = searchParams.get('agentId')

    if (!agentId) {
      return NextResponse.json(
        { error: "Agent ID is required" },
        { status: 400 }
      )
    }

    // Check if assignment exists
    const existingAccess = await prisma.agentEmailAccess.findUnique({
      where: {
        agentId_emailAddressId: {
          agentId,
          emailAddressId
        }
      },
      include: {
        agent: {
          select: {
            username: true
          }
        },
        emailAddress: {
          select: {
            email: true
          }
        }
      }
    })

    if (!existingAccess) {
      return NextResponse.json(
        { error: "Agent assignment not found" },
        { status: 404 }
      )
    }

    // Delete the assignment
    await prisma.agentEmailAccess.delete({
      where: {
        agentId_emailAddressId: {
          agentId,
          emailAddressId
        }
      }
    })

    console.log(`✅ Removed agent ${existingAccess.agent.username} from email address ${existingAccess.emailAddress.email}`)

    return NextResponse.json({ 
      message: "Agent removed from email address successfully",
      removedAccess: {
        agentUsername: existingAccess.agent.username,
        emailAddress: existingAccess.emailAddress.email
      }
    })

  } catch (error) {
    console.error("Error removing agent from email address:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
