import { type NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { PROTECTED_CATEGORIES, getDefaultColorForCategory, DEFAULT_AUTRE_DESCRIPTION } from "@/lib/category-constants"
import { prisma } from "@/lib/prisma"

// GET /api/categories - Get all categories for a user
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email

    // Ensure user has at least the 'Autre' category
    await ensureOtherCategory(userEmail)

    // Fetch all categories for the current user
    const categories = await prisma.category.findMany({
      where: { userEmail },
      orderBy: { name: "asc" },
    })

    // Format categories including their tags and description
    const formattedCategories = categories.map((cat) => ({
      id: cat.id,
      name: cat.name,
      description: cat.description || undefined,
      icon: cat.icon || undefined,
      tags: cat.tags || [], // Make sure tags are included
      color: {
        text: cat.color,
        bg: cat.bgColor,
        border: cat.borderColor,
      },
    }))

    return NextResponse.json({ categories: formattedCategories }, { status: 200 })
  } catch (error) {
    console.error("Error fetching categories:", error)
    return NextResponse.json({ error: "Failed to fetch categories" }, { status: 500 })
  }
}

// POST /api/categories - Create or update categories (including tags)
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email
    const { categories } = await req.json()

    if (!Array.isArray(categories)) {
      return NextResponse.json({ error: "Invalid categories data" }, { status: 400 })
    }

    // Ensure user exists
    await prisma.user.upsert({
      where: { email: userEmail },
      update: {},
      create: { email: userEmail },
    })

    // Process each category
    for (const cat of categories) {
      if (cat.id) {
        // Update existing category (including tags)
        await prisma.category.update({
          where: { id: cat.id },
          data: {
            name: cat.name,
            description: cat.description,
            icon: cat.icon,
            color: cat.color.text,
            bgColor: cat.color.bg,
            borderColor: cat.color.border,
            tags: cat.tags || [], // Update tags if provided
          },
        })
      } else {
        // Create new category (with empty tags by default)
        await prisma.category.create({
          data: {
            name: cat.name,
            description: cat.description,
            icon: cat.icon,
            color: cat.color.text,
            bgColor: cat.color.bg,
            borderColor: cat.color.border,
            isDefault: false,
            protected: false,
            tags: cat.tags || [], // Allow setting tags on creation
            userEmail,
          },
        })
      }
    }

    return NextResponse.json({ success: true }, { status: 200 })
  } catch (error) {
    console.error("Error saving categories:", error)
    return NextResponse.json({ error: "Failed to save categories" }, { status: 500 })
  }
}

// Ensure the user has at least the 'Autre' category
async function ensureOtherCategory(userEmail: string): Promise<void> {
  const otherCategory = await prisma.category.findFirst({
    where: { 
      userEmail,
      name: "Autre"
    },
  })

  if (otherCategory) return

  // Create just the 'Autre' category
  const color = getDefaultColorForCategory("Autre")
  
  await prisma.category.create({
    data: {
      name: "Autre",
      description: DEFAULT_AUTRE_DESCRIPTION,
      color: color.text,
      bgColor: color.bg,
      borderColor: color.border,
      isDefault: false,
      protected: true,
      userEmail,
      tags: [],
    }
  })

  console.log(`Initialized 'Autre' category for user ${userEmail}`)
}