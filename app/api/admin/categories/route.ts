import { NextRequest, NextResponse } from "next/server"
import { verifyAdminToken } from "@/lib/admin-auth"
import { prisma } from "@/lib/prisma"

export async function GET(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get all categories from all users (for template creation)
    const categories = await prisma.category.findMany({
      select: {
        id: true,
        name: true,
        description: true,
        userEmail: true,
        tags: true,
        enableAutoResponse: true,
        enableDraftSuggestion: true,
        _count: {
          select: {
            emails: true
          }
        }
      },
      orderBy: [
        { name: 'asc' },
        { userEmail: 'asc' }
      ]
    })

    return NextResponse.json({ 
      categories,
      totalCategories: categories.length,
      uniqueNames: [...new Set(categories.map(cat => cat.name))].sort()
    })
  } catch (error) {
    console.error("Error fetching categories:", error)
    return NextResponse.json(
      { error: "Failed to fetch categories" },
      { status: 500 }
    )
  }
}