import type { EmailCategory } from "./types"

/**
 * Get all email categories for a user
 */
export async function getAllEmailCategories(userEmail: string): Promise<Record<string, EmailCategory>> {
  if (!userEmail) return {}

  try {
    const response = await fetch("/api/email-categories")

    if (!response.ok) {
      throw new Error(`Failed to fetch email categories: ${response.statusText}`)
    }

    const data = await response.json()
    return data.emailCategories || {}
  } catch (error) {
    console.error("Error retrieving email categories:", error)
    return {}
  }
}

/**
 * Save a category for an email
 */
export async function saveEmailCategory(
  emailId: string,
  categoryName: EmailCategory,
  userEmail: string,
): Promise<void> {
  if (!userEmail || !emailId) return

  try {
    const response = await fetch("/api/email-categories", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ emailId, categoryName }),
    })

    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(errorData.error || `Failed to save email category: ${response.statusText}`)
    }

    // Dispatch a custom event to notify components (client-side only)
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("email-category-changed", {
          detail: { emailId, category: categoryName },
        }),
      )
    }

    console.log(`Saved category "${categoryName}" for email ${emailId} for user ${userEmail}`)
  } catch (error) {
    console.error("Error saving email category:", error)
    throw error
  }
}

/**
 * Get category for an email
 */
export async function getEmailCategory(emailId: string, userEmail: string): Promise<EmailCategory | null> {
  if (!userEmail || !emailId) return null

  try {
    const response = await fetch(`/api/email-categories/email?id=${encodeURIComponent(emailId)}`)

    if (!response.ok) {
      throw new Error(`Failed to get email category: ${response.statusText}`)
    }

    const data = await response.json()
    return data.category as EmailCategory
  } catch (error) {
    console.error("Error retrieving email category:", error)
    return null
  }
}

/**
 * Delete category for an email (set to null)
 */
export async function deleteEmailCategory(emailId: string, userEmail: string): Promise<void> {
  if (!userEmail || !emailId) return

  try {
    const response = await fetch("/api/email-categories/email", {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ emailId }),
    })

    if (!response.ok) {
      throw new Error(`Failed to delete email category: ${response.statusText}`)
    }

    // Dispatch a custom event to notify components (client-side only)
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("email-category-changed", {
          detail: { emailId, category: null },
        }),
      )
    }

    console.log(`Deleted category for email ${emailId} for user ${userEmail}`)
  } catch (error) {
    console.error("Error deleting email category:", error)
    throw error
  }
}

/**
 * Get all emails with a specific category
 */
export async function getEmailsByCategory(categoryName: EmailCategory, userEmail: string): Promise<string[]> {
  if (!userEmail) return []

  try {
    const response = await fetch(`/api/email-categories/by-category?name=${encodeURIComponent(categoryName)}`)

    if (!response.ok) {
      throw new Error(`Failed to get emails by category: ${response.statusText}`)
    }

    const data = await response.json()
    return data.emailIds || []
  } catch (error) {
    console.error("Error retrieving emails by category:", error)
    return []
  }
}

/**
 * Clear all email categories for a user
 */
export async function clearAllEmailCategories(userEmail: string): Promise<void> {
  if (!userEmail) return

  try {
    const response = await fetch("/api/email-categories/clear", {
      method: "POST",
    })

    if (!response.ok) {
      throw new Error(`Failed to clear email categories: ${response.statusText}`)
    }

    // Dispatch a custom event to notify components (client-side only)
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("email-categories-cleared"))
    }

    console.log(`Cleared all email categories for user ${userEmail}`)
  } catch (error) {
    console.error("Error clearing email categories:", error)
    throw error
  }
}

/**
 * Set default category for emails without a category
 */
export async function setDefaultCategoryForUncategorized(
  userEmail: string,
  defaultCategory: EmailCategory = "Autre",
): Promise<void> {
  if (!userEmail) return

  try {
    const response = await fetch("/api/email-categories/default", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ defaultCategory }),
    })

    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(errorData.error || `Failed to set default category: ${response.statusText}`)
    }

    console.log(`Set default category "${defaultCategory}" for uncategorized emails for user ${userEmail}`)
  } catch (error) {
    console.error("Error setting default category for uncategorized emails:", error)
    throw error
  }
}

/**
 * Count emails by category
 */
export async function countEmailsByCategory(userEmail: string): Promise<Record<string, number>> {
  if (!userEmail) return {}

  try {
    const response = await fetch("/api/email-categories/count")

    if (!response.ok) {
      throw new Error(`Failed to count emails by category: ${response.statusText}`)
    }

    const data = await response.json()
    return data.counts || {}
  } catch (error) {
    console.error("Error counting emails by category:", error)
    return {}
  }
}

/**
 * Migration function to move email categories from localStorage to database
 */
export async function migrateEmailCategoriesFromLocalStorage(userEmail: string): Promise<void> {
  if (typeof window === "undefined" || !userEmail) return

  try {
    // Get email categories from localStorage
    const normalizedEmail = userEmail.replace(/[^a-zA-Z0-9]/g, "_").toLowerCase()
    const storageKey = `gmail-filter-email-categories_${normalizedEmail}`
    const stored = localStorage.getItem(storageKey)

    if (!stored) return

    const emailCategories: Record<string, EmailCategory> = JSON.parse(stored)

    const response = await fetch("/api/email-categories/migrate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ emailCategories }),
    })

    if (!response.ok) {
      throw new Error(`Failed to migrate email categories from localStorage: ${response.statusText}`)
    }

    const data = await response.json()
    console.log(`Migrated ${data.migratedCount} email categories from localStorage to database`)

    // Clear localStorage
    localStorage.removeItem(storageKey)
  } catch (error) {
    console.error("Error migrating email categories from localStorage:", error)
  }
}
