export interface TrashItem {
  emailId: string
  trashedAt: string
  expiresAt: string
}

const TRASH_ITEMS_KEY = "gmail-filter-trash-items"

export function getTrashItems(): Record<string, TrashItem> {
  if (typeof window === "undefined") return {}

  try {
    const stored = localStorage.getItem(TRASH_ITEMS_KEY)
    return stored ? JSON.parse(stored) : {}
  } catch (error) {
    console.error("Error retrieving trash items:", error)
    return {}
  }
}

export function addToTrash(emailId: string): TrashItem {
  const trashItems = getTrashItems()

  const now = new Date()
  const expiresAt = new Date(now.getTime() + 48 * 60 * 60 * 1000) // 48 hours later

  const trashItem: TrashItem = {
    emailId,
    trashedAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
  }

  trashItems[emailId] = trashItem

  if (typeof window !== "undefined") {
    localStorage.setItem(TRASH_ITEMS_KEY, JSON.stringify(trashItems))
    // Dispatch a storage event so other tabs can update
    window.dispatchEvent(new Event("storage"))
  }

  return trashItem
}

export function removeFromTrash(emailId: string): void {
  const trashItems = getTrashItems()

  if (trashItems[emailId]) {
    delete trashItems[emailId]

    if (typeof window !== "undefined") {
      localStorage.setItem(TRASH_ITEMS_KEY, JSON.stringify(trashItems))
      // Dispatch a storage event so other tabs can update
      window.dispatchEvent(new Event("storage"))
    }
  }
}

export function getExpiredTrashItems(): string[] {
  const trashItems = getTrashItems()
  const now = new Date().getTime()

  return Object.entries(trashItems)
    .filter(([_, item]) => new Date(item.expiresAt).getTime() < now)
    .map(([emailId]) => emailId)
}

export function cleanupExpiredTrash(): string[] {
  const expiredIds = getExpiredTrashItems()
  const trashItems = getTrashItems()

  expiredIds.forEach((id) => {
    delete trashItems[id]
  })

  if (typeof window !== "undefined" && expiredIds.length > 0) {
    localStorage.setItem(TRASH_ITEMS_KEY, JSON.stringify(trashItems))
    // Dispatch a storage event so other tabs can update
    window.dispatchEvent(new Event("storage"))
  }

  return expiredIds
}

export function getTimeUntilExpiration(emailId: string): string {
  const trashItems = getTrashItems()
  const item = trashItems[emailId]

  if (!item) return ""

  const now = new Date().getTime()
  const expiresAt = new Date(item.expiresAt).getTime()
  const diffMs = expiresAt - now

  if (diffMs <= 0) return "Expired"

  const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
  const diffMinutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60))

  if (diffHours > 0) {
    return `${diffHours}h ${diffMinutes}m`
  } else {
    return `${diffMinutes}m`
  }
}

// Function to get emails from trash
export function getEmailsFromTrash(): any[] {
  // This is a placeholder function that would normally retrieve emails from trash
  // In a real implementation, this would use the trash items to fetch the actual emails
  return []
}
