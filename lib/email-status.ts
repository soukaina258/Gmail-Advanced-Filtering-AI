import {updateEmailHandledStatus} from "@/lib/email-storage"
import { Email } from "./types"
export type EmailStatusType = "à traiter" | "en attente client" | "terminé"

export interface NoteItem {
  text: string
  timestamp: string
}

export interface EmailStatusData {
  status: EmailStatusType
  updatedAt: string
  notes: (string | NoteItem)[] // Support both old string format and new object format
  isRead: boolean
  hasNotes?: boolean // Optional field for convenience
}

const EMAIL_STATUS_PREFIX = "email-status-"

// Helper to get user-specific key prefix
function getUserEmailStatusPrefix(userEmail: string): string {
  // Normalize the email to avoid issues with special characters
  const normalizedEmail = userEmail.replace(/[^a-zA-Z0-9]/g, "_").toLowerCase()
  return `${EMAIL_STATUS_PREFIX}${normalizedEmail}_`
}

export async function getEmailStatusData(emailId: string, userEmail = ""): Promise<EmailStatusData> {

  try {
    const response = await fetch(`/api/emails/${emailId}/status-data${userEmail ? `?userEmail=${encodeURIComponent(userEmail)}` : ''}`)
    
    if (!response.ok) {
      throw new Error(`Failed to fetch email status: ${response.status}`)
    }
    
    const data = await response.json()

    // Ensure we have all required fields
    return {
      status: data.status || "à traiter",
      updatedAt: data.updatedAt || new Date().toISOString(),
      notes: data.notes || [],
      isRead: data.isRead || false,
    }
  } catch (error) {
    console.error("Error retrieving email status:", error)
    
    // Default status for new emails or on error
    return {
      status: "à traiter",
      updatedAt: new Date().toISOString(),
      notes: [],
      isRead: false,
    }
  }
}

