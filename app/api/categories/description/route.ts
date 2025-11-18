import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

// PATCH /api/categories/description - Update only the description of a category
export async function PATCH(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { categoryId, description } = await req.json()

  if (!categoryId || !description) {
    return NextResponse.json({ error: "Missing category ID or description" }, { status: 400 })
  }

  try {
    const updatedCategory = await prisma.category.update({
      where: { id: categoryId },
      data: { description },
    })

    return NextResponse.json(updatedCategory, { status: 200 })
  } catch (error) {
    console.error("Error updating category description:", error)
    return NextResponse.json({ error: "Failed to update description" }, { status: 500 })
  }
}