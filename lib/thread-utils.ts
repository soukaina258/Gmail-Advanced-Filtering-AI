import type { Email } from "./types"

/**
 * Groups emails by their threadId to create conversation threads
 * @param emails Array of emails to group
 * @returns Object with threadIds as keys and arrays of emails as values
 */
export function groupEmailsByThread(emails: Email[]): Record<string, Email[]> {
  const threads: Record<string, Email[]> = {}

  emails.forEach((email) => {
    // Use threadId as the key, or fallback to email.id if no threadId
    const threadKey = email.threadId || email.id

    if (!threads[threadKey]) {
      threads[threadKey] = []
    }

    threads[threadKey].push(email)
  })

  return threads
}

/**
 * Groups emails by subject similarity as a fallback when threadId is missing
 * @param emails Array of emails to group
 * @param referenceEmail The email to use as reference for grouping
 * @returns Array of emails that are part of the same conversation
 */
export function groupEmailsBySubjectSimilarity(emails: Email[], referenceEmail: Email): Email[] {
  // Extract base subject (remove Re:, Fwd:, etc.)
  const baseSubject = referenceEmail.subject.replace(/^(Re:|Fwd:|FW:)\s*/i, '').trim()
  
  // Find emails with similar subjects from the same sender
  return emails.filter(email => {
    // Must be from the same user account
    if (email.userEmail !== referenceEmail.userEmail) return false
    
    // Must be from the same sender or to the same sender
    // Note: Using email.email instead of email.to as 'to' property doesn't exist
    if (email.sender !== referenceEmail.sender && 
        email.email !== referenceEmail.sender) return false
    
    // Extract base subject for comparison
    const emailBaseSubject = email.subject.replace(/^(Re:|Fwd:|FW:)\s*/i, '').trim()
    
    // Check for subject similarity (must match at least 80% of the base subject)
    const minLength = Math.min(baseSubject.length, emailBaseSubject.length)
    if (minLength === 0) return false
    
    // For very short subjects, require exact match
    if (minLength < 10) {
      return baseSubject.toLowerCase() === emailBaseSubject.toLowerCase()
    }
    
    // For longer subjects, allow some variation
    const similarityThreshold = 0.8
    const commonLength = commonPrefixLength(baseSubject.toLowerCase(), emailBaseSubject.toLowerCase())
    const similarity = commonLength / minLength
    
    return similarity >= similarityThreshold
  })
}

/**
 * Calculates the length of the common prefix between two strings
 * @param str1 First string
 * @param str2 Second string
 * @returns Length of common prefix
 */
function commonPrefixLength(str1: string, str2: string): number {
  let i = 0
  while (i < str1.length && i < str2.length && str1[i] === str2[i]) {
    i++
  }
  return i
}

/**
 * Gets the latest email from each thread
 * @param threads Object with threadIds as keys and arrays of emails as values
 * @returns Array of the latest email from each thread
 */
export function getLatestEmailsFromThreads(threads: Record<string, Email[]>): Email[] {
  return Object.values(threads).map((threadEmails) => {
    // Sort emails by date (newest first)
    const sorted = [...threadEmails].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

    // Return the newest email with thread metadata
    const latest = sorted[0]

    // Add thread metadata to the latest email
    return {
      ...latest,
      threadSize: threadEmails.length,
      isThreaded: threadEmails.length > 1,
      threadParticipants: getUniqueParticipants(threadEmails),
      threadUnread: threadEmails.some((email) => !email.read),
    }
  })
}

/**
 * Gets unique participants from a thread
 * @param emails Array of emails in a thread
 * @returns Array of unique participant emails
 */
function getUniqueParticipants(emails: Email[]): string[] {
  const participants = new Set<string>()

  emails.forEach((email) => {
    // Extract email from "Name <email@example.com>" format
    const match = email.sender.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/)
    if (match) {
      participants.add(match[0])
    } else {
      participants.add(email.sender)
    }
  })

  return Array.from(participants)
}

/**
 * Finds all emails in a thread by threadId
 * @param emails Array of all emails
 * @param threadId The threadId to find
 * @returns Array of emails in the thread, sorted by date (oldest first)
 */
export function getThreadEmails(emails: Email[], threadId: string): Email[] {
  const threadEmails = emails.filter((email) => (email.threadId || email.id) === threadId)

  // Sort by date (oldest first for conversation view)
  return threadEmails.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
}

/**
 * Checks if an email is part of a thread with unread messages
 * @param email The email to check
 * @param allEmails Array of all emails
 * @returns Boolean indicating if the thread has unread messages
 */
export function isThreadUnread(email: Email, allEmails: Email[]): boolean {
  const threadId = email.threadId || email.id
  const threadEmails = allEmails.filter((e) => (e.threadId || e.id) === threadId)

  return threadEmails.some((e) => !e.read)
}

/**
 * Utilities for handling Gmail conversation threading and content cleaning
 */

