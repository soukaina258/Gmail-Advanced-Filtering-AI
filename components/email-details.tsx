"use client"

import type React from "react"

import { useEffect, useState, useCallback, useRef, useMemo, useReducer, memo } from "react"
import { useSession } from "next-auth/react"
import { Dialog, DialogContent, DialogTitle, DialogClose, DialogDescription } from "../components/ui/dialog"
import { Badge } from "../components/ui/badge"
import { Button } from "../components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs"
import {
  User2,
  Tag,
  X,
  Send,
  StickyNote,
  Clock,
  FileText,
  Bot,
  Download,
  Paperclip,
  Users,
  Sparkles,
} from "lucide-react"
import type { Email, EmailReply } from "../lib/types"
import { markEmailAsHandled } from "../lib/email-storage"
import { type EmailStatusType, getEmailStatusData, markEmailAsRead, updateEmailStatus } from "../lib/email-status"
import CategorySelector from "./category-selector"
import StatusBadge from "./status-badge"
import TransferredTag from "./transferred-tag"
import EmailNotes from "./email-notes"
import type { CategoryWithColor } from "../lib/category-manager"
import { getCategoryColor } from "../lib/category-manager"
import { saveEmailCategory } from "../lib/email-category-storage"
import { formatDistanceToNow } from "date-fns"
import { fr } from "date-fns/locale"
import { useToast } from "../components/ui/use-toast"
import type { EmailTemplate } from "../lib/template-manager"
import { getUserTemplates } from "../lib/template-manager"
import { ScrollArea } from "../components/ui/scroll-area"
import { FileImage, FileSpreadsheet, FileArchive, FileIcon } from "lucide-react"
import { useSignature } from "@/hooks/use-signature"
import { Input } from "./ui/input"
import TransferModal from "./transfer-modal"
import StatusSelectionModal from "./status-selection-modal"
import { PresenceIndicator } from "./presence-indicator"
import { useEmailPresence } from "@/hooks/useEmailPresence"
import { PresenceErrorBoundary, PresenceErrorFallback } from "./presence-error-boundary"
import { useEmailModal } from "@/contexts/EmailModalContext"
import { ChevronDown, ChevronUp, MessageSquare } from "lucide-react"
import { RichTextEditor } from "./ui/rich-text-editor"
import { useGmailAliases, type GmailAlias } from "@/hooks/use-gmail-aliases"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { AIEmailPromptAssistant } from "@/components/ai-email-prompt-assistant"

interface EmailDetailsProps {
  email: Email
  onClose: () => void
  onCategoryChange?: (emailId: string, newCategory: string) => Promise<void>
  onPriorityChange?: (emailId: string, priority: string) => Promise<void>
  onRefresh?: () => void
  emailStatusData?: { status: EmailStatusType; hasNotes: boolean; isRead: boolean }
  onStatusChange?: (emailId: string, status: EmailStatusType) => void
  categories?: CategoryWithColor[]
  isThreadView?: boolean
}

// Consolidated state interfaces
interface UIState {
  activeTab: "email" | "notes" | "replies"
  showTemplates: boolean
  showTemplateContext: boolean
  showTransferModal: boolean
  showStatusModal: boolean
  showQuotedContent: Record<string, boolean>
  showAIPromptAssistant: boolean
}

interface DataState {
  emailStatus: EmailStatusType
  hasNotes: boolean
  templates: EmailTemplate[]
  templatesUsed: Array<{
    id: string
    title: string
    category?: string
    contextGuidelines?: string
  }>
  replies: EmailReply[]
  allReplies: any[]
  emailDetails: any
  conversationData: any
  categoryColor: { text: string; bg: string; border: string }
}

interface FormState {
  replyBody: string
  cc: string
  attachments: File[]
  selectedAlias: GmailAlias | null
  pendingReplyData: any
  hasDraftSuggestion: boolean
  draftSuggestionLoaded: boolean
}

interface LoadingState {
  isSending: boolean
  isGeneratingAI: boolean
  isLoadingReplies: boolean
}

interface EmailDetailsState {
  ui: UIState
  data: DataState
  form: FormState
  loading: LoadingState
}

type EmailDetailsAction =
  | { type: 'SET_UI'; payload: Partial<UIState> }
  | { type: 'SET_DATA'; payload: Partial<DataState> }
  | { type: 'SET_FORM'; payload: Partial<FormState> }
  | { type: 'SET_LOADING'; payload: Partial<LoadingState> }
  | { type: 'RESET_FORM' }
  | { type: 'TOGGLE_TEMPLATES' }
  | { type: 'TOGGLE_TEMPLATE_CONTEXT' }

const initialState: EmailDetailsState = {
  ui: {
    activeTab: "email",
    showTemplates: false,
    showTemplateContext: false,
    showTransferModal: false,
    showStatusModal: false,
    showQuotedContent: {},
    showAIPromptAssistant: false,
  },
  data: {
    emailStatus: "à traiter",
    hasNotes: false,
    templates: [],
    templatesUsed: [],
    replies: [],
    allReplies: [],
    emailDetails: null,
    conversationData: null,
    categoryColor: { text: "text-gray-400", bg: "bg-gray-900/20", border: "border-gray-500" }
  },
  form: {
    replyBody: "",
    cc: "",
    attachments: [],
    selectedAlias: null,
    pendingReplyData: null,
    hasDraftSuggestion: false,
    draftSuggestionLoaded: false
  },
  loading: {
    isSending: false,
    isGeneratingAI: false,
    isLoadingReplies: false
  }
}

function emailDetailsReducer(state: EmailDetailsState, action: EmailDetailsAction): EmailDetailsState {
  switch (action.type) {
    case 'SET_UI':
      return { ...state, ui: { ...state.ui, ...action.payload } }
    case 'SET_DATA':
      return { ...state, data: { ...state.data, ...action.payload } }
    case 'SET_FORM':
      return { ...state, form: { ...state.form, ...action.payload } }
    case 'SET_LOADING':
      return { ...state, loading: { ...state.loading, ...action.payload } }
    case 'RESET_FORM':
      return {
        ...state,
        form: {
          ...initialState.form,
          selectedAlias: state.form.selectedAlias // Keep selected alias
        }
      }
    case 'TOGGLE_TEMPLATES':
      return { ...state, ui: { ...state.ui, showTemplates: !state.ui.showTemplates } }
    case 'TOGGLE_TEMPLATE_CONTEXT':
      return { ...state, ui: { ...state.ui, showTemplateContext: !state.ui.showTemplateContext } }
    default:
      return state
  }
}

