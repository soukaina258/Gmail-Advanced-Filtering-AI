import { prisma } from "@/lib/prisma"
import { CategoryWithColor } from "@/lib/types"
import { getDefaultColorForCategory } from "@/lib/category-constants"

/**
 * Get all categories for a user - Server-side implementation
 */
export async function getStoredCategoriesServer(userEmail: string): Promise<CategoryWithColor[]> {
  if (!userEmail) {
    // Return empty array for unauthenticated users
    return []
  }

  try {
    // Ensure the 'Autre' category exists
    const autreCategory = await prisma.category.findFirst({
      where: { 
        userEmail,
        name: "Autre"
      },
    })

    if (!autreCategory) {
      // Create the 'Autre' category if it doesn't exist
      const color = getDefaultColorForCategory("Autre")
      await prisma.category.create({
        data: {
          name: "Autre",
          description: "Emails sans catégorie claire",
          color: color.text,
          bgColor: color.bg,
          borderColor: color.border,
          isDefault: false,
          protected: true,
          userEmail,
          tags: [],
        }
      })
    }

    // Fetch all categories for the user
    const categories = await prisma.category.findMany({
      where: { userEmail },
      orderBy: { name: "asc" },
    })

    // Format categories including their tags
    return categories.map((cat) => ({
      id: cat.id,
      name: cat.name,
      description: cat.description || undefined,
      icon: cat.icon || undefined,
      tags: cat.tags || [],
      color: {
        text: cat.color,
        bg: cat.bgColor,
        border: cat.borderColor,
      },
    }))
  } catch (error) {
    console.error("Error fetching categories from database:", error)
    return []
  }
}

/**
 * Save updated categories for a user - Server-side implementation
 */
export async function saveCategoriesServer(categories: CategoryWithColor[], userEmail: string): Promise<void> {
  if (!userEmail) return

  // Transaction to update all categories
  await prisma.$transaction(async (tx) => {
    // Get existing categories to determine what needs to be created, updated, or deleted
    const existingCategories = await tx.category.findMany({
      where: { userEmail },
      select: { id: true },
    })
    
    const existingIds = new Set(existingCategories.map(c => c.id))
    const updatedIds = new Set(categories.filter(c => c.id).map(c => c.id))
    
    // Categories to delete (existing but not in updated list)
    const idsToDelete = [...existingIds].filter(id => !updatedIds.has(id))
    
    // Delete categories that are no longer present
    if (idsToDelete.length > 0) {
      await tx.category.deleteMany({
        where: {
          id: { in: idsToDelete },
          userEmail,
          protected: false, // Don't delete protected categories
        },
      })
    }
    
    // Update or create each category
    for (const category of categories) {
      if (category.id) {
        // Update existing category
        await tx.category.update({
          where: { id: category.id },
          data: {
            name: category.name,
            description: category.description || null,
            icon: category.icon || null,
            color: category.color.text,
            bgColor: category.color.bg,
            borderColor: category.color.border,
            tags: category.tags || [],
          },
        })
      } else {
        // Create new category
        await tx.category.create({
          data: {
            name: category.name,
            description: category.description || null,
            icon: category.icon || null,
            color: category.color.text,
            bgColor: category.color.bg,
            borderColor: category.color.border,
            isDefault: false,
            protected: false,
            userEmail,
            tags: category.tags || [],
          },
        })
      }
    }
  })
}

/**
 * Add a new category for a user - Server-side implementation
 */
export async function addCategoryServer(
  name: string,
  userEmail: string,
  color?: { text: string; bg: string; border: string },
  description?: string,
  icon?: string,
  tags: string[] = [],
  enableAutoResponse?: boolean,
  enableDraftSuggestion?: boolean,
): Promise<void> {
  if (!userEmail) return

  // Check if a category with this name already exists
  const existingCategory = await prisma.category.findFirst({
    where: {
      userEmail,
      name: { equals: name, mode: 'insensitive' },
    },
  })

  if (existingCategory) {
    throw new Error(`A category named "${name}" already exists`)
  }

  // If no color provided, generate one
  const categoryColor = color || getDefaultColorForCategory(name)

  // Create the new category
  await prisma.category.create({
    data: {
      name,
      description: description || null,
      icon: icon || null,
      color: categoryColor.text,
      bgColor: categoryColor.bg,
      borderColor: categoryColor.border,
      isDefault: false,
      protected: false,
      userEmail,
      tags: tags || [],
      enableAutoResponse: enableAutoResponse || false,
      enableDraftSuggestion: enableDraftSuggestion || false,
    },
  })
}

/**
 * Delete a category and reassign all emails to 'Autre' - Server-side implementation
 */
export async function deleteCategoryServer(categoryName: string, userEmail: string): Promise<void> {
  if (!userEmail) return

  // Check if the category is protected
  const category = await prisma.category.findFirst({
    where: {
      userEmail,
      name: categoryName,
    },
  })

  if (!category) {
    throw new Error(`Category "${categoryName}" not found`)
  }

  if (category.protected) {
    throw new Error(`Cannot delete protected category "${categoryName}"`)
  }

  // Find the 'Autre' category
  const autreCategory = await prisma.category.findFirst({
    where: {
      userEmail,
      name: "Autre",
    },
  })

  if (!autreCategory) {
    throw new Error("Default 'Autre' category not found")
  }

  // Transaction to delete category and reassign emails
  await prisma.$transaction(async (tx) => {
    // Reassign emails to 'Autre' category
    await tx.email.updateMany({
      where: {
        userEmail,
        categoryId: category.id,
      },
      data: {
        categoryId: autreCategory.id,
      },
    })

    // Delete the category
    await tx.category.delete({
      where: {
        id: category.id,
      },
    })
  })
}

/**
 * Get color for a specific category - Server-side implementation
 */
export async function getCategoryColorServer(
  categoryName: string,
  userEmail: string,
): Promise<{ text: string; bg: string; border: string }> {
  if (!userEmail || !categoryName) {
    // Return default color if no category name or user email
    return { text: "text-gray-400", bg: "bg-gray-900/20", border: "border-gray-500" }
  }

  // Find the category
  const category = await prisma.category.findFirst({
    where: {
      userEmail,
      name: categoryName,
    },
    select: {
      color: true,
      bgColor: true,
      borderColor: true,
    },
  })

  if (!category) {
    // Return default color if category not found
    return getDefaultColorForCategory(categoryName)
  }

  return {
    text: category.color,
    bg: category.bgColor,
    border: category.borderColor,
  }
}
