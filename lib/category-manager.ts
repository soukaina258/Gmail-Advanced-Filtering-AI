import {
  PROTECTED_CATEGORIES,
  generateCategoryColors,
  getAvailableColors,
  getDefaultColorForCategory
} from "./category-constants"

export { PROTECTED_CATEGORIES, generateCategoryColors, getAvailableColors }

export interface CategoryWithColor {
  id?: string
  name: string
  description?: string
  icon?: string
  tags: string[]
  color: {
    text: string
    bg: string
    border: string
  }
}

/**
 * Initialize a default 'Other' category for a new user if they have no categories
 * This is now handled by the backend when getting categories
 */
export async function initializeDefaultCategories(userEmail: string): Promise<void> {
  // This is now handled automatically by the backend
  // when getStoredCategories is called
  return
}

/**
 * Get all categories for a user
 */
export async function getStoredCategories(userEmail: string): Promise<CategoryWithColor[]> {
  if (!userEmail) {
    // Return empty array for unauthenticated users
    return []
  }

  // Check if we're in a server-side context
  const isServer = typeof window === 'undefined'

  if (isServer) {
    // Use the server-side implementation
    const { getStoredCategoriesServer } = await import('@/app/actions/category-actions')
    return getStoredCategoriesServer(userEmail)
  } else {
    // In client context, use fetch API
    try {
      const response = await fetch("/api/categories")

      if (!response.ok) {
        throw new Error(`Failed to fetch categories: ${response.statusText}`)
      }

      const data = await response.json()
      return data.categories || []
    } catch (error) {
      console.error("Error fetching categories:", error)
      return []
    }
  }
}

/**
 * Save updated categories for a user
 */
export async function saveCategories(categories: CategoryWithColor[], userEmail: string): Promise<void> {
  if (!userEmail) return

  // Check if we're in a server-side context
  const isServer = typeof window === 'undefined'

  if (isServer) {
    // Use the server-side implementation
    const { saveCategoriesServer } = await import('@/app/actions/category-actions')
    return saveCategoriesServer(categories, userEmail)
  } else {
    try {
      const response = await fetch("/api/categories", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ categories }),
      })

      if (!response.ok) {
        throw new Error(`Failed to save categories: ${response.statusText}`)
      }

      // Dispatch a custom event to notify components that categories have changed
      window.dispatchEvent(new CustomEvent("categories-changed", { detail: categories }))

      console.log(`Saved ${categories.length} categories for user ${userEmail}`)
    } catch (error) {
      console.error("Error saving categories:", error)
      throw error
    }
  }
}

/**
 * Add a new category for a user
 */
export async function addCategory(
  name: string,
  userEmail: string,
  color?: { text: string; bg: string; border: string },
  description?: string,
  icon?: string,
  tags?: string[],
  enableAutoResponse?: boolean,
  enableDraftSuggestion?: boolean,
): Promise<{ message?: string; reprocessing?: any }> {
  if (!userEmail) return

  // Check if we're in a server-side context
  const isServer = typeof window === 'undefined'

  if (isServer) {
    // Use the server-side implementation
    const { addCategoryServer } = await import('@/app/actions/category-actions')
    const result = await addCategoryServer(name, userEmail, color, description, icon, tags, enableAutoResponse, enableDraftSuggestion)
    return { message: `Category "${name}" created successfully!` }
  } else {
    try {
      const response = await fetch("/api/categories/add", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ name, color, description, icon, tags, enableAutoResponse, enableDraftSuggestion }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || `Failed to add category: ${response.statusText}`)
      }

      const data = await response.json()

      // Clear category color cache for this user
      clearCategoryColorCache(userEmail)

      // Dispatch a custom event to notify components that categories have changed
      const updatedCategories = await getStoredCategories(userEmail)
      window.dispatchEvent(new CustomEvent("categories-changed", { detail: updatedCategories }))

      // If reprocessing was triggered, dispatch event with email IDs
      if (data.reprocessing && data.reprocessing.emailIds && data.reprocessing.emailIds.length > 0) {
        console.log(`🔄 Dispatching reprocessing event for ${data.reprocessing.emailIds.length} emails`, data.reprocessing)
        window.dispatchEvent(new CustomEvent("category-reprocessing-started", {
          detail: {
            categoryName: name,
            emailIds: data.reprocessing.emailIds,
            queuedCount: data.reprocessing.queuedCount
          }
        }))
      } else {
        console.log(`ℹ️ No reprocessing needed or no emails to reprocess`, data.reprocessing)
      }

      console.log(`Added new category "${name}" for user ${userEmail}`)
      
      return {
        message: data.message,
        reprocessing: data.reprocessing
      }
    } catch (error) {
      console.error("Error adding category:", error)
      throw error
    }
  }
}

/**
 * Delete a category and reassign all emails to 'Autre'
 */
export async function deleteCategory(categoryName: string, userEmail: string): Promise<void> {
  if (!userEmail) return

  // Check if we're in a server-side context
  const isServer = typeof window === 'undefined'

  if (isServer) {
    // Use the server-side implementation
    const { deleteCategoryServer } = await import('@/app/actions/category-actions')
    return deleteCategoryServer(categoryName, userEmail)
  } else {
    try {
      const response = await fetch("/api/categories/delete", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ categoryName }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || `Failed to delete category: ${response.statusText}`)
      }

      // Clear category color cache for this user
      clearCategoryColorCache(userEmail)

      // Dispatch a custom event to notify components that categories have changed
      const updatedCategories = await getStoredCategories(userEmail)
      window.dispatchEvent(new CustomEvent("categories-changed", { detail: updatedCategories }))

      console.log(`Deleted category "${categoryName}" for user ${userEmail}`)
    } catch (error) {
      console.error("Error deleting category:", error)
      throw error
    }
  }
}

