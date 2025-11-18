import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAgentToken } from "@/lib/agent-auth"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

// GET /api/reply-templates - Get active reply templates for agents (read-only)
export async function GET(req: NextRequest) {
  try {
    // Try agent authentication first
    const agentAuth = await verifyAgentToken(req)
    let isAuthenticated = false
    
    if (agentAuth.success) {
      isAuthenticated = true
    } else {
      // Fallback to regular user session
      const session = await getServerSession(authOptions)
      if (session?.user?.email) {
        isAuthenticated = true
      }
    }

    if (!isAuthenticated) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const category = searchParams.get('category')
    const tags = searchParams.get('tags')?.split(',').filter(Boolean)

    const where: any = {
      isActive: true
    }

    if (category) {
      where.category = category
    }

    if (tags && tags.length > 0) {
      where.tags = {
        hasSome: tags
      }
    }

    const templates = await prisma.replyTemplate.findMany({
      where,
      select: {
        id: true,
        title: true,
        content: true,
        category: true,
        contextGuidelines: true,
        priority: true,
        tags: true,
        createdAt: true,
        updatedAt: true,
        admin: {
          select: {
            name: true
          }
        }
      },
      orderBy: [
        { priority: 'desc' },
        { createdAt: 'desc' }
      ]
    })

    // Get unique categories for filtering
    const categories = await prisma.replyTemplate.findMany({
      where: { isActive: true },
      select: { category: true },
      distinct: ['category']
    })

    const uniqueCategories = categories
      .map(t => t.category)
      .filter(Boolean)
      .sort()

    // Get unique tags for filtering
    const allTags = await prisma.replyTemplate.findMany({
      where: { isActive: true },
      select: { tags: true }
    })

    const uniqueTags = Array.from(
      new Set(allTags.flatMap(t => t.tags))
    ).sort()

    return NextResponse.json({
      templates,
      categories: uniqueCategories,
      tags: uniqueTags
    })

  } catch (error) {
    console.error("Get reply templates error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
