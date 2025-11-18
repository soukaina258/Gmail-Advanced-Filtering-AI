import { NextRequest, NextResponse } from "next/server"
import { verifyAdminToken } from "@/lib/admin-auth"
import { prisma } from "@/lib/prisma"
import { AutoResponseTone } from "@/lib/generated/prisma"

export async function GET(req: NextRequest) {
  try {
    const adminUser = await verifyAdminToken(req)
    if (!adminUser.success) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const templates = await prisma.autoResponseTemplate.findMany({
      where: {
        adminId: adminUser.admin!.id, // Non-null assertion since we've verified adminUser.success
      },
      include: {
        _count: {
          select: {
            rules: true,
            logs: true,
          },
        },
      },
      orderBy: [
        { priority: 'desc' },
        { createdAt: 'desc' },
      ],
    })

    return NextResponse.json({ templates })
  } catch (error) {
    console.error("Error fetching auto-response templates:", error)
    return NextResponse.json(
      { error: "Failed to fetch auto-response templates" },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const adminUser = await verifyAdminToken(req)
    if (!adminUser.success) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await req.json()
    const {
      title,
      content,
      tone = "PROFESSIONAL",
      language = "en",
      category,
      placeholders = [],
      isActive = true,
      priority = 0,
    } = body

    // Validate required fields
    if (!title || !content) {
      return NextResponse.json(
        { error: "Title and content are required" },
        { status: 400 }
      )
    }

    // Validate tone
    if (!Object.values(AutoResponseTone).includes(tone)) {
      return NextResponse.json(
        { error: "Invalid tone value" },
        { status: 400 }
      )
    }

    const template = await prisma.autoResponseTemplate.create({
      data: {
        title,
        content,
        tone,
        language,
        category,
        placeholders,
        isActive,
        priority,
        admin: {
          connect: {
            id: adminUser.admin!.id
          }
        },
      },
    })

    return NextResponse.json({ template })
  } catch (error) {
    console.error("Error creating auto-response template:", error)
    return NextResponse.json(
      { error: "Failed to create auto-response template" },
      { status: 500 }
    )
  }
}