// Client-side cache for category colors
const categoryColorCache = new Map<string, { color: { text: string; bg: string; border: string }, timestamp: number }>()
const CACHE_DURATION = 5 * 60 * 1000 // 5 minutes

// Request deduplication - prevent multiple simultaneous requests for the same category
const pendingRequests = new Map<string, Promise<{ text: string; bg: string; border: string }>>()

/**
 * Get color for a specific category with caching
 */
export async function getCategoryColor(
  categoryName: string,
  userEmail: string,
): Promise<{ text: string; bg: string; border: string }> {
  if (!userEmail || !categoryName) {
    // Return default color if no category name or user email
    return { text: "text-gray-400", bg: "bg-gray-900/20", border: "border-gray-500" }
  }

  // Check if we're in a server-side context
  const isServer = typeof window === 'undefined'

  if (isServer) {
    // Use the server-side implementation
    const { getCategoryColorServer } = await import('@/app/actions/category-actions')
    return getCategoryColorServer(categoryName, userEmail)
  } else {
    // Check cache first
    const cacheKey = `${userEmail}:${categoryName}`
    const cached = categoryColorCache.get(cacheKey)

    if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
      return cached.color
    }

    // Check if there's already a pending request for this category
    const pendingRequest = pendingRequests.get(cacheKey)
    if (pendingRequest) {
      return pendingRequest
    }

    // Create a new request and store it in pending requests
    const requestPromise = (async () => {
      try {
        const response = await fetch(`/api/categories/color?name=${encodeURIComponent(categoryName)}`)

        if (!response.ok) {
          throw new Error(`Failed to get category color: ${response.statusText}`)
        }

        const data = await response.json()
        const color = data.color || getDefaultColorForCategory(categoryName)

        // Cache the result
        categoryColorCache.set(cacheKey, {
          color,
          timestamp: Date.now()
        })

        return color
      } catch (error) {
        console.error("Error getting category color:", error)
        const defaultColor = getDefaultColorForCategory(categoryName)

        // Cache the default color to avoid repeated failed requests
        categoryColorCache.set(cacheKey, {
          color: defaultColor,
          timestamp: Date.now()
        })

        return defaultColor
      } finally {
        // Remove from pending requests when done
        pendingRequests.delete(cacheKey)
      }
    })()

    // Store the promise in pending requests
    pendingRequests.set(cacheKey, requestPromise)

    return requestPromise
  }
}

/**
 * Pre-load category colors in bulk for better performance
 */
export async function preloadCategoryColors(
  categoryNames: string[],
  userEmail: string
): Promise<Record<string, { text: string; bg: string; border: string }>> {
  if (!userEmail || categoryNames.length === 0) return {}

  const results: Record<string, { text: string; bg: string; border: string }> = {}

  // Filter out categories that are already cached
  const uncachedCategories = categoryNames.filter(categoryName => {
    const cacheKey = `${userEmail}:${categoryName}`
    const cached = categoryColorCache.get(cacheKey)

    if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
      results[categoryName] = cached.color
      return false // Already cached
    }
    return true // Needs to be fetched
  })

  if (uncachedCategories.length === 0) {
    return results // All categories were cached
  }

  // Fetch all uncached categories in parallel
  const fetchPromises = uncachedCategories.map(async (categoryName) => {
    try {
      const color = await getCategoryColor(categoryName, userEmail)
      return { categoryName, color }
    } catch (error) {
      console.warn(`Failed to load color for category ${categoryName}:`, error)
      return {
        categoryName,
        color: { text: "text-gray-400", bg: "bg-gray-900/20", border: "border-gray-500" }
      }
    }
  })

  const fetchResults = await Promise.all(fetchPromises)

  // Add fetched results to the results object
  fetchResults.forEach(({ categoryName, color }) => {
    results[categoryName] = color
  })

  return results
}

/**
 * Clear category color cache (useful when categories are updated)
 */
export function clearCategoryColorCache(userEmail?: string) {
  if (userEmail) {
    // Clear cache for specific user
    for (const [key] of categoryColorCache) {
      if (key.startsWith(`${userEmail}:`)) {
        categoryColorCache.delete(key)
        pendingRequests.delete(key) // Also clear pending requests
      }
    }
  } else {
    // Clear entire cache
    categoryColorCache.clear()
    pendingRequests.clear() // Also clear all pending requests
  }
}





/**
 * Migration function to move data from localStorage to database
 * This is now handled by a separate API endpoint
 */
export async function migrateLocalStorageToDatabase(userEmail: string): Promise<void> {
  if (typeof window === "undefined" || !userEmail) return

  try {
    const response = await fetch("/api/migrate-storage", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ userEmail }),
    })

    if (!response.ok) {
      throw new Error(`Failed to migrate localStorage data: ${response.statusText}`)
    }

    console.log(`Successfully migrated localStorage data to database for user ${userEmail}`)

    // Clear localStorage after successful migration
    if (typeof window !== "undefined") {
      const CUSTOM_CATEGORIES_KEY = "gmail-filter-custom-categories"

      localStorage.removeItem(CUSTOM_CATEGORIES_KEY)
    }
  } catch (error) {
    console.error("Error migrating localStorage to database:", error)
  }
}