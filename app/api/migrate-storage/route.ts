import { type NextRequest, NextResponse } from "next/server"
import { PrismaClient } from "@/lib/generated/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

const prisma = new PrismaClient()

// POST /api/migrate-storage - Migrate data from localStorage to database
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email
    const { localStorageData } = await req.json()

    // This endpoint would handle the migration of data from localStorage to the database
    // Since localStorage is client-side only, we need to receive the data from the client

    if (localStorageData) {
      // Process custom categories
      if (localStorageData.customCategories) {
        for (const cat of localStorageData.customCategories) {
          // Check if category already exists
          const existingCategory = await prisma.category.findFirst({
            where: {
              name: { equals: cat.name, mode: "insensitive" },
              userEmail,
            },
          })

          if (!existingCategory) {
            await prisma.category.create({
              data: {
                name: cat.name,
                color: cat.color,
                bgColor: cat.bgColor,
                borderColor: cat.borderColor,
                isDefault: false,
                protected: false,
                tags: [],
                userEmail,
                createdAt: new Date(cat.createdAt),
              },
            })
          }
        }
      }

      // Process trash items
      if (localStorageData.trashItems) {
        for (const item of localStorageData.trashItems) {
          // Calculate when it was moved to trash based on expiry time
          const expiryDate = new Date(item.expiresAt)
          const handledAt = new Date(expiryDate)
          handledAt.setHours(handledAt.getHours() - 48) // TRASH_EXPIRY_HOURS

          await prisma.email.updateMany({
            where: {
              id: item.emailId,
              userEmail,
            },
            data: {
              trash: true,
              handledAt: handledAt,
              status: "Trash",
            },
          })
        }
      }
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error migrating localStorage data:", error)
    return NextResponse.json({ error: "Failed to migrate localStorage data" }, { status: 500 })
  }
}