export async function saveEmailStatusData(emailId: string, statusData: EmailStatusData, userEmail = ""): Promise<void> {
  if (typeof window === "undefined") return
  try {
    const response = await fetch(`/api/emails/${emailId}/status-data${userEmail ? `?userEmail=${encodeURIComponent(userEmail)}` : ''}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(statusData),
    })

    if (!response.ok) {
      throw new Error(`Failed to save email status: ${response.status}`)
    }

    // Also update the email handled status for consistency
  
    updateEmailHandledStatus(emailId, statusData.status, userEmail)
  

    // Dispatch a storage event so other tabs can update
    window.dispatchEvent(new Event("storage"))

    // Dispatch a custom event for notes changes
    window.dispatchEvent(new CustomEvent("notes-changed"))

    // Dispatch a custom event for status changes
    window.dispatchEvent(
      new CustomEvent("status-changed", {
        detail: { emailId, status: statusData.status },
      }),
    )

    console.log(`Status updated for email ${emailId}: ${statusData.status} (user: ${userEmail || "default"})`)
  } catch (error) {
    console.error("Error saving email status:", error)
  }
}

export async function updateEmailStatus(emailId: string, status: EmailStatusType, userEmail = ""): Promise<void> {
  const currentData = await getEmailStatusData(emailId, userEmail)
  await saveEmailStatusData(
    emailId,
    {
      ...currentData,
      status,
      updatedAt: new Date().toISOString(),
    },
    userEmail,
  )
}

export async function markEmailAsRead(emailId: string, userEmail = ""): Promise<void> {
  const currentData = await getEmailStatusData(emailId, userEmail)
  if (!currentData.isRead) {
    await saveEmailStatusData(
      emailId,
      {
        ...currentData,
        isRead: true,
      },
      userEmail,
    )
  }
}

export async function addEmailNote(emailId: string, note: string | NoteItem, userEmail = ""): Promise<void> {
  const currentData = await getEmailStatusData(emailId, userEmail)
  await saveEmailStatusData(
    emailId,
    {
      ...currentData,
      notes: [...currentData.notes, note],
      updatedAt: new Date().toISOString(),
    },
    userEmail,
  )
}

export async function updateEmailNote(emailId: string, index: number, note: string | NoteItem, userEmail = ""): Promise<void> {
  const currentData = await getEmailStatusData(emailId, userEmail)
  const updatedNotes = [...currentData.notes]
  updatedNotes[index] = note

  await saveEmailStatusData(
    emailId,
    {
      ...currentData,
      notes: updatedNotes,
      updatedAt: new Date().toISOString(),
    },
    userEmail,
  )
}

export async function deleteEmailNote(emailId: string, index: number, userEmail = ""): Promise<void> {
  const currentData = await getEmailStatusData(emailId, userEmail)
  const updatedNotes = currentData.notes.filter((_, i) => i !== index)

  await saveEmailStatusData(
    emailId,
    {
      ...currentData,
      notes: updatedNotes,
      updatedAt: new Date().toISOString(),
    },
    userEmail,
  )
}

// Server-side version that directly queries the database
export async function getAllEmailStatusDataServer(userEmail = ""): Promise<Record<string, EmailStatusData>> {
  // This function is designed to run on the server side
  if (typeof window !== "undefined") {
    throw new Error("getAllEmailStatusDataServer should only be called on the server side")
  }

  try {
    const { prisma } = await import("@/lib/prisma")

    const emails = await prisma.email.findMany({
      select: {
        id: true,
        status: true,
        handledAt: true,
        read: true,
        notes: true,
      },
    })

    // Convert to the format expected by the client
    const statusData: Record<string, EmailStatusData> = {}

    emails.forEach((email) => {
      const notes = email.notes || []
      statusData[email.id] = {
        status: (email.status as EmailStatusType) || "à traiter",
        updatedAt: email.handledAt?.toISOString() || new Date().toISOString(),
        notes: notes,
        isRead: email.read || false,
        hasNotes: Array.isArray(notes) ? notes.length > 0 : false,
      }
    })

    return statusData
  } catch (error) {
    console.error("Error retrieving all email statuses from database:", error)
    return {}
  }
}

// Client-side version that makes HTTP requests
export async function getAllEmailStatusData(userEmail = ""): Promise<Record<string, EmailStatusData>> {
  if (typeof window === "undefined") {
    // On server side, use the server version
    return getAllEmailStatusDataServer(userEmail)
  }

  try {
    const response = await fetch(`/api/emails/status-data${userEmail ? `?userEmail=${encodeURIComponent(userEmail)}` : ''}`)

    if (!response.ok) {
      throw new Error(`Failed to fetch all email statuses: ${response.status}`)
    }

    return await response.json()
  } catch (error) {
    console.error("Error retrieving all email statuses:", error)
    return {}
  }
}

export async function hasUnreadEmails(userEmail = ""): Promise<boolean> {
  if (typeof window === "undefined") return false

  try {
    const response = await fetch(`/api/emails/unread${userEmail ? `?userEmail=${encodeURIComponent(userEmail)}` : ''}`)
    
    if (!response.ok) {
      throw new Error(`Failed to check unread emails: ${response.status}`)
    }
    
    const data = await response.json()
    return data.hasUnread || false
  } catch (error) {
    console.error("Error checking for unread emails:", error)
    return false
  }
}

export async function getEmailsWithNotes(userEmail = ""): Promise<string[]> {
  if (typeof window === "undefined") return []

  try {
    const response = await fetch(`/api/emails/with-notes${userEmail ? `?userEmail=${encodeURIComponent(userEmail)}` : ''}`)
    
    if (!response.ok) {
      throw new Error(`Failed to fetch emails with notes: ${response.status}`)
    }
    
    const data = await response.json()
    return data.emailIds || []
  } catch (error) {
    console.error("Error retrieving emails with notes:", error)
    return []
  }
}

export async function searchNotes(query: string, userEmail = ""): Promise<string[]> {
  if (typeof window === "undefined" || !query.trim()) return []

  try {
    const response = await fetch(
      `/api/emails/search-notes?query=${encodeURIComponent(query)}${userEmail ? `&userEmail=${encodeURIComponent(userEmail)}` : ''}`
    )
    
    if (!response.ok) {
      throw new Error(`Failed to search notes: ${response.status}`)
    }
    
    const data = await response.json()
    return data.emailIds || []
  } catch (error) {
    console.error("Error searching notes:", error)
    return []
  }
}

export async function getEmailStatus(emailId: string, userEmail = ""): Promise<EmailStatusType | null> {
  try {
    const statusData = await getEmailStatusData(emailId, userEmail)
    return statusData.status
  } catch (error) {
    console.error("Error getting email status:", error)
    return null
  }
}

export async function getEmailsByStatus(status: EmailStatusType, userEmail = ""): Promise<string[]> {
  if (typeof window === "undefined") return []

  try {
    const response = await fetch(
      `/api/emails/by-status?status=${encodeURIComponent(status)}${userEmail ? `&userEmail=${encodeURIComponent(userEmail)}` : ''}`
    )
    
    if (!response.ok) {
      throw new Error(`Failed to fetch emails by status: ${response.status}`)
    }
    
    const data = await response.json()
    return data.emailIds || []
  } catch (error) {
    console.error(`Error retrieving emails with status ${status}:`, error)
    return []
  }
}


