import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"

// GET /api/admin/email-addresses - Get all email addresses
export async function GET(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const includeAgents = searchParams.get('includeAgents') === 'true'

    const emailAddresses = await prisma.emailAddress.findMany({
      select: {
        id: true,
        email: true,
        name: true,
        description: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        parentId: true,
        parent: {
          select: {
            id: true,
            email: true,
            name: true
          }
        },
        _count: {
          select: {
            agents: true
          }
        },
        ...(includeAgents && {
          agents: {
            select: {
              id: true,
              canRead: true,
              canWrite: true,
              canManage: true,
              agent: {
                select: {
                  id: true,
                  username: true,
                  name: true,
                  isActive: true
                }
              }
            }
          }
        })
      },
      orderBy: { createdAt: "desc" }
    })

    // Get email counts for each email address by matching userEmail
    const emailAddressesWithCounts = await Promise.all(
      emailAddresses.map(async (emailAddress) => {
        const emailCount = await prisma.email.count({
          where: {
            userEmail: emailAddress.email,
            trash: false
          }
        })

        return {
          ...emailAddress,
          _count: {
            ...emailAddress._count,
            emails: emailCount
          }
        }
      })
    )

    return NextResponse.json({ emailAddresses: emailAddressesWithCounts })

  } catch (error) {
    console.error("Error fetching email addresses:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// POST /api/admin/email-addresses - Create new email address
export async function POST(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { email, name, description, isActive = true } = await req.json()

    if (!email || !name) {
      return NextResponse.json(
        { error: "Email and name are required" },
        { status: 400 }
      )
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { error: "Invalid email format" },
        { status: 400 }
      )
    }

    // Check if email address already exists
    const existingEmailAddress = await prisma.emailAddress.findUnique({
      where: { email }
    })

    if (existingEmailAddress) {
      return NextResponse.json(
        { error: "Email address already exists" },
        { status: 409 }
      )
    }

    const emailAddress = await prisma.emailAddress.create({
      data: {
        email,
        name,
        description,
        isActive
      },
      select: {
        id: true,
        email: true,
        name: true,
        description: true,
        isActive: true,
        createdAt: true,
        updatedAt: true
      }
    })

    console.log(`✅ Created email address: ${email}`)

    return NextResponse.json({ emailAddress }, { status: 201 })

  } catch (error) {
    console.error("Error creating email address:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// PUT /api/admin/email-addresses - Update email address
export async function PUT(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { id, email, name, description, isActive } = await req.json()

    if (!id) {
      return NextResponse.json(
        { error: "Email address ID is required" },
        { status: 400 }
      )
    }

    // Check if email address exists
    const existingEmailAddress = await prisma.emailAddress.findUnique({
      where: { id }
    })

    if (!existingEmailAddress) {
      return NextResponse.json(
        { error: "Email address not found" },
        { status: 404 }
      )
    }

    // If email is being changed, check for conflicts
    if (email && email !== existingEmailAddress.email) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      if (!emailRegex.test(email)) {
        return NextResponse.json(
          { error: "Invalid email format" },
          { status: 400 }
        )
      }

      const conflictingEmailAddress = await prisma.emailAddress.findUnique({
        where: { email }
      })

      if (conflictingEmailAddress) {
        return NextResponse.json(
          { error: "Email address already exists" },
          { status: 409 }
        )
      }
    }

    const updatedEmailAddress = await prisma.emailAddress.update({
      where: { id },
      data: {
        ...(email && { email }),
        ...(name && { name }),
        ...(description !== undefined && { description }),
        ...(isActive !== undefined && { isActive })
      },
      select: {
        id: true,
        email: true,
        name: true,
        description: true,
        isActive: true,
        createdAt: true,
        updatedAt: true
      }
    })

    console.log(`✅ Updated email address: ${updatedEmailAddress.email}`)

    return NextResponse.json({ emailAddress: updatedEmailAddress })

  } catch (error) {
    console.error("Error updating email address:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// DELETE /api/admin/email-addresses - Delete email address
export async function DELETE(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id')

    if (!id) {
      return NextResponse.json(
        { error: "Email address ID is required" },
        { status: 400 }
      )
    }

    // Check if email address exists
    const existingEmailAddress = await prisma.emailAddress.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            emails: true,
            agents: true
          }
        }
      }
    })

    if (!existingEmailAddress) {
      return NextResponse.json(
        { error: "Email address not found" },
        { status: 404 }
      )
    }

    // Check if there are associated emails or agents
    if (existingEmailAddress._count?.emails && existingEmailAddress._count.emails > 0) {
      return NextResponse.json(
        { error: "Cannot delete email address with associated emails. Please reassign or delete emails first." },
        { status: 409 }
      )
    }

    // Delete the email address (this will cascade delete agent access records)
    await prisma.emailAddress.delete({
      where: { id }
    })

    console.log(`✅ Deleted email address: ${existingEmailAddress.email}`)

    return NextResponse.json({ 
      message: "Email address deleted successfully",
      deletedEmailAddress: {
        id: existingEmailAddress.id,
        email: existingEmailAddress.email,
        name: existingEmailAddress.name
      }
    })

  } catch (error) {
    console.error("Error deleting email address:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
