// lib/api/email-actions.ts

export const archiveEmail = async (id: string) => {
  try {
    const response = await fetch("/api/gmail/archive", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emailId: id }),
    })

    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(errorData.error || 'Failed to archive email')
    }

    const result = await response.json()
    console.log('✅ Email archived:', result)
    return result
  } catch (error) {
    console.error('❌ Error archiving email:', error)
    throw error
  }
}

export const deleteEmail = async (id: string) => {
  try {
    const response = await fetch("/api/gmail/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emailId: id }),
    })

    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(errorData.error || 'Failed to delete email')
    }

    const result = await response.json()
    console.log('✅ Email deleted:', result)
    return result
  } catch (error) {
    console.error('❌ Error deleting email:', error)
    throw error
  }
}

export const markAsRead = async (id: string) => {
  try {
    const response = await fetch("/api/gmail/mark-read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emailId: id }),
    })

    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(errorData.error || 'Failed to mark email as read')
    }

    const result = await response.json()
    console.log('✅ Email marked as read:', result)
    return result
  } catch (error) {
    console.error('❌ Error marking email as read:', error)
    throw error
  }
}

export const updateEmailPriority = async (id: string, priority: string) => {
  await fetch("/api/gmail/priority", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ emailId: id, priority }),
  })
}
