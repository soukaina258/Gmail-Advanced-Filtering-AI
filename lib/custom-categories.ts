export interface CustomCategory {
  id: string
  name: string
  color: string
  bgColor: string
  borderColor: string
  createdAt: string
  description?: string
  icon?: string
}

/**
 * Get all custom categories for a user
 */
export async function getCustomCategories(userEmail: string): Promise<CustomCategory[]> {
  if (!userEmail) return []

  try {
    const response = await fetch("/api/custom-categories")

    if (!response.ok) {
      throw new Error(`Failed to fetch custom categories: ${response.statusText}`)
    }

    const data = await response.json()
    return data.categories || []
  } catch (error) {
    console.error("Error retrieving custom categories:", error)
    return []
  }
}

/**
 * Save a new custom category
 */
export async function saveCustomCategory(
  category: Omit<CustomCategory, "id" | "createdAt">,
  userEmail: string,
): Promise<CustomCategory> {
  if (!userEmail) {
    throw new Error("User email is required")
  }

  try {
    const response = await fetch("/api/custom-categories", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(category),
    })

    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(errorData.error || `Failed to save custom category: ${response.statusText}`)
    }

    const data = await response.json()

    // Dispatch a custom event to notify components (client-side only)
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("storage"))
      window.dispatchEvent(new CustomEvent("categories-changed"))
    }

    return data.category
  } catch (error) {
    console.error("Error saving custom category:", error)
    throw error
  }
}

/**
 * Delete a custom category
 */
export async function deleteCustomCategory(categoryId: string, userEmail: string): Promise<void> {
  if (!userEmail || !categoryId) return

  try {
    const response = await fetch(`/api/custom-categories/${categoryId}`, {
      method: "DELETE",
    })

    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(errorData.error || `Failed to delete custom category: ${response.statusText}`)
    }

    // Dispatch a custom event to notify components (client-side only)
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("storage"))
      window.dispatchEvent(new CustomEvent("categories-changed"))
    }
  } catch (error) {
    console.error("Error deleting custom category:", error)
    throw error
  }
}

/**
 * Update a custom category
 */
export async function updateCustomCategory(
  categoryId: string,
  updates: Partial<Omit<CustomCategory, "id" | "createdAt">>,
  userEmail: string,
): Promise<CustomCategory> {
  if (!userEmail || !categoryId) {
    throw new Error("User email and category ID are required")
  }

  try {
    const response = await fetch(`/api/custom-categories/${categoryId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(updates),
    })

    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(errorData.error || `Failed to update custom category: ${response.statusText}`)
    }

    const data = await response.json()

    // Dispatch a custom event to notify components (client-side only)
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("storage"))
      window.dispatchEvent(new CustomEvent("categories-changed"))
    }

    return data.category
  } catch (error) {
    console.error("Error updating custom category:", error)
    throw error
  }
}

/**
 * Generate a color scheme for a new category
 */
export function generateCategoryColors(baseColor: string): { color: string; bgColor: string; borderColor: string } {
  return {
    color: `text-${baseColor}-400`,
    bgColor: `bg-${baseColor}-900/20`,
    borderColor: `border-${baseColor}-500`,
  }
}

/**
 * Get all available colors for the color picker
 */
export function getAvailableColors(): string[] {
  return [
    "red",
    "orange",
    "amber",
    "yellow",
    "lime",
    "green",
    "emerald",
    "teal",
    "cyan",
    "sky",
    "blue",
    "indigo",
    "violet",
    "purple",
    "fuchsia",
    "pink",
    "rose",
  ]
}

/**
 * Migration function to move custom categories from localStorage to database
 */
export async function migrateCustomCategoriesFromLocalStorage(userEmail: string): Promise<void> {
  if (typeof window === "undefined" || !userEmail) return

  try {
    const CUSTOM_CATEGORIES_KEY = "gmail-filter-custom-categories"
    const stored = localStorage.getItem(CUSTOM_CATEGORIES_KEY)

    if (!stored) return

    const customCategories: CustomCategory[] = JSON.parse(stored)

    const response = await fetch("/api/custom-categories/migrate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ customCategories }),
    })

    if (!response.ok) {
      throw new Error(`Failed to migrate custom categories from localStorage: ${response.statusText}`)
    }

    const data = await response.json()
    console.log(`Migrated ${data.migratedCategories.length} custom categories from localStorage to database`)

    // Clear localStorage
    localStorage.removeItem(CUSTOM_CATEGORIES_KEY)
  } catch (error) {
    console.error("Error migrating custom categories from localStorage:", error)
  }
}
