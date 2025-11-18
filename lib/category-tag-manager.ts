import { DEFAULT_AUTRE_TAGS } from "./category-tag-constants"

export interface CategoryWithTags {
  id?: string
  name: string
  tags: string[]
}

/**
 * Initialize default tags for categories
 */
export async function initializeDefaultCategoryTags(userEmail: string): Promise<void> {
  if (!userEmail) return

  try {
    const response = await fetch("/api/categories/tags/initialize", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to initialize default category tags: ${response.statusText}`)
    }

    const data = await response.json()
    console.log(`Initialized default tags for ${data.initializedCategories.length} categories for user ${userEmail}`)
  } catch (error) {
    console.error("Error initializing default category tags:", error)
  }
}

/**
 * Get tags for a specific category
 */
export async function getCategoryTags(categoryName: string, userEmail: string): Promise<string[]> {
  if (!userEmail) {
    return categoryName === 'Autre' ? DEFAULT_AUTRE_TAGS : []
  }

  try {
    const response = await fetch(`/api/categories/tags?category=${encodeURIComponent(categoryName)}`)

    if (!response.ok) {
      throw new Error(`Failed to get category tags: ${response.statusText}`)
    }

    const data = await response.json()
    return data.tags || []
  } catch (error) {
    console.error(`Error getting tags for category "${categoryName}":`, error)
    return categoryName === 'Autre' ? DEFAULT_AUTRE_TAGS : []
  }
}

/**
 * Save tags for a specific category
 */
export async function saveCategoryTags(categoryName: string, tags: string[], userEmail: string): Promise<void> {
  if (!userEmail) return

  try {
    const response = await fetch("/api/categories/tags", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ categoryName, tags }),
    })

    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(errorData.error || `Failed to save category tags: ${response.statusText}`)
    }

    // Dispatch a custom event to notify components (client-side only)
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("category-tags-changed", {
          detail: { category: categoryName, tags },
        }),
      )
    }

    console.log(`Saved ${tags.length} tags for category "${categoryName}" for user ${userEmail}`)
  } catch (error) {
    console.error("Error saving category tags:", error)
    throw error
  }
}

/**
 * Get all categories with their tags
 */
export async function getAllCategoryTags(userEmail: string): Promise<Record<string, string[]>> {
  if (!userEmail) {
    return { 'Autre': DEFAULT_AUTRE_TAGS }
  }

  try {
    const response = await fetch("/api/categories/tags/all")

    if (!response.ok) {
      throw new Error(`Failed to get all category tags: ${response.statusText}`)
    }

    const data = await response.json()
    return data.categoryTags || {}
  } catch (error) {
    console.error("Error getting all category tags:", error)
    return { 'Autre': DEFAULT_AUTRE_TAGS }
  }
}

/**
 * Clear tags for a specific category
 */
export async function clearCategoryTags(categoryName: string, userEmail: string): Promise<void> {
  if (!userEmail) return

  try {
    const response = await fetch("/api/categories/tags/clear", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ categoryName }),
    })

    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(errorData.error || `Failed to clear category tags: ${response.statusText}`)
    }

    // Dispatch a custom event to notify components (client-side only)
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("category-tags-changed", {
          detail: { category: categoryName, tags: [] },
        }),
      )
    }

    console.log(`Cleared tags for category "${categoryName}" for user ${userEmail}`)
  } catch (error) {
    console.error("Error clearing category tags:", error)
    throw error
  }
}



/**
 * Add tags to a category
 */
export async function addCategoryTags(categoryName: string, newTags: string[], userEmail: string): Promise<void> {
  if (!userEmail) return

  try {
    const response = await fetch("/api/categories/tags/add", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ categoryName, tags: newTags }),
    })

    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(errorData.error || `Failed to add category tags: ${response.statusText}`)
    }

    const data = await response.json()

    // Dispatch a custom event to notify components (client-side only)
    if (typeof window !== "undefined" && data.updatedTags) {
      window.dispatchEvent(
        new CustomEvent("category-tags-changed", {
          detail: { category: categoryName, tags: data.updatedTags },
        }),
      )
    }

    console.log(`Added ${newTags.length} tags to category "${categoryName}" for user ${userEmail}`)
  } catch (error) {
    console.error("Error adding category tags:", error)
    throw error
  }
}

/**
 * Remove tags from a category
 */
export async function removeCategoryTags(
  categoryName: string,
  tagsToRemove: string[],
  userEmail: string,
): Promise<void> {
  if (!userEmail) return

  try {
    const response = await fetch("/api/categories/tags/remove", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ categoryName, tags: tagsToRemove }),
    })

    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(errorData.error || `Failed to remove category tags: ${response.statusText}`)
    }

    const data = await response.json()

    // Dispatch a custom event to notify components (client-side only)
    if (typeof window !== "undefined" && data.updatedTags) {
      window.dispatchEvent(
        new CustomEvent("category-tags-changed", {
          detail: { category: categoryName, tags: data.updatedTags },
        }),
      )
    }

    console.log(`Removed ${tagsToRemove.length} tags from category "${categoryName}" for user ${userEmail}`)
  } catch (error) {
    console.error("Error removing category tags:", error)
    throw error
  }
}

/**
 * Migration function to move tags from localStorage to database
 */
export async function migrateTagsFromLocalStorage(userEmail: string): Promise<void> {
  if (typeof window === "undefined" || !userEmail) return

  try {
    // Collect tags from localStorage
    const localStorageTags: Record<string, string[]> = {}
    const normalizedEmail = userEmail.replace(/[^a-zA-Z0-9]/g, "_").toLowerCase()

    // Get all categories for the user
    const response = await fetch("/api/categories")
    if (!response.ok) {
      throw new Error(`Failed to fetch categories: ${response.statusText}`)
    }
    const data = await response.json()
    const categories = data.categories || []

    // For each category, check if there are tags in localStorage
    for (const category of categories) {
      const storageKey = `gmail-filter-category-tags_${normalizedEmail}_${category.name}`
      const storedTags = localStorage.getItem(storageKey)

      if (storedTags) {
        try {
          const tags = JSON.parse(storedTags) as string[]
          localStorageTags[category.name] = tags
        } catch (e) {
          console.error(`Error parsing stored tags for category "${category.name}":`, e)
        }
      }
    }

    // If we found any tags in localStorage, send them to the server
    if (Object.keys(localStorageTags).length > 0) {
      const migrateResponse = await fetch("/api/categories/tags/migrate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ localStorageTags }),
      })

      if (!migrateResponse.ok) {
        throw new Error(`Failed to migrate tags from localStorage: ${migrateResponse.statusText}`)
      }

      const migrateData = await migrateResponse.json()
      console.log(
        `Successfully migrated tags for ${migrateData.migratedCategories.length} categories from localStorage to database`,
      )

      // Remove from localStorage
      for (const categoryName of migrateData.migratedCategories) {
        const storageKey = `gmail-filter-category-tags_${normalizedEmail}_${categoryName}`
        localStorage.removeItem(storageKey)
      }
    }
  } catch (error) {
    console.error("Error migrating tags from localStorage to database:", error)
  }
}
