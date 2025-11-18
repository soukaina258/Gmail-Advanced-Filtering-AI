export type EmailCategory = "Autre" | string

export type PriorityLevel = "urgent" | "important" | "normal" | "low"

export type EmailStatusType = "à traiter" | "en attente client" | "terminé"

// This is the Attachment type based on your existing lib/types.ts
export interface Attachment {
  id: string
  filename: string
  mimeType: string
  size: number
  driveId?: string
  downloadUrl?: string
  data?: string
  attachmentId: string // ✅ Make sure attachmentId is required
}

export interface Email {
  sort(arg0: (a: { date: string | number | Date }, b: { date: string | number | Date }) => number): unknown
  length: number
  gmailMessageId: string
  isThreaded: boolean
  threadSize: number
  replyCount?: number // ✅ Added replyCount for conversation indicators
  id: string
  sender: string
  email: string // Assuming this is the recipient's email or related identifier
  emails: string // This field seems redundant if `email` serves its purpose, or clarifies context
  subject: string
  preview: string
  time: string // Consider using Date or ISO string for consistency
  read: boolean
  date: string // Consider using Date or ISO string
  body?: string
  category?: EmailCategory
  priority: PriorityLevel
  archived?: boolean
  trash?: boolean
  status?: string
  userEmail: string
  isHandled: boolean
  threadId: string
  categoryId: string
  transferred?: boolean
  transferredAt?: string
  reply: string // Body of the last reply sent by the user?
  attachments?: Attachment[] // Updated to use the Attachment interface
  cc?: string // ✅ Fix TS error for email.cc
  headers?: { name: string; value: string }[] // ✅ Fix TS error for email.headers
  rawHeaders?: string // ✅ Fix TS error for email.rawHeaders
  // ✅ Add these new fields for reply attachment tracking
  hasReplyAttachments?: boolean // Flag to indicate if any replies have attachments
  replyAttachmentCount?: number // Total number of attachments in all replies
  firstReplyAttachmentName?: string // Name of the first attachment from replies
  
  // Parent-Child Email Relationships
  parentId?: string // ID of the parent email if this is a child
  parent?: Email // Parent email object
  children?: Email[] // Child email objects
  originalRecipient?: string // The original recipient email address (child account)
  deliveredToParent?: string // The parent email address that received the forwarded message
}

export interface EmailStatus {
  status: EmailStatusType
  updatedAt: string
  notes: string[]
  isRead: boolean
}

export interface FilterSettings {
  aiSensitivity: number
  autoArchive: boolean
  autoLabel: boolean
  categories: { name: string; description: string }[]
  urgentKeywords: string
  importantKeywords: string
}

export interface EmailReply {
  id: string
  emailId: string
  body: string
  cc?: string // ✅ Added CC field
  createdAt: string
  sender?: string
  senderEmail?: string
  senderImage?: string
  attachments?: Array<{
    // ✅ Updated attachments type
    name: string
    type: string
    content: string
  }>
}

// Assuming EmailTemplate and CategoryWithColor are defined elsewhere or as needed
export interface EmailTemplate {
  id: string
  title: string
  body: string
  // userId: string; // If associated with a user
}

export interface CategoryWithColor {
  name: string
  color: {
    bg: string
    text: string
    border: string
  }
}

/**
 * Interface for Gmail SendAs alias
 */
export interface GmailSendAs {
  /**
   * The email address that appears in the "From:" header for mail sent using this alias
   */
  sendAsEmail?: string | null
  
  /**
   * The display name to be used when this alias is used
   */
  displayName?: string | null
  
  /**
   * The reply-to address that is used when this alias is used
   */
  replyToAddress?: string | null
  
  /**
   * Whether this address is the primary address for the account
   */
  isPrimary?: boolean | null
  
  /**
   * Whether this alias is verified
   */
  isVerified?: boolean | null
  
  /**
   * The verification status of this alias
   * "accepted" - fully usable for sending
   * "pending" or "unaccepted" - cannot send from this alias yet
   */
  verificationStatus?: "accepted" | "pending" | "unaccepted" | null
  
  /**
   * The type of the alias
   */
  sendAsType?: "general" | "group" | "domain" | "custom" | null
  
  /**
   * Signature to use when sending emails from this alias
   */
  signature?: string | null
  
  /**
   * Whether emails sent from this alias should be automatically archived
   */
  treatAsAlias?: boolean | null
}

// ✅ Enhanced EmailReply for thread emails
export interface ThreadEmailReply {
  id: string
  sender: string
  body: string
  date: string
  isEmailReply: boolean
}

/**
 * Interface for the API response containing email conversation data
 */
export interface ConversationData {
  email: Email
  replies: EmailReply[]
  emailReplies?: ThreadEmailReply[] // New: email replies in thread
  allReplies?: Array<{
    id: string
    body: string
    timestamp: number
    type: "email" | "user"
    sender?: string
    date?: string
    createdAt?: string
    emailId?: string
    cc?: string // ✅ Added CC to allReplies
    attachments?: Array<{
      // ✅ Added attachments to allReplies
      name: string
      type: string
      content: string
    }>
  }> // New: combined chronological replies
  threadEmails?: Array<{
    id: string
    subject: string
    sender: string
    date: string
    body: string
    isOriginal: boolean
  }> // New: all emails in thread for debugging
}