function EmailDetails({
  email,
  onClose,
  onCategoryChange,
  onPriorityChange,
  onRefresh,
  emailStatusData,
  onStatusChange,
  categories = [],
  isThreadView = false,
}: EmailDetailsProps) {
  // Email modal state management - memoized to prevent unnecessary re-renders
  const { setEmailModalOpen } = useEmailModal()

  // Consolidated state management using useReducer
  const [state, dispatch] = useReducer(emailDetailsReducer, initialState)

  // Gmail aliases state
  const { aliases, primaryAlias, loading: aliasesLoading, error: aliasesError } = useGmailAliases()

  // Log when aliases change - memoized to prevent unnecessary re-renders
  useEffect(() => {
    console.log("📬 Email Details: Gmail aliases updated", {
      count: aliases.length,
      primary: primaryAlias?.sendAsEmail,
      loading: aliasesLoading,
      error: aliasesError
    })
  }, [aliases.length, primaryAlias?.sendAsEmail, aliasesLoading, aliasesError])

  const { data: session } = useSession()
  const accessToken = session?.accessToken
  const { toast } = useToast()
  const { signature, formatSignatureForEmail, isLoading: isLoadingSignature } = useSignature()

  // Simple presence tracking - shows all users viewing this email
  const {
    viewers,
    isViewing,
    error: presenceError
  } = useEmailPresence(email.id, true)

  console.log('🔍 Presence hook result:', { viewers, isViewing, presenceError })

  // Refs for cleanup tracking
  const cleanupRef = useRef<{
    timers: Set<NodeJS.Timeout>
    intervals: Set<NodeJS.Timeout>
    abortControllers: Set<AbortController>
  }>({
    timers: new Set(),
    intervals: new Set(),
    abortControllers: new Set()
  })

  // Enhanced cleanup function
  const cleanup = useCallback(() => {
    console.log('🧹 EmailDetails: Starting cleanup...')

    // Clear all timers
    cleanupRef.current.timers.forEach(timer => {
      clearTimeout(timer)
    })
    cleanupRef.current.timers.clear()

    // Clear all intervals
    cleanupRef.current.intervals.forEach(interval => {
      clearInterval(interval)
    })
    cleanupRef.current.intervals.clear()

    // Abort all pending requests
    cleanupRef.current.abortControllers.forEach(controller => {
      controller.abort()
    })
    cleanupRef.current.abortControllers.clear()

    console.log('✅ EmailDetails: Cleanup completed')
  }, [])

  // Set email modal state when component mounts/unmounts - optimized to prevent re-renders
  useEffect(() => {
    setEmailModalOpen(true)
    return () => {
      setEmailModalOpen(false)
      cleanup()
    }
  }, [setEmailModalOpen, cleanup])

  // Extract CC recipients from email headers - memoized to prevent re-computation
  const extractCCRecipients = useCallback((email: Email) => {
    // Try to extract CC from various possible sources
    if (email.cc) return email.cc

    // If email has headers, try to extract CC from there
    if (email.headers) {
      const ccHeader = email.headers.find((h: any) => h.name?.toLowerCase() === "cc")
      if (ccHeader) return ccHeader.value
    }

    // Try to extract from raw email data if available
    if (email.rawHeaders) {
      const ccMatch = email.rawHeaders.match(/^cc:\s*(.+)$/im)
      if (ccMatch) return ccMatch[1].trim()
    }

    return null
  }, [])

  // Fetch detailed email information including headers and attachments
  const fetchEmailDetails = useCallback(async () => {
    if (!email.id || !accessToken) return

    const abortController = new AbortController()
    cleanupRef.current.abortControllers.add(abortController)

    try {
      const res = await fetch(`/api/emails/${email.id}/details`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        signal: abortController.signal
      })

      if (res.ok) {
        const details = await res.json()
        dispatch({ type: 'SET_DATA', payload: { emailDetails: details } })
      }
    } catch (error) {
      if (error instanceof Error && error.name !== 'AbortError') {
        console.error("Error fetching email details:", error)
      }
    } finally {
      cleanupRef.current.abortControllers.delete(abortController)
    }
  }, [email.id, accessToken])

  // Memoized mark as read function to prevent re-creation on every render
  const markAsReadInGmail = useCallback(async () => {
    if (!email.id || email.read) return

    try {
      const response = await fetch('/api/gmail/mark-read', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ emailId: email.id }),
      })

      if (response.ok) {
        console.log(`✅ Email ${email.id} marked as read in Gmail`)

        // Update local state to reflect read status
        onStatusChange?.(email.id, (email.status || 'à traiter') as EmailStatusType)
      } else {
        const errorData = await response.json()
        console.error('Failed to mark email as read in Gmail:', errorData.error)
      }
    } catch (error) {
      console.error('Error marking email as read in Gmail:', error)
    }
  }, [email.id, email.read, email.status])

  // Consolidated effect for initial data loading and mark as read
  useEffect(() => {
    fetchEmailDetails()

    // Mark as read after a short delay to ensure the email is actually being viewed
    const markAsReadTimer = setTimeout(markAsReadInGmail, 1000)
    cleanupRef.current.timers.add(markAsReadTimer)

    return () => {
      clearTimeout(markAsReadTimer)
      cleanupRef.current.timers.delete(markAsReadTimer)
    }
  }, [fetchEmailDetails, markAsReadInGmail])

  // Initialize reply body with signature when signature loads
  useEffect(() => {
    if (signature && !state.form.replyBody && !isLoadingSignature && !state.form.draftSuggestionLoaded) {
      const signatureHtml = `<div style="margin-top: 20px; padding-top: 10px; border-top: 1px solid #ccc; color: #666;">${signature.replace(/\n/g, '<br>')}</div>`
      dispatch({ type: 'SET_FORM', payload: { replyBody: signatureHtml } })
    }
  }, [signature, isLoadingSignature, state.form.replyBody, state.form.draftSuggestionLoaded])

  const fetchReplies = useCallback(async () => {
    if (!email.id) return

    const abortController = new AbortController()
    cleanupRef.current.abortControllers.add(abortController)

    dispatch({ type: 'SET_LOADING', payload: { isLoadingReplies: true } })
    try {
      const res = await fetch(`/api/emails/${email.id}/conversation`, {
        signal: abortController.signal
      })

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({ error: res.statusText }))
        console.error(`Failed to fetch conversation: ${res.status}`, errorData)
        throw new Error(errorData.error || `Failed to fetch conversation: ${res.status}`)
      }

      const data = await res.json()
      console.log("🔍 API Response Data:")
      console.log("  - Thread emails count:", data.threadEmails?.length || 0)
      console.log("  - All replies count:", data.allReplies?.length || 0)
      console.log("  - Email replies count:", data.emailReplies?.length || 0)
      console.log("  - User replies count:", data.replies?.length || 0)
      console.log("  - Thread emails:", data.threadEmails)
      console.log("  - All replies:", data.allReplies)
      console.log("  - Original email from API:", data.email)

      dispatch({
        type: 'SET_DATA',
        payload: {
          replies: data.replies || [],
          allReplies: data.allReplies || [],
          conversationData: data
        }
      })
    } catch (err) {
      if (err instanceof Error && err.name !== 'AbortError') {
        console.error("Error loading replies:", err)
        dispatch({
          type: 'SET_DATA',
          payload: {
            replies: [],
            allReplies: [],
            conversationData: null
          }
        })
        toast({
          title: "Error",
          description: err instanceof Error ? err.message : "Failed to load replies. Please try again.",
          variant: "destructive",
        })

        // Check if it's an authentication error and handle accordingly
        const errorMessage = err instanceof Error ? err.message : ""
        if (errorMessage.toLowerCase().includes("auth") || errorMessage.toLowerCase().includes("token")) {
          toast({
            title: "Authentication Error",
            description: "Your session has expired. Please sign in again.",
            variant: "destructive",
          })
        }
      }
    } finally {
      dispatch({ type: 'SET_LOADING', payload: { isLoadingReplies: false } })
      cleanupRef.current.abortControllers.delete(abortController)
    }
  }, [email.id, toast])

  // Effect for tab-specific fetching - fetch when switching to replies or conversation tab
  useEffect(() => {
    if (state.ui.activeTab === "replies" || state.ui.activeTab === "email") {
      // Only fetch if we don't have conversation data yet
      if (!state.data.conversationData) {
        fetchReplies()
      }
    }
  }, [state.ui.activeTab, fetchReplies, state.data.conversationData])

  // Initial fetch of conversation data when component mounts
  useEffect(() => {
    // Fetch conversation data immediately when component mounts
    if (!state.data.conversationData) {
      fetchReplies()
    }
  }, [fetchReplies, state.data.conversationData]) // Fetch when email ID changes




  // Get category color from our consistent color system

  // Memoized category color fetching function
  const fetchCategoryColor = useCallback(async () => {
    try {
      const color = await getCategoryColor(email.category || "autre", session?.user?.email || "")
      dispatch({ type: 'SET_DATA', payload: { categoryColor: color } })
    } catch (error) {
      console.error("Error fetching category color:", error)
    }
  }, [email.category, session?.user?.email])

  useEffect(() => {
    fetchCategoryColor()
  }, [fetchCategoryColor])

  // Memoized status data fetching function
  const getStatusData = useCallback(async () => {
    const statusData = await getEmailStatusData(email.id, session?.user?.email || "")

    dispatch({
      type: 'SET_DATA',
      payload: {
        emailStatus: statusData.status,
        hasNotes: statusData.notes && statusData.notes.length > 0
      }
    })
  }, [email.id, session?.user?.email])

  useEffect(() => {
    getStatusData()
    // Don't mark as read automatically - only when replied or marked as "no response needed"
  }, [getStatusData])

  // Memoized template loading function
  const loadTemplates = useCallback(() => {
    if (session?.user?.email) {
      const loadedTemplates = getUserTemplates(session.user.email)
      dispatch({ type: 'SET_DATA', payload: { templates: loadedTemplates } })
    }
  }, [session?.user?.email])

  // Load templates when session is available
  useEffect(() => {
    loadTemplates()
  }, [loadTemplates])

  // Load draft suggestion when email is opened
  useEffect(() => {
    // Only load draft suggestion if the form is initialized and not already loaded
    if (state.form && !state.form.draftSuggestionLoaded && !state.form.replyBody.trim()) {
      loadDraftSuggestion()
    }
  }, [email.id, state.form.draftSuggestionLoaded, state.form.replyBody])



  // Actually send the reply after status is selected - memoized to prevent re-renders
  const sendReplyWithStatus = useCallback(async (status: EmailStatusType) => {
    dispatch({ type: 'SET_LOADING', payload: { isSending: true } })
    try {
      // Send the reply with the stored data
      const { formData, jsonData } = state.form.pendingReplyData

      let res: Response

      if (state.form.attachments.length > 0) {
        res = await fetch("/api/reply-email", {
          method: "POST",
          body: formData,
        })
      } else {
        res = await fetch("/api/reply-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(jsonData),
        })
      }

      const data = await res.json()

      if (!res.ok) {
        if (res.status === 401) {
          toast({
            title: "Authentication Error",
            description: "Your session has expired. Please sign in again.",
            variant: "destructive",
          })
          setTimeout(() => {
            window.location.href = "/login?error=session_expired"
          }, 2000)
          return
        }
        let errorMessage = "Unknown error"
        try {
          if (data && typeof data === "object" && "error" in data) {
            errorMessage = String(data.error)
          }
        } catch (e) {
          console.error("Error parsing response data:", e)
        }

        throw new Error(errorMessage)
      }

      // Mark email as handled with reason 'replied'
      markEmailAsHandled(email.id, "replied", session?.user?.email || "")

      // Mark as read when replied
      markEmailAsRead(email.id, session?.user?.email || "")

      // Update status with the selected status
      updateEmailStatus(email.id, status, session?.user?.email || "")
      dispatch({ type: 'SET_DATA', payload: { emailStatus: status } })

      // Update status in parent component
      if (onStatusChange) {
        onStatusChange(email.id, status)
      }

      // Dispatch status change event
      window.dispatchEvent(
        new CustomEvent("status-changed", {
          detail: { emailId: email.id, status },
        }),
      )

      dispatch({ type: 'RESET_FORM' })

      // Refresh replies to show the new reply
      await fetchReplies()

      // Show success toast
      toast({
        title: "✅ Reply sent successfully",
        description: `Your reply has been sent and email marked as ${status === "terminé" ? "completed" : "waiting for client"}.`,
      })

      // Don't switch to replies tab - stay on current tab

      if (onRefresh) onRefresh()

      // Close the modal and clear pending data
      dispatch({
        type: 'SET_UI',
        payload: { showStatusModal: false }
      })
      dispatch({
        type: 'SET_FORM',
        payload: { pendingReplyData: null }
      })
    } catch (error) {
      console.error("❌ Failed to send reply:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to send reply",
        variant: "destructive",
      })
    } finally {
      dispatch({ type: 'SET_LOADING', payload: { isSending: false } })
    }
    // Close the modal after successful reply
    if (onClose) onClose()
  }, [state.form.pendingReplyData, state.form.attachments, session?.user?.email, email.id, onStatusChange, fetchReplies, toast, onRefresh, onClose])

  // Update the handleSendReply function to include the selected alias - memoized to prevent re-renders
  const handleSendReply = useCallback(async () => {
    console.log("📤 Email Details: Handling send reply")

    if (!state.form.replyBody.trim()) {
      console.error("❌ Email Details: Reply body is empty")
      toast({
        title: "Error",
        description: "Please enter a reply message.",
        variant: "destructive",
      })
      return
    }

    try {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

      // Try to extract from "Name <email@example.com>"
      const parsedSenderEmail = email.sender?.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/)?.[0] || ""
      console.log("🔍 Email Details: Parsed sender email", parsedSenderEmail)

      // Validate extracted email
      if (!emailRegex.test(parsedSenderEmail)) {
        const errorMessage = `Invalid 'to' email format: ${parsedSenderEmail}`
        console.error("❌ Email Details:", errorMessage)
        throw new Error(errorMessage)
      }

      // Prepare the data for sending
      let formData: FormData | null = null
      let jsonData: any = null

      if (state.form.attachments.length > 0) {
        console.log("📎 Email Details: Preparing form data with attachments")
        // Use FormData for requests with attachments
        formData = new FormData()
        formData.append("accessToken", session?.accessToken || "")
        formData.append("to", parsedSenderEmail)
        formData.append("cc", state.form.cc)
        formData.append("subject", email.subject)
        formData.append("threadId", email.threadId)
        formData.append("message", state.form.replyBody)
        formData.append("emailId", email.id)

        // Add the selected alias if available
        if (state.form.selectedAlias?.sendAsEmail) {
          console.log("📧 Email Details: Adding fromAddress to form data", state.form.selectedAlias.sendAsEmail)
          formData.append("fromAddress", state.form.selectedAlias.sendAsEmail)
        }

        // Add attachments to form data
        state.form.attachments.forEach((file, index) => {
          formData!.append(`attachment_${index}`, file)
        })
      } else {
        console.log("📄 Email Details: Preparing JSON data")
        // Use JSON for requests without attachments
        jsonData = {
          accessToken: session?.accessToken,
          to: parsedSenderEmail,
          cc: state.form.cc,
          subject: email.subject,
          threadId: email.threadId,
          message: state.form.replyBody,
          emailId: email.id,
          originalMessageId: email.gmailMessageId || email.id,
          attachments: [],
          // Add the selected alias if available
          fromAddress: state.form.selectedAlias?.sendAsEmail
        }
        console.log("📧 Email Details: Adding fromAddress to JSON data", state.form.selectedAlias?.sendAsEmail)
      }

      // Store the reply data and show status selection modal
      console.log("💾 Email Details: Storing pending reply data")
      dispatch({
        type: 'SET_FORM',
        payload: {
          pendingReplyData: {
            emailRegex,
            parsedSenderEmail,
            formData,
            jsonData,
          }
        }
      })
      dispatch({ type: 'SET_UI', payload: { showStatusModal: true } })
    } catch (error) {
      console.error("🔥 Email Details: Error preparing reply:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to prepare reply",
        variant: "destructive",
      })
    }
  }, [state.form.replyBody, state.form.cc, state.form.attachments, state.form.selectedAlias, email.sender, email.subject, email.threadId, email.id, email.gmailMessageId, session?.accessToken, toast])

  const handleNoResponseNeeded = useCallback(async () => {
    try {
      // Update status locally first for immediate UI feedback
      dispatch({ type: 'SET_DATA', payload: { emailStatus: "terminé" } })

      // Update status in parent component immediately to remove from current view
      if (onStatusChange) {
        onStatusChange(email.id, "terminé")
      }

      // Close the modal immediately
      onClose()

      // Show success toast
      toast({
        title: "Marked as completed",
        description: "Email moved to Handled section.",
      })

      // Perform backend updates in the background
      Promise.all([
        markEmailAsHandled(email.id, "no-response-needed", session?.user?.email || ""),
        markEmailAsRead(email.id, session?.user?.email || ""),
        updateEmailStatus(email.id, "terminé", session?.user?.email || ""),
      ])
        .then(() => {
          // Dispatch status change event for other components
          window.dispatchEvent(
            new CustomEvent("status-changed", {
              detail: { emailId: email.id, status: "terminé" },
            }),
          )

          // Optional: Refresh the email list to ensure consistency
          if (onRefresh) {
            onRefresh()
          }
        })
        .catch((error) => {
          console.error("Error updating email status in background:", error)
          // If background update fails, show error but don't revert UI changes
          // since the user has already seen the success feedback
          toast({
            title: "Warning",
            description: "Email was marked as completed but there may have been a sync issue.",
            variant: "destructive",
          })
        })
    } catch (error) {
      console.error("Error marking email as no response needed:", error)
      toast({
        title: "Error",
        description: "Failed to mark email as completed.",
        variant: "destructive",
      })
    } finally {
      // Always close the modal after marking as handled
      if (onClose) onClose()
    }
  }, [email.id, session?.user?.email, onStatusChange, onClose, onRefresh, toast])

  const handleCategoryChange = useCallback(async (newCategory: string) => {
    if (onCategoryChange) {
      await onCategoryChange(email.id, newCategory)

      // Also save the category assignment persistently
      saveEmailCategory(email.id, newCategory, session?.user?.email || "")

      // ✅ Update local category in the UI
      email.category = newCategory
      const color = await getCategoryColor(newCategory, session?.user?.email || "")
      dispatch({ type: 'SET_DATA', payload: { categoryColor: color } })

      // ✅ Optional: Refresh UI if needed
      onRefresh?.()
    }
  }, [onCategoryChange, email.id, session?.user?.email])

  const handleNotesChange = useCallback(() => {
    dispatch({ type: 'SET_DATA', payload: { hasNotes: true } })
    onRefresh?.()
  }, [])

  // Handle status selection from modal - this will send the reply
  const handleStatusSelect = useCallback(async (status: EmailStatusType) => {
    await sendReplyWithStatus(status)
  }, [sendReplyWithStatus])

  // Handle status modal cancel
  const handleStatusCancel = useCallback(() => {
    dispatch({ type: 'SET_UI', payload: { showStatusModal: false } })
  }, [])

  // Memoized escape key handler to prevent re-creation on every render
  const handleEscape = useCallback((e: KeyboardEvent) => {
    if (e.key === "Escape") onClose()
  }, [onClose])

  useEffect(() => {
    console.log('🎯 EmailDetails: Adding escape key listener')
    window.addEventListener("keydown", handleEscape)
    return () => {
      console.log('🎯 EmailDetails: Removing escape key listener')
      window.removeEventListener("keydown", handleEscape)
    }
  }, [handleEscape])

  const handleSelectTemplate = useCallback((template: EmailTemplate) => {
    dispatch({ type: 'SET_FORM', payload: { replyBody: template.body } })
    dispatch({ type: 'SET_UI', payload: { showTemplates: false } })
  }, [])

  // Toggle templates visibility
  const toggleTemplates = useCallback(() => {
    dispatch({ type: 'TOGGLE_TEMPLATES' })
  }, [])

  // Memoized plain text extraction from email body
  const plainTextBody = useMemo(() => {
    return email.body?.replace(/<[^>]*>/g, "") || email.preview || ""
  }, [email.body, email.preview])

  // Load draft suggestion if category has it enabled - memoized to prevent re-renders
  const loadDraftSuggestion = useCallback(async () => {
    if (state.form.draftSuggestionLoaded || state.form.replyBody.trim()) return

    try {
      // First, check if there's a saved draft suggestion in the database
      const draftResponse = await fetch(`/api/emails/${email.id}/saved-draft`)
      
      if (draftResponse.ok) {
        const draftData = await draftResponse.json()
        
        if (draftData.hasSavedDraft && draftData.draftContent) {
          console.log(`✅ Loaded saved draft suggestion for category "${draftData.categoryName}"`)
          dispatch({ 
            type: 'SET_FORM', 
            payload: { 
              replyBody: draftData.draftContent,
              hasDraftSuggestion: true,
              draftSuggestionLoaded: true
            } 
          })

          toast({
            title: "Brouillon suggéré",
            description: `Un brouillon a été généré automatiquement pour la catégorie "${draftData.categoryName}".`,
          })
          return
        }
      }
      
      // If no saved draft, call the API to generate a new one
      const response = await fetch(`/api/emails/${email.id}/draft-suggestion`)
      
      if (!response.ok) {
        // If request fails, just mark as loaded to prevent retries
        dispatch({ type: 'SET_FORM', payload: { draftSuggestionLoaded: true } })
        return
      }

      const data = await response.json()

      if (data.hasDraftSuggestion && data.draftContent) {
        console.log(`✅ Loaded draft suggestion for category "${data.categoryName}"`)
        dispatch({ 
          type: 'SET_FORM', 
          payload: { 
            replyBody: data.draftContent,
            hasDraftSuggestion: true,
            draftSuggestionLoaded: true
          } 
        })

        toast({
          title: "Brouillon suggéré",
          description: `Un brouillon a été généré automatiquement pour la catégorie "${data.categoryName}".`,
        })
      } else {
        dispatch({ type: 'SET_FORM', payload: { draftSuggestionLoaded: true } })
      }
    } catch (error) {
      console.error("Error loading draft suggestion:", error)
      dispatch({ type: 'SET_FORM', payload: { draftSuggestionLoaded: true } })
    }
  }, [email.id, toast])

  // New function to generate AI suggestions - memoized to prevent re-renders
  const generateAISuggestion = useCallback(async () => {
    if (state.loading.isGeneratingAI) return

    dispatch({ type: 'SET_LOADING', payload: { isGeneratingAI: true } })
    try {

      const response = await fetch("/api/ai-suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          emailSubject: email.subject,
          emailSender: email.sender,
          emailBody: plainTextBody,
          emailCategory: email.category || null,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Failed to generate AI suggestion")
      }

      // Set the suggested reply in the textarea
      dispatch({ type: 'SET_FORM', payload: { replyBody: data.suggestedReply } })

      // Store templates used for context
      if (data.templatesUsed && data.templatesUsed.length > 0) {
        dispatch({
          type: 'SET_DATA',
          payload: { templatesUsed: data.templatesUsed }
        })
        dispatch({ type: 'SET_UI', payload: { showTemplateContext: true } })
      }

      toast({
        title: "AI Suggestion Generated",
        description: `Reply generated using ${data.templatesUsed?.length || 0} admin template(s) as context.`,
      })
    } catch (error) {
      console.error("Error generating AI suggestion:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to generate AI suggestion",
        variant: "destructive",
      })
    } finally {
      dispatch({ type: 'SET_LOADING', payload: { isGeneratingAI: false } })
    }
  }, [state.loading.isGeneratingAI, email.subject, email.sender, plainTextBody, email.category, toast])

  // Memoized formatted waiting time to prevent re-computation
  const formattedWaitingTime = useMemo(() => {
    try {
      return formatDistanceToNow(new Date(email.date), { addSuffix: true, locale: fr })
    } catch (error) {
      return "Unknown time"
    }
  }, [email.date])

  // Memoized function to get a preview of the template body
  const getTemplatePreview = useCallback((body: string, maxLength = 50) => {
    // Strip HTML tags to show clean text preview
    const cleanText = body.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim()
    if (cleanText.length <= maxLength) return cleanText
    return cleanText.substring(0, maxLength) + "..."
  }, [])

  // Format timestamp for conversation messages
  const formatTimestamp = useCallback((dateString: string) => {
    return new Date(dateString).toLocaleString("fr-FR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  }, [])

  // Memoized sender info extraction function
  const extractSenderInfo = useCallback((senderString: string) => {
    const match = senderString.match(/^(.+?)\s*<(.+?)>$/)
    if (match) {
      return {
        name: match[1].trim().replace(/^["']|["']$/g, ""), // Remove quotes
        email: match[2].trim(),
      }
    }
    return {
      name: senderString,
      email: senderString,
    }
  }, [])

  // Get appropriate file icon based on mime type
  const getFileIconElement = useCallback((mimeType: string, filename: string) => {
    const type = mimeType?.toLowerCase() || ''
    const name = filename?.toLowerCase() || ''

    if (type.includes('image/') || name.match(/\.(jpg|jpeg|png|gif|bmp|svg|webp)$/)) {
      return <FileImage className="h-4 w-4 text-blue-400" />
    }
    if (type.includes('spreadsheet') || type.includes('excel') || name.match(/\.(xlsx?|csv)$/)) {
      return <FileSpreadsheet className="h-4 w-4 text-green-400" />
    }
    if (type.includes('zip') || type.includes('archive') || name.match(/\.(zip|rar|7z|tar|gz)$/)) {
      return <FileArchive className="h-4 w-4 text-yellow-400" />
    }
    return <FileIcon className="h-4 w-4 text-gray-400" />
  }, [])

  // Get file type badge text based on mime type
  const getFileTypeBadgeText = useCallback((mimeType: string, filename: string): string => {
    if (mimeType.includes("pdf")) return "PDF"
    if (mimeType.includes("msword") || mimeType.includes("word")) return "DOC"
    if (mimeType.includes("spreadsheet") || mimeType.includes("excel")) return "XLSX"
    if (mimeType.includes("image")) return "Image"
    if (mimeType.includes("zip") || mimeType.includes("rar") || mimeType.includes("archive")) return "Archive"
    return mimeType.split("/")[1]?.toUpperCase() || "File"
  }, [])

  // Extract CC recipients for display - memoized to prevent re-computation
  const ccRecipients = useMemo(() => extractCCRecipients(email), [email])

  // Memoized email header component to prevent unnecessary re-renders
  const EmailHeader = useMemo(() => (
    <div className="flex items-start justify-between border-b border-[#2d3452] pb-3 mb-4">
      <div className="flex-1">
        <h2 className="text-xl font-bold mb-1 text-foreground">{email.subject}</h2>
        <div className="text-sm text-muted-foreground mb-1">
          <User2 className="inline mr-1 w-4 h-4" />
          {email.sender}
        </div>
        {/* Display CC recipients in header */}
        {ccRecipients && (
          <div className="text-sm text-muted-foreground mb-1">
            <Users className="inline mr-1 w-4 h-4" />
            CC: {ccRecipients}
          </div>
        )}
        <div className="flex items-center text-xs text-muted-foreground">
          <span className="mr-3">{new Date(email.date).toLocaleString()}</span>
          <span className="flex items-center">
            <Clock className="h-3.5 w-3.5 mr-1" />
            {formattedWaitingTime}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {onCategoryChange && categories && (
          <CategorySelector
            currentCategory={email.category || "autre"}
            onCategoryChange={handleCategoryChange}
            categories={categories}
          />
        )}
      </div>
    </div>
  ), [email, ccRecipients, formattedWaitingTime, onCategoryChange, handleCategoryChange, categories])

  // Memoized status badges component
  const StatusBadges = useMemo(() => (
    <div className="mb-4 flex flex-wrap gap-2">
      {state.data.emailStatus && <StatusBadge status={state.data.emailStatus} />}
      {email.transferred && <TransferredTag transferredAt={email.transferredAt} />}

      <Badge
        variant="outline"
        className={`${state.data.categoryColor.bg} ${state.data.categoryColor.text} border ${state.data.categoryColor.border}`}
      >
        <Tag className="h-3.5 w-3.5 mr-1" />
        {email.category}
      </Badge>

      <Badge variant="secondary" className="bg-secondary text-secondary-foreground">
        {email.priority}
      </Badge>
    </div>
  ), [state.data.emailStatus, state.data.categoryColor, email.transferred, email.transferredAt, email.category, email.priority])

  // Memoized template selector component
  const TemplateSelector = useMemo(() => {
    if (!state.ui.showTemplates) return null

    return (
      <div className="mb-4">
        <h5 className="text-sm font-medium text-muted-foreground mb-2">Saved Templates</h5>
        {state.data.templates.length === 0 ? (
          <div className="text-center py-3 bg-muted rounded-md border border-border text-muted-foreground">
            No templates yet. Create templates to use them in your replies.
          </div>
        ) : (
          <ScrollArea className="max-h-[200px]">
            <div className="flex flex-wrap gap-2">
              {state.data.templates.map((template) => (
                <div
                  key={template.id}
                  onClick={() => handleSelectTemplate(template)}
                  className="bg-card border border-border rounded-md p-2 cursor-pointer hover:bg-accent transition-colors w-[calc(33.33%-8px)]"
                >
                  <div className="flex items-start gap-2">
                    <FileText className="h-4 w-4 mt-0.5 text-blue-500 flex-shrink-0" />
                    <div className="overflow-hidden">
                      <div className="font-medium text-sm text-foreground truncate">{template.title}</div>
                      <div className="text-xs text-muted-foreground line-clamp-2">
                        {getTemplatePreview(template.body)}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        )}
      </div>
    )
  }, [state.ui.showTemplates, state.data.templates, handleSelectTemplate, getTemplatePreview])

  // Memoized template context component
  const TemplateContext = useMemo(() => {
    if (!state.ui.showTemplateContext || state.data.templatesUsed.length === 0) return null

    return (
      <div className="mb-4 p-3 bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 rounded-md">
        <h5 className="text-sm font-medium text-blue-900 dark:text-blue-100 mb-2 flex items-center">
          <Bot className="h-4 w-4 mr-2" />
          AI Context Templates Used
        </h5>
        <div className="space-y-2">
          {state.data.templatesUsed.map((template, index) => (
            <div key={index} className="text-xs">
              <div className="font-medium text-blue-800 dark:text-blue-200">
                {template.title}
                {template.category && (
                  <span className="ml-2 px-1.5 py-0.5 bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 rounded text-xs">
                    {template.category}
                  </span>
                )}
              </div>
              {template.contextGuidelines && (
                <div className="text-blue-600 dark:text-blue-400 mt-1">
                  Guidelines: {template.contextGuidelines}
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="text-xs text-blue-600 dark:text-blue-400 mt-2">
          These templates provided context to ensure the AI reply follows company standards.
        </div>
      </div>
    )
  }, [state.ui.showTemplateContext, state.data.templatesUsed])

  // Memoized attachment display component
  const AttachmentDisplay = useMemo(() => {
    if (state.form.attachments.length === 0) return null

    return (
      <div className="space-y-2">
        <h5 className="text-sm font-medium text-foreground">Attachments ({state.form.attachments.length})</h5>
        {state.form.attachments.map((file, index) => (
          <div
            key={index}
            className="flex items-center justify-between p-2 rounded-md border border-border bg-card"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 flex items-center justify-center bg-muted rounded flex-shrink-0">
                <FileIcon className="h-4 w-4 text-muted-foreground" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-sm text-foreground truncate" title={file.name}>
                  {file.name}
                </span>
                <span className="text-xs text-muted-foreground">
                  {(file.size / 1024).toFixed(1)} KB
                </span>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                dispatch({
                  type: 'SET_FORM',
                  payload: {
                    attachments: state.form.attachments.filter((_, i) => i !== index)
                  }
                })
              }}
              className="text-muted-foreground hover:text-red-400 p-1 h-auto"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
    )
  }, [state.form.attachments])

  // Gmail-style conversation thread component - memoized to prevent unnecessary re-renders
  const ConversationThreadComponent = useMemo(() => () => {
    // If we don't have conversation data yet, show a load button
    if (!state.data.conversationData && !state.loading.isLoadingReplies) {
      return (
        <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
          <div className="text-center mb-4">
            <MessageSquare className="h-12 w-12 mx-auto mb-2 text-muted-foreground" />
            <p className="text-sm">Load conversation to see replies</p>
          </div>
          <Button
            onClick={fetchReplies}
            variant="outline"
            size="sm"
            className="text-muted-foreground hover:text-foreground"
          >
            Load Conversation
          </Button>
        </div>
      )
    }

    if (state.loading.isLoadingReplies) {
      return (
        <div className="flex items-center justify-center py-8 text-muted-foreground">
          <div className="flex items-center gap-2">
            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-muted-foreground"></div>
            Loading conversation...
          </div>
        </div>
      )
    }

    // Use the email data from the API response instead of the clicked email
    // The API returns the chronologically first email as the "original"
    const originalEmailData = state.data.conversationData?.email || email
    const originalSender = extractSenderInfo(originalEmailData.sender)
    const myEmail = session?.user?.email || ""
    const ccRecipients = extractCCRecipients(originalEmailData)

    console.log("🎨 ConversationThreadComponent Render:")
    console.log("  - Original Email ID:", originalEmailData.id)
    console.log("  - Original Thread ID:", originalEmailData.threadId)
    console.log("  - Clicked Email ID:", email.id)
    console.log("  - All replies length:", state.data.allReplies?.length || 0)
    console.log("  - All replies:", state.data.allReplies)

    return (
      <div className="space-y-0">
        {/* Conversation header */}
        <div className="border-b border-border pb-4 mb-6">
          <h3 className="text-lg font-semibold text-foreground mb-1">{originalEmailData.subject}</h3>
          <div className="text-sm text-muted-foreground">
            {1 + (state.data.allReplies?.length || 0)} message{1 + (state.data.allReplies?.length || 0) > 1 ? "s" : ""} in this conversation
          </div>

          {/* Display CC recipients if available */}
          {ccRecipients && (
            <div className="text-xs text-muted-foreground mt-2 flex items-center gap-1">
              <Users className="h-3 w-3" />
              <span>CC: {ccRecipients}</span>
            </div>
          )}
        </div>

        {/* Messages thread with Gmail-style layout */}
        <div className="relative">
          {/* Original Email */}
          <div className="relative">
            {(state.data.allReplies?.length || 0) > 0 && <div className="absolute left-6 top-16 w-0.5 h-8 bg-border z-0"></div>}

            <div className="relative flex gap-4 pb-6">
              {/* Avatar with message number */}
              <div className="relative flex-shrink-0">
                <div className="w-12 h-12 rounded-full flex items-center justify-center text-sm font-medium shadow-sm bg-orange-500 text-white">
                  {originalSender.email.charAt(0).toUpperCase()}
                </div>
                <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-background border-2 border-border rounded-full flex items-center justify-center">
                  <span className="text-xs font-medium text-muted-foreground">1</span>
                </div>
              </div>

              {/* Message content */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-3">
                    <div>
                      <div className="font-medium text-foreground text-sm flex items-center gap-2">
                        {originalSender.name}
                        <span className="text-xs bg-orange-500/20 text-orange-500 px-2 py-0.5 rounded-full border border-orange-500/30">
                          Original
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground">{originalSender.email}</div>
                      {/* Show CC recipients for this message */}
                      {ccRecipients && (
                        <div className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                          <Users className="h-3 w-3" />
                          <span>CC: {ccRecipients}</span>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    <span>{formatTimestamp(originalEmailData.date)}</span>
                  </div>
                </div>

                <div className="border rounded-lg p-4 transition-all duration-200 bg-card border-border">
                  {/* Show clean content by default, with option to show quoted content */}
                  <div
                    className="text-sm leading-relaxed text-foreground email-content-wrapper"
                    style={{
                      color: "hsl(var(--foreground))",
                      lineHeight: "1.6",
                      fontSize: "14px",
                    }}
                    dangerouslySetInnerHTML={{
                      __html: originalEmailData.body || "<p><i>Email content not available</i></p>",
                    }}
                  />
                </div>

                {/* Display attachments for original email */}
                {Array.isArray(originalEmailData.attachments) && originalEmailData.attachments.length > 0 && (
                  <div className="mt-4">
                    <h5 className="text-sm font-medium text-[#e6e8f0] mb-2 flex items-center">
                      <Paperclip className="h-4 w-4 mr-1 text-[#a5adcb]" />
                      {originalEmailData.attachments.length} attachment{originalEmailData.attachments.length > 1 ? "s" : ""}
                    </h5>
                    <div className="space-y-2">
                      {originalEmailData.attachments.map((att: any, index: number) => (
                        <div
                          key={index}
                          className="flex items-center justify-between p-2 rounded-md border border-[#2d3452] bg-[#1a1f36]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-8 h-8 flex items-center justify-center bg-[#2d3452] rounded flex-shrink-0">
                              {getFileIconElement(att.mimeType, att.filename)}
                            </div>
                            <div className="flex flex-col min-w-0">
                              <span className="text-sm text-[#e6e8f0] truncate" title={att.filename}>
                                {att.filename}
                              </span>
                              <Badge
                                variant="secondary"
                                className="text-xs px-1 py-0 rounded-sm bg-[#373f5e] text-[#a5adcb] border-none w-fit"
                              >
                                {getFileTypeBadgeText(att.mimeType, att.filename)}
                              </Badge>
                            </div>
                          </div>
                          <a
                            href={`/api/download-attachment?accessToken=${accessToken}&messageId=${originalEmailData.id}&attachmentId=${att.attachmentId}&filename=${att.filename}`}
                            target="_blank"
                            download={att.filename}
                            rel="noopener noreferrer"
                            className="flex items-center text-sm text-[#3c7df7] hover:text-[#619eff] p-1 rounded-md hover:bg-[#2d3452]/70 transition-colors"
                            aria-label={`Download ${att.filename}`}
                          >
                            <Download className="h-4 w-4" />
                          </a>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* All Replies (Email replies + User replies) in chronological order */}
          {(state.data.allReplies || []).map((reply, index) => {
            const isLast = index === (state.data.allReplies?.length || 0) - 1
            const isEmailReply = reply.type === "email"
            const isUserReply = reply.type === "user"

            // Use the memoized extractSenderInfo function

            // Determine sender info and styling based on reply type and sender
            let senderInfo
            let avatarColor
            let badgeInfo
            let borderColor

            if (isEmailReply) {
              senderInfo = extractSenderInfo(reply.sender || "Unknown Sender")

              // Check if this email reply is actually from the user (sent via Gmail directly)
              const isFromUser = senderInfo.email === myEmail || reply.sender?.includes(myEmail)

              if (isFromUser) {
                // This is an email that the user sent directly via Gmail
                avatarColor = "bg-blue-600" // Different blue for direct Gmail replies
                badgeInfo = {
                  text: "Your Email Reply",
                  color: "bg-blue-600/20 text-blue-600 border-blue-600/30",
                }
                borderColor = "border-blue-600/30 bg-blue-600/5"
              } else {
                // This is an email reply from an external sender
                avatarColor = "bg-green-500" // Green for external email replies
                badgeInfo = {
                  text: "Email Reply",
                  color: "bg-green-500/20 text-green-500 border-green-500/30",
                }
                borderColor = "border-green-500/30 bg-green-500/5"
              }
            } else {
              // This is a reply sent through the app
              senderInfo = {
                name: session?.user?.name || "You",
                email: myEmail,
              }
              avatarColor = "bg-primary" // Primary blue for app replies
              badgeInfo = {
                text: "Your Reply",
                color: "bg-primary/20 text-primary border-primary/30",
              }
              borderColor = "border-primary/30 bg-primary/5"
            }

            const timestamp = isEmailReply ? reply.date : reply.createdAt

            return (
              <div key={`${reply.type}-${reply.id}`} className="relative">
                {!isLast && <div className="absolute left-6 top-16 w-0.5 h-8 bg-border z-0"></div>}

                <div className="relative flex gap-4 pb-6">
                  <div className="relative flex-shrink-0">
                    <div className={`w-12 h-12 rounded-full flex items-center justify-center text-sm font-medium shadow-sm text-white ${avatarColor}`}>
                      {senderInfo.email.charAt(0).toUpperCase()}
                    </div>
                    <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-background border-2 border-border rounded-full flex items-center justify-center">
                      <span className="text-xs font-medium text-muted-foreground">{index + 2}</span>
                    </div>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <div>
                          <div className="font-medium text-foreground text-sm flex items-center gap-2">
                            {senderInfo.name}
                            <span className={`text-xs px-2 py-0.5 rounded-full border ${badgeInfo.color}`}>
                              {badgeInfo.text}
                            </span>
                          </div>
                          <div className="text-xs text-muted-foreground">{senderInfo.email}</div>
                          {/* Show CC recipients for replies if available */}
                          {reply.cc && (
                            <div className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                              <Users className="h-3 w-3" />
                              <span>CC: {reply.cc}</span>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="text-xs text-muted-foreground flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        <span>{formatTimestamp(timestamp)}</span>
                      </div>
                    </div>

                    <div className={`border rounded-lg p-4 transition-all duration-200 shadow-sm ${borderColor}`}>
                      {/* Show clean content by default, with option to show quoted content */}
                      <div
                        className="text-sm leading-relaxed text-foreground email-content-wrapper"
                        style={{
                          color: "hsl(var(--foreground))",
                          lineHeight: "1.6",
                          fontSize: "14px",
                        }}
                        dangerouslySetInnerHTML={{
                          __html: reply.cleanBody || reply.body || "<p><i>No content available</i></p>",
                        }}
                      />

                      {/* Show quoted content toggle if there's quoted content */}
                      {reply.hasQuotedContent && (
                        <div className="mt-3 pt-3 border-t border-border/50">
                          <button
                            onClick={() => dispatch({
                              type: 'SET_UI',
                              payload: {
                                showQuotedContent: {
                                  ...state.ui.showQuotedContent,
                                  [reply.id]: !state.ui.showQuotedContent[reply.id]
                                }
                              }
                            })}
                            className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors"
                          >
                            {state.ui.showQuotedContent[reply.id] ? (
                              <>
                                <ChevronUp className="h-3 w-3" />
                                Hide quoted content
                              </>
                            ) : (
                              <>
                                <ChevronDown className="h-3 w-3" />
                                Show quoted content ({reply.conversationDepth} levels)
                              </>
                            )}
                          </button>

                          {state.ui.showQuotedContent[reply.id] && (
                            <div className="mt-2 p-2 bg-muted/30 rounded border-l-2 border-muted-foreground/30">
                              <div className="text-xs text-muted-foreground mb-1">Quoted content:</div>
                              <div
                                className="text-xs text-muted-foreground email-content-wrapper"
                                dangerouslySetInnerHTML={{
                                  __html: reply.body?.replace(reply.cleanBody || '', '').trim() || '<p><i>No quoted content available</i></p>',
                                }}
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Display attachments for replies */}
                    {Array.isArray(reply.attachments) && reply.attachments.length > 0 && (
                      <div className="mt-4">
                        <h5 className="text-sm font-medium text-foreground mb-2 flex items-center">
                          <Paperclip className="h-4 w-4 mr-1 text-muted-foreground" />
                          {reply.attachments.length} attachment{reply.attachments.length > 1 ? "s" : ""}
                        </h5>
                        <div className="space-y-2">
                          {reply.attachments.map((att: any, attIndex: number) => (
                            <div
                              key={attIndex}
                              className={`flex items-center justify-between p-2 rounded-md border ${isEmailReply
                                ? "border-green-500/30 bg-green-500/5"
                                : "border-primary/30 bg-primary/5"
                                }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <div className={`w-8 h-8 flex items-center justify-center rounded flex-shrink-0 ${isEmailReply
                                  ? "bg-green-500/20"
                                  : "bg-primary/20"
                                  }`}>
                                  {getFileIconElement(att.type || att.mimeType, att.name || att.filename)}
                                </div>
                                <div className="flex flex-col min-w-0">
                                  <span className="text-sm text-foreground truncate" title={att.name || att.filename}>
                                    {att.name || att.filename}
                                  </span>
                                  <Badge
                                    variant="secondary"
                                    className={`text-xs px-1 py-0 rounded-sm border-none w-fit ${isEmailReply
                                      ? "bg-green-500/20 text-green-500"
                                      : "bg-primary/20 text-primary"
                                      }`}
                                  >
                                    {getFileTypeBadgeText(att.type || att.mimeType, att.name || att.filename)}
                                  </Badge>
                                </div>
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                className={`p-1 h-auto ${isEmailReply
                                  ? "text-green-500 hover:text-green-400"
                                  : "text-primary hover:text-primary/80"
                                  }`}
                                onClick={() => {
                                  if (isEmailReply) {
                                    // For email attachments from Gmail, use the Gmail API download URL
                                    if (att.attachmentId) {
                                      const downloadUrl = `/api/download-attachment?accessToken=${accessToken}&messageId=${reply.id}&attachmentId=${att.attachmentId}&filename=${att.filename || att.name}`
                                      window.open(downloadUrl, '_blank')
                                    } else if (att.data) {
                                      // Fallback: use base64 data if available
                                      const link = document.createElement("a")
                                      link.href = `data:${att.mimeType || att.type};base64,${att.data}`
                                      link.download = att.filename || att.name
                                      link.click()
                                    }
                                  } else if (att.content) {
                                    // For user reply attachments, create download link for base64 content
                                    const link = document.createElement("a")
                                    link.href = `data:${att.type};base64,${att.content}`
                                    link.download = att.name
                                    link.click()
                                  }
                                }}
                              >
                                <Download className="h-4 w-4" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>



        {/* Conversation footer */}
        <div className="border-t border-border pt-4 mt-6 text-center">
          <div className="text-xs text-muted-foreground">
            End of conversation • {1 + (state.data.allReplies?.length || 0)} total message{1 + (state.data.allReplies?.length || 0) > 1 ? "s" : ""}
          </div>
        </div>
      </div>
    )
  }, [state.loading.isLoadingReplies, state.data.conversationData, state.data.allReplies, state.ui.showQuotedContent, session?.user?.email, accessToken, formatTimestamp, extractSenderInfo, extractCCRecipients, getFileIconElement, getFileTypeBadgeText])









  // Comprehensive cleanup on unmount
  useEffect(() => {
    return () => {
      console.log('🧹 EmailDetails: Component unmounting, performing final cleanup...')
      cleanup()
    }
  }, [cleanup])

  return (
    <>
      <Dialog open onOpenChange={onClose}>
        <DialogContent
          className="max-w-4xl max-h-screen overflow-y-auto bg-background border-border text-foreground"
          aria-describedby="email-details-description"
        >
          <DialogTitle className="sr-only">Email Details</DialogTitle>
          <DialogDescription id="email-details-description" className="sr-only">
            View and respond to email from {email.sender}
          </DialogDescription>

          <DialogClose asChild>
            <button
              className="absolute top-2 right-2 text-muted-foreground hover:text-foreground hover:bg-accent p-2 rounded-md"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </DialogClose>

          {EmailHeader}

          {/* Email Presence Indicator - Shows all users viewing this email */}
          <PresenceErrorBoundary fallback={PresenceErrorFallback}>
            {viewers.length > 0 && (
              <div className="mb-4">
                <PresenceIndicator
                  viewers={viewers}
                  variant="compact"
                  className="bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800"
                />
              </div>
            )}
          </PresenceErrorBoundary>

          <Tabs
            value={state.ui.activeTab}
            onValueChange={(value) => dispatch({ type: 'SET_UI', payload: { activeTab: value as "email" | "notes" | "replies" } })}
            className="w-full"
          >
            <TabsList className="w-full mb-4 bg-muted">
              <TabsTrigger
                value="email"
                className="flex-1 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              >
                <MessageSquare className="h-4 w-4 mr-2" />
                Conversation
              </TabsTrigger>
              <TabsTrigger
                value="notes"
                className="flex-1 data-[state=active]:bg-purple-600 data-[state=active]:text-white"
              >
                <StickyNote className="h-4 w-4 mr-2" />
                Notes {state.data.hasNotes && <span className="ml-1 text-xs bg-purple-600/20 px-1.5 py-0.5 rounded-full">•</span>}
              </TabsTrigger>
              <TabsTrigger
                value="replies"
                className="flex-1 data-[state=active]:bg-orange-500 data-[state=active]:text-white"
              >
                <Send className="h-4 w-4 mr-2" />
                Replies{" "}
                {state.loading.isLoadingReplies ? (
                  <div className="ml-1 animate-spin rounded-full h-3 w-3 border-b-2 border-current"></div>
                ) : (state.data.replies?.length || 0) > 0 ? (
                  <span className="ml-1 text-xs bg-orange-500/20 px-1.5 py-0.5 rounded-full">{state.data.replies?.length || 0}</span>
                ) : null}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="email" className="mt-0">
              {StatusBadges}

              {/* Always show conversation thread (with load button if needed) */}
              <ConversationThreadComponent />
              
              {/* Always show reply form */}
              <div className="border-t border-border pt-6 mt-6">
                        <div className="flex justify-between items-center mb-4">
                          <h4 className="font-medium text-foreground">Reply to Conversation</h4>
                          <div className="flex gap-2">
                            {/* Gmail Aliases Selector */}
                            {!aliasesLoading && aliases.length > 1 && (
                              <div className="flex items-center gap-2">
                                <label className="text-sm text-muted-foreground">From:</label>
                                <Select
                                  value={state.form.selectedAlias?.sendAsEmail || primaryAlias?.sendAsEmail || ""}
                                  onValueChange={(value) => {
                                    const alias = aliases.find(a => a.sendAsEmail === value)
                                    console.log("🔄 Email Details: Alias selected", value)
                                    dispatch({ type: 'SET_FORM', payload: { selectedAlias: alias || null } })
                                  }}
                                >
                                  <SelectTrigger className="w-[200px]">
                                    <SelectValue placeholder="Select alias" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {aliases.map((alias) => (
                                      <SelectItem
                                        key={alias.sendAsEmail}
                                        value={alias.sendAsEmail}
                                        disabled={alias.verificationStatus !== "accepted" && !alias.isPrimary}
                                      >
                                        {alias.displayName ? `${alias.displayName} <${alias.sendAsEmail}>` : alias.sendAsEmail}
                                        {alias.verificationStatus !== "accepted" && !alias.isPrimary && " (Not verified)"}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                            )}

                            {aliasesLoading && (
                              <div className="text-sm text-muted-foreground">Loading aliases...</div>
                            )}

                            {aliasesError && (
                              <div className="text-sm text-destructive">Failed to load aliases</div>
                            )}

                            <Button
                              variant="outline"
                              size="sm"
                              onClick={toggleTemplates}
                              className="border-border text-muted-foreground hover:bg-accent"
                            >
                              <FileText className="h-4 w-4 mr-2 text-orange-500" />
                              {state.ui.showTemplates ? "Hide Templates" : "Templates"}
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={generateAISuggestion}
                              disabled={state.loading.isGeneratingAI}
                              className="border-border text-muted-foreground hover:bg-accent"
                            >
                              <Bot className="h-4 w-4 mr-2 text-emerald-400" />
                              {state.loading.isGeneratingAI ? "Generating..." : "AI Suggestions"}
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => dispatch({ type: 'SET_UI', payload: { showAIPromptAssistant: true } })}
                              className="border-border text-muted-foreground hover:bg-accent"
                            >
                              <Sparkles className="h-4 w-4 mr-2 text-purple-500" />
                              AI Prompt
                            </Button>
                            {state.data.templatesUsed.length > 0 && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => dispatch({ type: 'TOGGLE_TEMPLATE_CONTEXT' })}
                                className="border-border text-muted-foreground hover:bg-accent"
                              >
                                <FileText className="h-4 w-4 mr-2 text-blue-500" />
                                Context ({state.data.templatesUsed.length})
                              </Button>
                            )}
                          </div>
                        </div>

                        {TemplateContext}

                        {TemplateSelector}

                        <div className="space-y-4">
                          {/* CC Field */}
                          <div>
                            <Input
                              placeholder="CC (optional)"
                              value={state.form.cc}
                              onChange={(e) => dispatch({ type: 'SET_FORM', payload: { cc: e.target.value } })}
                              className="bg-background border-border text-foreground placeholder:text-muted-foreground"
                            />
                          </div>

                          {/* File attachments display */}
                          {AttachmentDisplay}

                          <RichTextEditor
                            content={state.form.replyBody}
                            onChange={(content) => {
                              dispatch({ type: 'SET_FORM', payload: { replyBody: content } })
                              // Clear template context when user manually edits
                              if (state.data.templatesUsed.length > 0) {
                                dispatch({
                                  type: 'SET_DATA',
                                  payload: { templatesUsed: [] }
                                })
                                dispatch({
                                  type: 'SET_UI',
                                  payload: { showTemplateContext: false }
                                })
                              }
                            }}
                            placeholder="Write your reply to this conversation..."
                            className="min-h-[150px]"
                          />
                          <div className="text-xs text-muted-foreground">
                            Tip: Use Templates for quick responses or AI Suggestions for automated replies
                          </div>
                        </div>

                        <div className="flex gap-2 mt-4">
                          <Button
                            onClick={handleSendReply}
                            disabled={state.loading.isSending || !state.form.replyBody.trim()}
                            className="bg-primary hover:bg-primary/90"
                          >
                            <Send className="h-4 w-4 mr-2" />
                            {state.loading.isSending ? "Sending..." : "Send Reply"}
                          </Button>
                          <Button
                            variant="outline"
                            onClick={handleNoResponseNeeded}
                            className="border-border text-muted-foreground hover:bg-accent"
                          >
                            Pas besoin de réponse
                          </Button>
                          <Button
                            variant="outline"
                            onClick={() => dispatch({ type: 'SET_UI', payload: { showTransferModal: true } })}
                            className="border-border text-muted-foreground hover:bg-accent"
                          >
                            Transferer
                          </Button>
                          <Button
                            variant="outline"
                            onClick={() => {
                              const input = document.createElement("input")
                              input.type = "file"
                              input.multiple = true
                              input.accept = "*/*"
                              input.onchange = (e) => {
                                const files = Array.from((e.target as HTMLInputElement).files || [])
                                dispatch({
                                  type: 'SET_FORM',
                                  payload: {
                                    attachments: [...state.form.attachments, ...files]
                                  }
                                })
                              }
                              input.click()
                            }}
                            className="border-border text-muted-foreground hover:bg-accent"
                          >
                            <Paperclip className="h-4 w-4 mr-2" />
                            Attach Files
                          </Button>
                        </div>
                      </div>

              {/* Gmail-style Attachment Section Start */}
              {Array.isArray(email.attachments) && email.attachments.length > 0 && (
                <div className="mt-6 pt-4 border-t border-[#2d3452]">
                  <h4 className="text-base font-semibold text-[#e6e8f0] mb-3 flex items-center">
                    <Paperclip className="h-5 w-5 mr-2 text-[#a5adcb]" />
                    Attachments ({email.attachments.length})
                  </h4>
                  <div className="space-y-2">
                    {email.attachments.map((att, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between p-2.5 rounded-lg border border-[#2d3452] bg-[#252b43] hover:bg-[#1f263f] transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {att.mimeType.startsWith("image/") ? (
                            <img
                              src={att.downloadUrl || "/placeholder.svg"}
                              alt={`Preview of ${att.filename}`}
                              className="w-10 h-10 object-cover rounded border border-[#3c4257] flex-shrink-0 bg-gray-700"
                            />
                          ) : (
                            <div className="w-10 h-10 flex items-center justify-center bg-[#2d3452] rounded flex-shrink-0">
                              {getFileIconElement(att.mimeType, att.filename)}
                            </div>
                          )}
                          <div className="flex flex-col min-w-0">
                            <span className="font-bold text-sm text-[#e6e8f0] truncate" title={att.filename}>
                              {att.filename}
                            </span>
                          </div>
                          <Badge
                            variant="secondary"
                            className="text-xs px-1.5 py-0.5 rounded-sm bg-[#373f5e] text-[#a5adcb] border-none ml-2 flex-shrink-0"
                          >
                            {getFileTypeBadgeText(att.mimeType, att.filename)}
                          </Badge>
                        </div>
                        <a
                          href={`/api/download-attachment?accessToken=${accessToken}&messageId=${email.id}&attachmentId=${att.attachmentId}&filename=${att.filename}`}
                          target="_blank"
                          download={att.filename}
                          rel="noopener noreferrer"
                          className="flex items-center text-sm text-[#3c7df7] hover:text-[#619eff] ml-4 flex-shrink-0 p-2 rounded-md hover:bg-[#2d3452]/70 transition-colors"
                          aria-label={`Download ${att.filename}`}
                        >
                          <Download className="h-5 w-5" />
                          <span className="ml-1.5 hidden sm:inline">Download</span>
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {/* Attachment Section End */}

              {email.reply && (
                <div className="mt-4 p-4 rounded-md border border-[#2d3452] bg-[#1f263f] text-sm text-[#b8d4f0]">
                  <strong className="text-[#4fc3f7]">Réponse envoyée :</strong>
                  <p className="mt-2 whitespace-pre-wrap">{email.reply}</p>
                </div>
              )}

              {/* Only show reply form for single emails (no conversation thread) */}
              {(state.data.allReplies?.length || 0) === 0 && (
                <div className="mt-6 border-t border-[#2d3452] pt-4">
                  <div className="flex justify-between items-center mb-2">
                    <h4 className="font-medium text-[#e6e8f0]">Reply</h4>
                    <div className="flex gap-2">
                      {/* Gmail Aliases Selector */}
                      {!aliasesLoading && aliases.length > 1 && (
                        <div className="flex items-center gap-2">
                          <label className="text-sm text-muted-foreground">From:</label>
                          <select
                            value={state.form.selectedAlias?.sendAsEmail || primaryAlias?.sendAsEmail || ""}
                            onChange={(e) => {
                              const alias = aliases.find(a => a.sendAsEmail === e.target.value)
                              console.log("🔄 Email Details: Alias selected", e.target.value)
                              dispatch({ type: 'SET_FORM', payload: { selectedAlias: alias || null } })
                            }}
                            className="bg-background border border-border rounded px-2 py-1 text-sm relative z-50"
                          >
                            {aliases.map((alias) => (
                              <option
                                key={alias.sendAsEmail}
                                value={alias.sendAsEmail}
                                disabled={alias.verificationStatus !== "accepted" && !alias.isPrimary}
                              >
                                {alias.displayName ? `${alias.displayName} <${alias.sendAsEmail}>` : alias.sendAsEmail}
                                {alias.verificationStatus !== "accepted" && !alias.isPrimary && " (Not verified)"}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {aliasesLoading && (
                        <div className="text-sm text-muted-foreground">Loading aliases...</div>
                      )}

                      {aliasesError && (
                        <div className="text-sm text-destructive">Failed to load aliases</div>
                      )}

                    </div>
                  </div>


                </div>
              )}
            </TabsContent>

            <TabsContent value="notes" className="mt-0">
              <EmailNotes emailId={email.id} onNotesChange={handleNotesChange} />
            </TabsContent>

            <TabsContent value="replies" className="mt-0">
              {state.loading.isLoadingReplies ? (
                <div className="flex items-center justify-center h-40 text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-muted-foreground"></div>
                    Chargement des réponses...
                  </div>
                </div>
              ) : state.data.replies.length === 0 ? (
                <div className="flex items-center justify-center h-40 text-muted-foreground">Aucune réponse envoyée.</div>
              ) : (
                <div className="space-y-4 mt-2">
                  <div className="text-sm text-muted-foreground mb-3">
                    {state.data.replies.length} réponse{state.data.replies.length > 1 ? "s" : ""} envoyée{state.data.replies.length > 1 ? "s" : ""}
                  </div>
                  {state.data.replies.map((reply, index) => (
                    <div key={reply.id} className="border border-border bg-card text-foreground p-4 rounded-md">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
                        <Clock className="h-3 w-3" />
                        {formatTimestamp(reply.createdAt)}
                        <span className="ml-auto text-muted-foreground">Réponse #{index + 1}</span>
                        {reply.cc && (
                          <div className="flex items-center gap-1 ml-2">
                            <Users className="h-3 w-3" />
                            <span>CC: {reply.cc}</span>
                          </div>
                        )}
                      </div>
                      <div className="whitespace-pre-wrap text-sm leading-relaxed">{reply.body}</div>

                      {/* Display attachments for replies in the replies tab */}
                      {Array.isArray(reply.attachments) && reply.attachments.length > 0 && (
                        <div className="mt-3 pt-3 border-t border-border">
                          <div className="text-xs text-muted-foreground mb-2 flex items-center">
                            <Paperclip className="h-3 w-3 mr-1" />
                            {reply.attachments.length} attachment{reply.attachments.length > 1 ? "s" : ""}
                          </div>
                          <div className="space-y-1">
                            {reply.attachments.map((att: any, attIndex: number) => (
                              <div
                                key={attIndex}
                                className="flex items-center justify-between p-2 rounded border border-[#2d3452] bg-[#1a1f36]"
                              >
                                <div className="flex items-center gap-2">
                                  <div className="w-6 h-6 flex items-center justify-center bg-[#2d3452] rounded">
                                    {getFileIconElement(att.type, att.name)}
                                  </div>
                                  <span className="text-xs text-[#e6e8f0]">{att.name}</span>
                                </div>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="text-[#3c7df7] hover:text-[#619eff] p-1 h-auto"
                                  onClick={() => {
                                    const link = document.createElement("a")
                                    link.href = `data:${att.type};base64,${att.content}`
                                    link.download = att.name
                                    link.click()
                                  }}
                                >
                                  <Download className="h-3 w-3" />
                                </Button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>

          <TransferModal
            isOpen={state.ui.showTransferModal}
            onClose={() => dispatch({ type: 'SET_UI', payload: { showTransferModal: false } })}
            email={email}
            replies={state.data.replies}
            accessToken={accessToken}
          />

          <StatusSelectionModal
            isOpen={state.ui.showStatusModal}
            onStatusSelect={handleStatusSelect}
            onCancel={handleStatusCancel}
            isSending={state.loading.isSending}
          />

          <AIEmailPromptAssistant
            isOpen={state.ui.showAIPromptAssistant}
            onClose={() => dispatch({ type: 'SET_UI', payload: { showAIPromptAssistant: false } })}
            onGenerate={(generated) => {
              if (generated.body) {
                dispatch({ type: 'SET_FORM', payload: { replyBody: generated.body } })
              }
            }}
            context={{
              type: "reply",
              originalSubject: email.subject,
              originalSender: email.sender,
              originalBody: plainTextBody.substring(0, 500),
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  )
}

// Memoized export to prevent unnecessary re-renders from parent component changes
export default memo(EmailDetails)