/**
 * Cleans Gmail quoted reply content from email body
 * Removes the quoted reply chains like "Le jeu. 14 août 2025 à 17:47, <email> a écrit :"
 */
export function cleanGmailQuotedContent(body: string): string {
  if (!body) return body

  // Common Gmail quoted reply patterns in French and English
  const quotedPatterns = [
    // French patterns
    /Le\s+(?:lun|mar|mer|jeu|ven|sam|dim)\s+\d+\s+(?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)\s+\d+\s+à\s+\d+:\d+,\s*<[^>]+>\s+a\s+écrit\s*:.*$/,
    /Le\s+(?:lun|mar|mer|jeu|ven|sam|dim)\s+\d+\s+(?:jan|fév|mar|avr|mai|juin|juil|août|sept|oct|nov|déc)\s+\d+\s+à\s+\d+:\d+,\s*<[^>]+>\s+a\s+écrit\s*:.*$/,
    
    // English patterns
    /On\s+(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d+,\s+\d+\s+at\s+\d+:\d+:\d+\s+(?:AM|PM)?\s+[^<]+<[^>]+>\s+wrote:.*$/,
    /On\s+(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d+,\s+\d+\s+at\s+\d+:\d+\s+(?:AM|PM)?\s+[^<]+<[^>]+>\s+wrote:.*$/,
    
    // Generic quoted patterns
    /^>.*$/gm, // Lines starting with >
    /^[|].*$/gm, // Lines starting with |
    /^─.*$/gm, // Lines starting with ─
    
    // Gmail specific patterns
    /^From:\\s+[^\n]+\nSent:\\s+[^\n]+\nTo:\\s+[^\n]+\nSubject:\\s+[^\n]+.*$/,
    /^De\\s*:\\s*[^\n]+\nEnvoyé\\s*:\\s*[^\n]+\nÀ\\s*:\\s*[^\n]+\nObjet\\s*:\\s*[^\n]+.*$/,
  ];

  let cleanedBody = body

  // Remove quoted patterns
  quotedPatterns.forEach(pattern => {
    cleanedBody = cleanedBody.replace(pattern, '')
  })

  // Remove multiple consecutive blank lines
  cleanedBody = cleanedBody.replace(/\n\\s*\n\\s*/g, '\n\n')
  
  // Trim whitespace
  cleanedBody = cleanedBody.trim()

  return cleanedBody
}

/**
 * Extracts the new content from an email by removing quoted replies
 * Returns an object with clean content and metadata about what was removed
 */
export function extractNewEmailContent(body: string): {
  cleanContent: string
  hasQuotedContent: boolean
  quotedContentRemoved: string
} {
  if (!body) {
    return {
      cleanContent: '',
      hasQuotedContent: false,
      quotedContentRemoved: ''
    }
  }

  const originalBody = body
  const cleanContent = cleanGmailQuotedContent(body)
  const hasQuotedContent = cleanContent.length < originalBody.length
  const quotedContentRemoved = originalBody.substring(cleanContent.length)

  return {
    cleanContent,
    hasQuotedContent,
    quotedContentRemoved
  }
}

/**
 * Determines if an email is a reply based on its content
 * Checks for common reply indicators in the subject and body
 */
export function isEmailReply(subject: string, body: string): boolean {
  const subjectLower = subject.toLowerCase()
  const bodyLower = body.toLowerCase()
  
  // Check subject for reply indicators
  const replySubjectPatterns = [
    /^re:/i,
    /^re\s*:/i,
    /^re\s*\[/i,
    /^re\s*\(/i,
    /^re\s*\{/i,
  ]
  
  const hasReplySubject = replySubjectPatterns.some(pattern => pattern.test(subject))
  
  // Check body for quoted content
  const { hasQuotedContent } = extractNewEmailContent(body)
  
  return hasReplySubject || hasQuotedContent
}

/**
 * Gets the conversation depth (how many replies deep this email is)
 * Based on the number of quoted reply chains in the content
 */
export function getConversationDepth(body: string): number {
  if (!body) return 0
  
  // Count the number of quoted reply patterns
  const quotedPatterns = [
    /Le\s+(?:lun|mar|mer|jeu|ven|sam|dim)\s+\d+\s+(?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)\s+\d+\s+à\s+\d+:\d+,\s*<[^>]+>\s+a\s+écrit\s*:/g,
    /On\s+(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d+,\s+\d+\s+at\s+\d+:\d+:\d+\s+(?:AM|PM)?\s+[^<]+<[^>]+>\s+wrote:/g,
  ]
  
  let depth = 0
  quotedPatterns.forEach(pattern => {
    const matches = body.match(pattern)
    if (matches) {
      depth += matches.length
    }
  })
  
  return depth
}

/**
 * Formats email content for display in conversation view
 * Shows clean content with option to expand quoted content
 */
export function formatEmailContentForDisplay(
  body: string, 
  showQuotedContent: boolean = false
): string {
  if (!body) return ''
  
  if (showQuotedContent) {
    return body
  }
  
  return cleanGmailQuotedContent(body)
}