"use client"

import { useEffect, useState, useCallback, useRef, useMemo } from "react"
import { useEmailPolling } from "@/hooks/useEmailPolling"
import { useConditionalInterval } from "@/hooks/useConditionalInterval"
import { usePresenceCleanup } from "@/hooks/usePresenceCleanup"
import { useSession, signOut } from "next-auth/react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import {
  Inbox,
  Trash,
  Tag,
  RefreshCw,
  Mail,
  StickyNote,
  Plus,
  LogOut,
  BarChart,
  FileText,
  Send,
  SendHorizontal,
  Settings,
  CheckCircle,
  Clock,
} from "lucide-react"
import EmailList from "@/components/email-list"
import NotesView from "@/components/notes-view"
import { useToast } from "@/hooks/use-toast"
import type { Email } from "@/lib/types"
import type { EmailCategory } from "@/lib/types"
import type { EmailStatusType } from "@/lib/types"
import { getAllEmailStatuses } from "@/lib/email-storage"
import { getAllEmailStatusData, getEmailsWithNotes } from "@/lib/email-status"
import { useTheme } from "next-themes"
import { ThemeToggle } from "@/components/ui/theme-toggle"
import { getStoredCategories, type CategoryWithColor } from "@/lib/category-manager"
import { PROTECTED_CATEGORIES } from "@/lib/category-constants"
import { getAllEmailCategories } from "@/lib/email-category-storage"
import { requestCache, cacheKeys, cacheTTL } from "@/lib/request-cache"
import AddCategoryModal from "./add-category-modal"
import DeleteCategoryModal from "./delete-category-modal"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import AccountSwitcher, { type UserAccount } from "./account-switcher"
import {
  getStoredAccounts,
  addOrUpdateAccount,
  setActiveAccount,
  getActiveAccount,
  removeAccount as removeStoredAccount,
  clearUserData,
  refreshAccountToken,
  isTokenExpired,
  clearAllAccountsData,
} from "@/lib/account-manager"
import StatisticsView from "./statistics-view"
import { EmailStatistics } from "./email-statistics"
import CategoryTagManager from "@/components/category-tag-manager"
import TemplateManagement from "./template-management"
import EmailDetails from "./email-details"
import SignatureSettings from "./signature-settings"
import { useRouter } from "next/navigation"
import { ComposeEmailCard } from "@/components/compose-email"
import { useEmailCount } from "@/hooks/useEmailCount"
import { useAgentPermissions } from "@/hooks/use-agent-permissions"
import type { AgentTokenData } from "@/lib/agent-token"

// ✅ FIXED: Improved Gmail-style thread grouping function
const groupEmailsByThread = (emails: Email[], userEmail: string): Email[] => {
  const threadMap = new Map<string, Email[]>()

  // Group emails by threadId
  emails.forEach((email) => {
    const threadId = email.threadId || email.id
    if (!threadMap.has(threadId)) {
      threadMap.set(threadId, [])
    }
    threadMap.get(threadId)!.push(email)
  })

  // ✅ Return only ONE email per thread (Gmail-style)
  const threadsArray: Email[] = []
  threadMap.forEach((threadEmails) => {
    // Sort emails chronologically (oldest first)
    const sortedEmails = threadEmails.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())

    // ✅ Find the original email (prioritize external senders)
    const externalEmails = sortedEmails.filter((email) => !email.sender.toLowerCase().includes(userEmail.toLowerCase()))

    // Use external email as original, or first chronological if all are from user
    const originalEmail = externalEmails.length > 0 ? externalEmails[0] : sortedEmails[0]

    // ✅ Calculate thread metadata
    const threadSize = threadEmails.length
    const hasReplies = threadSize > 1

    // ✅ Update subject to show "Re:" if there are replies
    let displaySubject = originalEmail.subject
    if (hasReplies && !displaySubject.toLowerCase().startsWith("re:")) {
      displaySubject = `Re: ${displaySubject}`
    }

    // ✅ Create the thread representative email
    const threadEmail = {
      ...originalEmail,
      subject: displaySubject,
      replyCount: threadSize - 1,
      threadSize: threadSize,
      isThreaded: hasReplies,
    }

    threadsArray.push(threadEmail)
  })

  return threadsArray
}

const fetchEmails = async (accessToken?: string, refresh = false, userEmail?: string): Promise<Email[]> => {
  if (!accessToken) {
    throw new Error("No access token provided")
  }

  const options: RequestInit = {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  }

  const url = `/api/emails?refresh=${refresh}&maxPages=50`

  const res = await fetch(url, options)

  if (!res.ok) {
    throw new Error(`Failed to fetch emails: ${res.statusText}`)
  }

  const data = await res.json()

  // ✅ FIXED: Now properly group emails by thread and return only one per thread
  const allEmails = data.emails || []

  if (!userEmail) {
    return allEmails // Fallback if no userEmail provided
  }

  // ✅ Use the improved grouping function
  return groupEmailsByThread(allEmails, userEmail)
}

export default function Dashboard({ session, agentTokenData }: { session?: any; agentTokenData?: AgentTokenData | null }) {
  const { data: sessionData } = useSession()
  const { toast } = useToast()
  const { setTheme } = useTheme()
  const agentPermissions = useAgentPermissions()
  
  const [emails, setEmails] = useState<Email[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSyncing, setIsSyncing] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false) // Separate loading state for refresh button
  const [activeFilter, setActiveFilter] = useState("inbox")
  const [activeCategory, setActiveCategory] = useState<EmailCategory | null>(null)
  const [activeStatus, setActiveStatus] = useState<EmailStatusType | null>(null)
  const [emailStatuses, setEmailStatuses] = useState<Record<string, boolean>>({})
  const [emailStatusData, setEmailStatusData] = useState<
    Record<string, { status: EmailStatusType; hasNotes: boolean; isRead: boolean }>
  >({})
  const [categories, setCategories] = useState<CategoryWithColor[]>([])
  const [isAddCategoryModalOpen, setIsAddCategoryModalOpen] = useState(false)
  const [categoryToDelete, setCategoryToDelete] = useState<string | null>(null)
  const [selectedEmail, setSelectedEmail] = useState<Email | null>(null)
  const [emailsWithNotes, setEmailsWithNotes] = useState<string[]>([])
  const [accounts, setAccounts] = useState<UserAccount[]>([])
  const [currentAccount, setCurrentAccount] = useState<UserAccount | null>(null)
  const [isAccountSwitching, setIsAccountSwitching] = useState(false)
  const [activeTab, setActiveTab] = useState<string>("emails")
  const [emailsWithReplies, setEmailsWithReplies] = useState<string[]>([])
  const [processingStatus, setProcessingStatus] = useState<{
    queueSize: number
    isProcessing: boolean
  }>({ queueSize: 0, isProcessing: false })
  const [isComposeOpen, setIsComposeOpen] = useState(false)
  const router = useRouter()
  // Auto-refresh timer for statistics
  const autoRefreshTimerRef = useRef<NodeJS.Timeout | null>(null)
  // Ref to EmailList for triggering refresh
  const emailListRef = useRef<{ refresh: () => Promise<void> } | null>(null)

  // Get total email count from API
  const { count: totalEmailCount, isLoading: isCountLoading } = useEmailCount()
  const [lazyLoadingTotalCount, setLazyLoadingTotalCount] = useState<number | null>(null)

  // Separate counts for each filter
  const [filterCounts, setFilterCounts] = useState<Record<string, number>>({
    inbox: 0,
    sent: 0,
    replies: 0,
    handled: 0,
    en_attente_client: 0, // NEW: Add count for en attente client
  })

  // Category counts from API
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({})



  // Load counts for all filters - WITHOUT CACHING for real-time accuracy
  const loadFilterCounts = useCallback(async () => {
    if (!currentAccount) return

    try {
      // ✅ FIXED: No caching - always fetch fresh counts from database
      const [inboxCount, sentCount, handledCount, repliesCount, enAttenteClientCount] = await Promise.all([
        fetch(`/api/emails/count?filter=inbox&t=${Date.now()}`, { credentials: "include" })
          .then(r => r.json())
          .then(data => data.count || 0),
        fetch(`/api/emails/count?filter=sent&t=${Date.now()}`, { credentials: "include" })
          .then(r => r.json())
          .then(data => data.count || 0),
        fetch(`/api/emails/count?filter=handled&t=${Date.now()}`, { credentials: "include" })
          .then(r => r.json())
          .then(data => data.count || 0),
        fetch(`/api/emails/count?filter=replies&t=${Date.now()}`, { credentials: "include" })
          .then(r => r.json())
          .then(data => data.count || 0),
        fetch(`/api/emails/count?filter=en_attente_client&t=${Date.now()}`, { credentials: "include" })
          .then(r => r.json())
          .then(data => data.count || 0),
      ])

      setFilterCounts({
        inbox: inboxCount,
        sent: sentCount,
        replies: repliesCount,
        handled: handledCount,
        en_attente_client: enAttenteClientCount,
      })

      console.log("✅ Filter counts loaded (real-time)", {
        inboxCount,
        sentCount,
        repliesCount,
        handledCount,
        enAttenteClientCount,
      })
    } catch (error) {
      console.error("Error loading filter counts:", error)
    }
  }, [currentAccount])

  // Load category counts from API - WITHOUT CACHING for real-time accuracy
  const loadCategoryCounts = useCallback(async () => {
    if (!currentAccount) return

    try {
      // ✅ FIXED: Add timestamp to bypass cache
      const response = await fetch(`/api/email-categories/count?t=${Date.now()}`, { credentials: "include" })
      if (response.ok) {
        const data = await response.json()
        setCategoryCounts(data.counts || {})
        console.log("✅ Category counts loaded (real-time)", data.counts)
      }
    } catch (error) {
      console.error("Error loading category counts:", error)
    }
  }, [currentAccount])

  // Load filter counts when account changes - IMMEDIATE loading for accuracy
  useEffect(() => {
    if (currentAccount) {
      // ✅ FIXED: Load counts immediately without delay
      loadFilterCounts()
      loadCategoryCounts()
    }
  }, [currentAccount, loadFilterCounts, loadCategoryCounts])

  // ✅ NEW: Auto-refresh counts every 5 seconds for real-time accuracy
  useEffect(() => {
    if (!currentAccount) return

    const interval = setInterval(() => {
      loadFilterCounts()
      loadCategoryCounts()
    }, 5000) // Refresh every 5 seconds

    return () => clearInterval(interval)
  }, [currentAccount, loadFilterCounts, loadCategoryCounts])

  // Define loadEmailStatuses first to avoid circular reference - OPTIMIZED with caching
  const loadEmailStatuses = useCallback(async () => {
    if (!currentAccount) return

    try {
      // OPTIMIZATION: Use request cache for status data
      const [allStatuses, allStatusData] = await Promise.all([
        requestCache.request(
          cacheKeys.emailStatus(currentAccount.email) + ":statuses",
          () => getAllEmailStatuses(currentAccount.email),
          { ttl: cacheTTL.status },
        ),
        requestCache.request(
          cacheKeys.emailStatus(currentAccount.email) + ":data",
          () => getAllEmailStatusData(currentAccount.email),
          { ttl: cacheTTL.status },
        ),
      ])

      const statusMap: Record<string, boolean> = {}
      Object.entries(allStatuses).forEach(([emailId, status]) => {
        statusMap[emailId] = status
      })
      setEmailStatuses(statusMap)

      const statusDataMap: Record<string, { status: EmailStatusType; hasNotes: boolean; isRead: boolean }> = {}
      Object.entries(allStatusData).forEach(([emailId, data]) => {
        statusDataMap[emailId] = {
          status: data.status,
          hasNotes: data.notes && data.notes.length > 0,
          isRead: data.isRead || false,
        }
      })
      setEmailStatusData(statusDataMap)

      console.log("✅ CACHED: Email statuses loaded")
    } catch (error) {
      console.error("Error loading email statuses:", error)
    }
  }, [currentAccount])

  // Intensive monitoring for when new emails are being processed
  const intensiveMonitoringRef = useRef<NodeJS.Timeout | null>(null)
  const intensiveMonitoringCountRef = useRef(0)

  const startIntensiveProcessingMonitoring = useCallback(() => {
    // Clear any existing intensive monitoring
    if (intensiveMonitoringRef.current) {
      clearInterval(intensiveMonitoringRef.current)
    }

    console.log("🔍 Starting intensive processing monitoring for new emails...")
    intensiveMonitoringCountRef.current = 0

    // Check every 1 second for up to 30 seconds when new emails are detected
    intensiveMonitoringRef.current = setInterval(async () => {
      intensiveMonitoringCountRef.current++

      try {
        const response = await fetch("/api/emails/processing-status")
        if (response.ok) {
          const status = await response.json()
          const newProcessingStatus = {
            queueSize: status.queueSize || 0,
            isProcessing: status.isProcessing || false,
          }

          // If processing is complete, refresh and stop intensive monitoring
          if (!newProcessingStatus.isProcessing && newProcessingStatus.queueSize === 0) {
            console.log("🔄 Intensive monitoring: Processing completed, refreshing email list...")

            // Refresh the email list to show updated categories
            if (emailListRef.current) {
              emailListRef.current.refresh()
            }

            // Also refresh category counts
            loadCategoryCounts()

            // Stop intensive monitoring
            if (intensiveMonitoringRef.current) {
              clearInterval(intensiveMonitoringRef.current)
              intensiveMonitoringRef.current = null
            }
            console.log("✅ Intensive monitoring stopped - processing complete")
          }

          setProcessingStatus(newProcessingStatus)
        }
      } catch (error) {
        console.error("Error in intensive processing monitoring:", error)
      }

      // Stop intensive monitoring after 30 checks (30 seconds)
      if (intensiveMonitoringCountRef.current >= 30) {
        if (intensiveMonitoringRef.current) {
          clearInterval(intensiveMonitoringRef.current)
          intensiveMonitoringRef.current = null
        }
        console.log("⏰ Intensive monitoring stopped - timeout reached")
      }
    }, 1000)
  }, [loadCategoryCounts])

  // Memoize callbacks to prevent infinite re-renders
  const handleNewEmails = useCallback(
    async (count: number) => {
      console.log(`📧 Dashboard: ${count} new emails detected, refreshing...`)
      // Refresh the email list when new emails are detected
      const refreshPromises = []

      if (emailListRef.current) {
        refreshPromises.push(emailListRef.current.refresh())
      }

      // Also refresh filter counts
      refreshPromises.push(loadFilterCounts(), loadCategoryCounts())

      try {
        await Promise.all(refreshPromises)

        // Start monitoring processing status more frequently for new emails
        // This ensures we catch when processing completes quickly
        startIntensiveProcessingMonitoring()
      } catch (error) {
        console.error("Error during automatic refresh:", error)
      }
    },
    [loadFilterCounts, loadCategoryCounts, startIntensiveProcessingMonitoring],
  )

  const handlePollingError = useCallback((error: Error) => {
    console.error("Email polling error:", error)
  }, [])

  // Email polling for automatic new email detection
  const emailPolling = useEmailPolling({
    enabled: !!currentAccount && !isLoading,
    interval: 30000, // Check every 30 seconds
    onNewEmails: handleNewEmails,
    onError: handlePollingError,
  })

  // Listen for status changes and update filter counts immediately
  useEffect(() => {
    const handleStatusChange = (event: CustomEvent) => {
      const { emailId, status, previousStatus } = event.detail

      console.log(`🔄 Status changed for email ${emailId}: ${previousStatus || "unknown"} → ${status}`)

      // ✅ NEW: Immediately update emailStatusData to trigger re-render
      setEmailStatusData((prev) => ({
        ...prev,
        [emailId]: {
          ...prev[emailId],
          status,
          hasNotes: prev[emailId]?.hasNotes || false,
          isRead: prev[emailId]?.isRead || false,
        },
      }))

      // ✅ FIXED: Refresh counts from database immediately for accuracy
      loadFilterCounts()
      loadCategoryCounts()

      // ✅ NEW: Dispatch custom event to notify other components of the change
      window.dispatchEvent(
        new CustomEvent("filter-counts-updated", {
          detail: { emailId, status, previousStatus },
        }),
      )
    }

    const handleEmailSent = (event: CustomEvent) => {
      console.log("Email sent event received:", event.detail)

      // ✅ FIXED: Refresh counts from database for accuracy
      loadFilterCounts()
      loadCategoryCounts()

      // Refresh email lists to include the new sent email
      // Skip refreshing emails - let EmailList handle it with lazy loading
      loadEmailStatuses()
    }

    const handleNewEmailsDetected = (event: CustomEvent) => {
      console.log("New emails detected event received:", event.detail)
      // Reset the new email count in the polling hook
      emailPolling.resetNewEmailCount()
    }

    const handleCategoryCountsChanged = (event: CustomEvent) => {
      console.log("Category counts changed event received:", event.detail)
      // Refresh category counts
      loadCategoryCounts()
    }

    const handleEmailProcessingComplete = (event: CustomEvent) => {
      console.log("Email processing complete event received:", event.detail)
      // Refresh email list and category counts when processing completes
      if (emailListRef.current) {
        emailListRef.current.refresh()
      }
      loadCategoryCounts()

      // Stop intensive monitoring if it's running
      if (intensiveMonitoringRef.current) {
        clearInterval(intensiveMonitoringRef.current)
        intensiveMonitoringRef.current = null
        console.log("✅ Intensive monitoring stopped - processing complete event received")
      }
    }

    // Handle individual email processing completion
    const handleEmailProcessed = (e: CustomEvent) => {
      console.log(`📧 Dashboard: Email ${e.detail.emailId} processed, refreshing category counts`)
      // Refresh category counts when individual emails are processed
      loadCategoryCounts()
    }

    // ✅ NEW: Handle filter count updates from other components
    const handleFilterCountsUpdated = (event: CustomEvent) => {
      console.log("Filter counts updated event received:", event.detail)
      // This ensures all components stay in sync
    }

    window.addEventListener("status-changed", handleStatusChange as EventListener)
    window.addEventListener("email-sent", handleEmailSent as EventListener)
    window.addEventListener("new-emails-detected", handleNewEmailsDetected as EventListener)
    window.addEventListener("category-counts-changed", handleCategoryCountsChanged as EventListener)
    window.addEventListener("email-processing-complete", handleEmailProcessingComplete as EventListener)
    window.addEventListener("email-processed", handleEmailProcessed as EventListener)
    // ✅ NEW: Add listener for filter count updates
    window.addEventListener("filter-counts-updated", handleFilterCountsUpdated as EventListener)

    return () => {
      window.removeEventListener("status-changed", handleStatusChange as EventListener)
      window.removeEventListener("email-sent", handleEmailSent as EventListener)
      window.removeEventListener("new-emails-detected", handleNewEmailsDetected as EventListener)
      window.removeEventListener("category-counts-changed", handleCategoryCountsChanged as EventListener)
      window.removeEventListener("email-processing-complete", handleEmailProcessingComplete as EventListener)
      window.removeEventListener("email-processed", handleEmailProcessed as EventListener)
      // ✅ NEW: Remove listener for filter count updates
      window.removeEventListener("filter-counts-updated", handleFilterCountsUpdated as EventListener)
    }
  }, [loadEmailStatuses, emailPolling.resetNewEmailCount, loadCategoryCounts, loadFilterCounts, activeFilter])

  // ✅ OPTIMIZED: Priority-based loading - emails first, then background data
  const loadEmails = useCallback(
    async (refresh = false) => {
      if (!currentAccount) return

      setIsLoading(true)
      // ❌ REMOVED: setEmails([]) // Clear previous emails immediately

      try {
        // PRIORITY 1: Load emails immediately and display them
        console.log("🚀 PRIORITY: Loading emails first...")
        const data = await fetchEmails(currentAccount.accessToken, refresh, currentAccount.email)

        // Apply stored categories to emails (quick operation)
        const storedCategories = await getAllEmailCategories(currentAccount.email)
        const updatedEmails = data.map((email) => {
          const storedCategory = storedCategories[email.id]
          if (storedCategory) {
            return { ...email, category: storedCategory }
          }
          return email
        })

        // Set emails immediately so they display
        setEmails(updatedEmails)
        setIsLoading(false) // Stop loading state so emails show immediately
        console.log("✅ PRIORITY: Emails loaded and displayed!")

        // PRIORITY 2: Load background data without blocking UI
        console.log("🔄 BACKGROUND: Loading status data...")
        setTimeout(async () => {
          try {
            await loadEmailStatuses()
            console.log("✅ BACKGROUND: Status data loaded!")
          } catch (error) {
            console.error("Error loading email statuses in background:", error)
          }
        }, 100) // Small delay to ensure emails render first
      } catch (error) {
        console.error("Error loading emails:", error)
        toast({
          title: "Error",
          description: "Failed to load emails. Please try again.",
          variant: "destructive",
        })

        // Check if token expired
        if (currentAccount && isTokenExpired(currentAccount)) {
          toast({
            title: "Session Expired",
            description: "Your session has expired. Please refresh the page to log in again.",
            variant: "destructive",
          })
        }
        setIsLoading(false)
      }
    },
    [currentAccount, toast, loadEmailStatuses],
  )

  // Initialize accounts on first load
  useEffect(() => {
    async function initializeAccounts() {
      if (!session?.user?.email || !session?.accessToken) return

      try {
        setIsLoading(true)

        const initialAccount: UserAccount = {
          email: session.user.email,
          name: session.user.name || undefined,
          image: session.user.image || undefined,
          accessToken: session.accessToken,
          refreshToken: session.refreshToken,
          expiresAt: session.expiresAt,
          active: true,
        }

        // Get stored accounts
        const storedAccounts = getStoredAccounts()

        // Fetch all accounts from database
        let allDbAccounts: any[] = []
        try {
          // Removed verbose logging
          const response = await fetch("/api/accounts/list")
          if (response.ok) {
            const data = await response.json()
            allDbAccounts = data.accounts
          } else {
            // Only log critical errors
            if (response.status !== 401 && response.status !== 403) {
              console.error("Failed to fetch accounts, status:", response.status)
            }
            
            // If it's an authorization error, redirect to login
            if (response.status === 401 || response.status === 403) {
              window.location.href = "/agent/login"
              return
            }
          }
        } catch (error) {
          console.error("Error fetching accounts from database:", error)
        }

        // Merge database accounts with stored accounts
        const mergedAccounts: UserAccount[] = allDbAccounts.map((dbAccount: any) => {
          const storedAccount = storedAccounts.find((acc: UserAccount) => acc.email === dbAccount.email)
          return {
            email: dbAccount.email,
            name: dbAccount.name || storedAccount?.name || undefined,
            image: storedAccount?.image || undefined,
            accessToken: storedAccount?.accessToken || "",
            refreshToken: storedAccount?.refreshToken || undefined,
            expiresAt: storedAccount?.expiresAt || undefined,
            active: storedAccount?.active || false
          }
        })

        // Add any stored accounts that aren't in the database (might be local only)
        const localOnlyAccounts = storedAccounts.filter((storedAccount: UserAccount) => 
          !allDbAccounts.some((dbAccount: any) => dbAccount.email === storedAccount.email)
        )

        const allAccounts = [...mergedAccounts, ...localOnlyAccounts]
        console.log("All accounts after merge:", allAccounts)

        if (allAccounts.length === 0) {
          // First time login, add the current account
          const updatedAccounts = addOrUpdateAccount(initialAccount)
          setAccounts(updatedAccounts)
          setCurrentAccount(initialAccount)

          // Set as active account
          setActiveAccount(initialAccount.email)
        } else {
          // Check if this account exists
          const existingAccount = allAccounts.find((acc) => acc.email === initialAccount.email)

          if (existingAccount) {
            // Update the access token
            const updatedAccount = {
              ...existingAccount,
              accessToken: initialAccount.accessToken,
              name: initialAccount.name || existingAccount.name,
              image: initialAccount.image || existingAccount.image,
              expiresAt: initialAccount.expiresAt || existingAccount.expiresAt,
            }

            const updatedAccounts = addOrUpdateAccount(updatedAccount)
            
            // Update the merged accounts with the updated account
            const finalAccounts = allAccounts.map(acc => 
              acc.email === updatedAccount.email ? updatedAccount : acc
            )
            
            setAccounts(finalAccounts)

            // Get the active account
            const activeAccount = getActiveAccount()

            if (activeAccount) {
              // Check if token needs refresh
              if (isTokenExpired(activeAccount)) {
                const refreshedAccount = await refreshAccountToken(activeAccount.email)
                if (refreshedAccount) {
                  setCurrentAccount(refreshedAccount)
                } else {
                  // If refresh failed, use the current session account
                  setCurrentAccount(updatedAccount)
                  setActiveAccount(updatedAccount.email)
                }
              } else {
                setCurrentAccount(activeAccount)
              }
            } else {
              // No active account, use the current session account
              setCurrentAccount(updatedAccount)
              setActiveAccount(updatedAccount.email)
            }
          } else {
            // Add this account
            const updatedAccounts = addOrUpdateAccount(initialAccount)
            
            // Update the merged accounts with the new account
            const finalAccounts = [...allAccounts, initialAccount]
            setAccounts(finalAccounts)

            // Get the active account
            const activeAccount = getActiveAccount()

            if (activeAccount) {
              // Check if token needs refresh
              if (isTokenExpired(activeAccount)) {
                const refreshedAccount = await refreshAccountToken(activeAccount.email)
                if (refreshedAccount) {
                  setCurrentAccount(refreshedAccount)
                } else {
                  // If refresh failed, use the current session account
                  setCurrentAccount(initialAccount)
                  setActiveAccount(initialAccount.email)
                }
              } else {
                setCurrentAccount(activeAccount)
              }
            } else {
              // No active account, use the current session account
              setCurrentAccount(initialAccount)
              setActiveAccount(initialAccount.email)
            }
          }
        }
      } catch (error) {
        console.error("Error initializing accounts:", error)
        toast({
          title: "Error",
          description: "Failed to initialize accounts. Please try refreshing the page.",
          variant: "destructive",
        })
      } finally {
        setIsLoading(false)
      }
    }

    initializeAccounts()
  }, [session, toast])

  // Set up auto-refresh timer for statistics and access verification
  useEffect(() => {
    // Clear any existing timer
    if (autoRefreshTimerRef.current) {
      clearInterval(autoRefreshTimerRef.current)
    }

    // Set up new timer to refresh statistics every 2 minutes (reduced from 30s)
    autoRefreshTimerRef.current = setInterval(async () => {
      // Only refresh if we have a current account and are not already loading
      if (currentAccount && !isLoading && !isSyncing) {
        // Verify agent still has access to the current account (silently)
        try {
          const response = await fetch("/api/accounts/list")
          if (!response.ok && (response.status === 401 || response.status === 403)) {
            // Agent no longer has access, redirect to login
            window.location.href = "/agent/login"
            return
          }
        } catch (error) {
          // Silent error handling - only log critical errors
        }
        
        // Refresh email statuses
        loadEmailStatuses()
      }
    }, 120000) // 2 minutes (reduced from 30s)

    // Clean up on unmount
    return () => {
      if (autoRefreshTimerRef.current) {
        clearInterval(autoRefreshTimerRef.current)
      }
    }
  }, [currentAccount, isLoading, isSyncing, loadEmailStatuses])



  // Load emails when current account changes - PRIORITY LOADING
  useEffect(() => {
    if (currentAccount) {
      // Skip loading emails here - let EmailList handle it with lazy loading
      // loadEmails()


    }


  }, [currentAccount])

  // Load categories for the current account - BACKGROUND LOADING
  useEffect(() => {
    if (!currentAccount) return

    const loadCategories = async () => {
      try {
        // Use user-scoped key for categories
        const storedCategories = await getStoredCategories(currentAccount.email)
        setCategories(storedCategories)
      } catch (error) {
        console.error("Error loading categories:", error)
      }
    }

    // BACKGROUND: Load categories after emails are displayed
    setTimeout(loadCategories, 300)

    // Listen for changes
    const handleCategoriesChange = () => loadCategories()
    const handleAccountChange = (e: Event) => {
      const customEvent = e as CustomEvent
      if (customEvent.detail === currentAccount.email) {
        loadCategories()
      }
    }

    window.addEventListener("categories-changed", handleCategoriesChange)
    window.addEventListener("account-changed", handleAccountChange)

    return () => {
      window.removeEventListener("categories-changed", handleCategoriesChange)
      window.removeEventListener("account-changed", handleAccountChange)
    }
  }, [currentAccount])

  // Load emails with notes for the current account - BACKGROUND LOADING
  useEffect(() => {
    if (!currentAccount) return

    const loadNotesData = async () => {
      try {
        // Force a fresh fetch of emails with notes
        const emailIds = await getEmailsWithNotes(currentAccount.email)
        console.log(`Dashboard: Loaded ${emailIds.length} emails with notes for ${currentAccount.email}`, emailIds)
        setEmailsWithNotes(emailIds)
      } catch (error) {
        console.error("Error loading emails with notes:", error)
      }
    }

    // BACKGROUND: Load notes data after emails are displayed
    setTimeout(loadNotesData, 400)

    // Listen for changes
    const handleNotesChange = () => {
      console.log("Notes changed event received, reloading notes data")
      loadNotesData()
    }

    const handleAccountChange = (e: Event) => {
      const customEvent = e as CustomEvent
      if (customEvent.detail === currentAccount.email) {
        console.log(`Account changed to ${currentAccount.email}, reloading notes data`)
        loadNotesData()
      }
    }

    window.addEventListener("notes-changed", handleNotesChange)
    window.addEventListener("account-changed", handleAccountChange)

    return () => {
      window.removeEventListener("notes-changed", handleNotesChange)
      window.removeEventListener("account-changed", handleAccountChange)
    }
  }, [currentAccount])

  // Load email statuses for the current account - BACKGROUND LOADING
  useEffect(() => {
    if (!currentAccount) return

    // BACKGROUND: Load email statuses after emails are displayed
    // This is already handled in the loadEmails function with setTimeout

    // Listen for changes
    const handleStatusChange = () => {
      console.log("Status changed event received, reloading email statuses")
      loadEmailStatuses()
      // Skip refreshing emails - let EmailList handle it with lazy loading
      // loadEmails()
    }
    const handleAccountChange = (e: Event) => {
      const customEvent = e as CustomEvent
      if (customEvent.detail === currentAccount.email) {
        setTimeout(loadEmailStatuses, 100) // Background load
      }
    }

    window.addEventListener("status-changed", handleStatusChange)
    window.addEventListener("account-changed", handleAccountChange)

    return () => {
      window.removeEventListener("status-changed", handleStatusChange)
      window.removeEventListener("account-changed", handleAccountChange)
    }
  }, [currentAccount, loadEmailStatuses])

  // Load emails with replies for the current account - BACKGROUND LOADING
  useEffect(() => {
    if (!currentAccount) return

    const fetchEmailsWithReplies = async () => {
      try {
        // Fetch all emails with replies
        const response = await fetch("/api/emails-with-replies", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userEmail: currentAccount.email }),
        })

        if (!response.ok) {
          throw new Error(`Failed to fetch emails with replies: ${response.statusText}`)
        }

        const data = await response.json()
        console.log(`Dashboard: Loaded ${data.emails.length} replied emails for ${currentAccount.email}`)

        // Collect the IDs
        const repliedEmailIds = data.emails.map((e: Email) => e.id)
        setEmailsWithReplies(repliedEmailIds)
      } catch (error) {
        console.error("Error loading emails with replies:", error)
        // Fallback to empty array if the API fails
        setEmailsWithReplies([])
      }
    }

    // BACKGROUND: Load replies data after emails are displayed
    setTimeout(fetchEmailsWithReplies, 600)

    // Listen for changes when replies are added
    const handleRepliesChange = () => {
      console.log("Replies changed event received, reloading replies data")
      fetchEmailsWithReplies()
    }

    window.addEventListener("replies-changed", handleRepliesChange)

    return () => {
      window.removeEventListener("replies-changed", handleRepliesChange)
    }
  }, [currentAccount])

  // Check background processing status periodically
  useEffect(() => {
    if (!currentAccount) return

    let wasProcessing = false

    const checkProcessingStatus = async () => {
      try {
        const response = await fetch("/api/emails/processing-status")
        if (response.ok) {
          const status = await response.json()
          const newProcessingStatus = {
            queueSize: status.queueSize || 0,
            isProcessing: status.isProcessing || false,
          }

          // If processing just finished (was processing, now not processing), refresh the email list
          if (wasProcessing && !newProcessingStatus.isProcessing && newProcessingStatus.queueSize === 0) {
            console.log("🔄 Background processing completed, refreshing email list...")

            // Refresh the email list to show updated categories
            if (emailListRef.current) {
              emailListRef.current.refresh()
            }

            // Also refresh category counts
            loadCategoryCounts()
          }

          wasProcessing = newProcessingStatus.isProcessing
          setProcessingStatus(newProcessingStatus)
        }
      } catch (error) {
        console.error("Error checking processing status:", error)
      }
    }

    // Check immediately after initial load
    checkProcessingStatus()

    // No automatic polling - only poll when jobs are detected
    let interval: NodeJS.Timeout | null = null
    
    const originalCheckStatus = checkProcessingStatus
    const enhancedCheckStatus = async () => {
      await originalCheckStatus()
      
      // After checking, decide whether to continue polling
      const currentStatus = processingStatus.isProcessing
      
      if (currentStatus && !interval) {
        console.log('📊 Starting processing status polling - jobs detected')
        interval = setInterval(originalCheckStatus, 5000)
      } else if (!currentStatus && interval) {
        console.log('📊 Stopping processing status polling - no jobs running')
        clearInterval(interval)
        interval = null
      }
    }

    // Use enhanced check for initial call
    setTimeout(enhancedCheckStatus, 2000)

    return () => {
      if (interval) clearInterval(interval)
      // Clean up intensive monitoring on unmount
      if (intensiveMonitoringRef.current) {
        clearInterval(intensiveMonitoringRef.current)
      }
    }
  }, [currentAccount, loadCategoryCounts])

  // Use conditional interval for processing status (pauses when email modal is open)
  useConditionalInterval(
    () => {
      if (currentAccount) {
        // Check processing status
        fetch("/api/emails/processing-status")
          .then(response => response.ok ? response.json() : null)
          .then(status => {
            if (status) {
              const newProcessingStatus = {
                queueSize: status.queueSize || 0,
                isProcessing: status.isProcessing || false,
                lastProcessedAt: status.lastProcessedAt
              }
              setProcessingStatus(newProcessingStatus)
            }
          })
          .catch(error => console.error('Processing status check failed:', error))
      }
    },
    5000, // 5 seconds
    true  // Pause when modal is open
  )

  // Use conditional interval for auto-refresh (pauses when email modal is open)
  useConditionalInterval(
    () => {
      if (currentAccount && !isLoading && !isSyncing) {
        loadEmailStatuses()
      }
    },
    30000, // 30 seconds
    true   // Pause when modal is open
  )



  // Use conditional presence cleanup (pauses when email modal is open)
  usePresenceCleanup()

  // ✅ FIXED: Updated handleSyncEmails to use proper threading
  const handleSyncEmails = async () => {
    if (!currentAccount) return

    setIsSyncing(true)
    try {
      // ✅ Pass userEmail for proper thread grouping
      const data = await fetchEmails(currentAccount.accessToken, true, currentAccount.email)

      // Apply stored categories to emails
      const storedCategories = await getAllEmailCategories(currentAccount.email)
      const updatedEmails = data.map((email) => {
        const storedCategory = storedCategories[email.id]
        if (storedCategory) {
          return { ...email, category: storedCategory }
        }
        return email
      })

      // Check for and reset any threads that need to be moved to inbox
      await ensureThreadStatusesAreCorrect(updatedEmails);

      setEmails(updatedEmails)

      // Refresh email statuses after syncing
      await loadEmailStatuses()

      toast({
        title: "Synchronized",
        description: "Emails have been updated.",
      })
    } catch (error) {
      console.error("Error syncing emails:", error)
      toast({
        title: "Error",
        description: "Failed to synchronize. Please try again.",
        variant: "destructive",
      })
    } finally {
      setIsSyncing(false)
    }
  }

  // Ensure that email thread statuses are correct after sync
  const ensureThreadStatusesAreCorrect = async (emails: Email[]) => {
    try {
      // Check if we have any valid emails
      if (!emails || emails.length === 0 || !currentAccount?.email) return;
      
      // Get all thread IDs from the emails
      const threadIds = emails.map(email => email.threadId).filter(Boolean);
      
      // Check for threads that might need status updates
      const response = await fetch('/api/emails/fetch-new', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        console.log('✅ Successfully checked thread statuses');
      }
    } catch (error) {
      console.error('Error ensuring thread statuses:', error);
    }
  };

  const handleAccountSwitch = async (account: UserAccount): Promise<boolean> => {
    setIsAccountSwitching(true)
    setIsLoading(true)
    // ❌ REMOVED: setEmails([]) // Clear previous emails immediately

    try {
      // Check if token needs refresh
      if (isTokenExpired(account)) {
        const refreshedAccount = await refreshAccountToken(account.email)
        if (refreshedAccount) {
          account = refreshedAccount
        } else {
          toast({
            title: "Error",
            description: "Failed to refresh account token. Please try logging in again.",
            variant: "destructive",
          })
          setIsAccountSwitching(false)
          setIsLoading(false)
          return false
        }
      }

      // Update the active account
      setActiveAccount(account.email)
      setCurrentAccount(account)

      // Reset UI state
      setActiveFilter("inbox")
      setActiveCategory(null)
      setActiveStatus(null)
      setSelectedEmail(null)

      // Load emails for the new account
      try {
        // ✅ Pass userEmail for proper thread grouping
        const data = await fetchEmails(account.accessToken, false, account.email)

        // Apply stored categories to emails
        const storedCategories = await getAllEmailCategories(account.email)
        const updatedEmails = data.map((email) => {
          const storedCategory = storedCategories[email.id]
          if (storedCategory) {
            return { ...email, category: storedCategory }
          }
          return email
        })

        setEmails(updatedEmails)

        // Refresh email statuses after switching accounts
        await loadEmailStatuses()
      } catch (emailError) {
        console.error("Error loading emails for switched account:", emailError)
        toast({
          title: "Error",
          description: "Failed to load emails for the selected account.",
          variant: "destructive",
        })
        // Continue with the account switch even if email loading fails
      }

      return true
    } catch (error) {
      console.error("Error switching account:", error)
      toast({
        title: "Error",
        description: "Failed to switch account. Please try again.",
        variant: "destructive",
      })
      return false
    } finally {
      setIsAccountSwitching(false)
      setIsLoading(false)
    }
  }

  const handleAccountRemove = async (email: string): Promise<boolean> => {
    try {
      // Clear user data first
      clearUserData(email)

      // Remove account from storage
      const updatedAccounts = removeStoredAccount(email)
      setAccounts(updatedAccounts)

      // If we removed the current account, switch to another one
      if (currentAccount?.email === email) {
        setEmails([]) // ✅ KEEP: Clear emails only when removing current account

        const newActiveAccount = getActiveAccount()
        if (newActiveAccount) {
          await handleAccountSwitch(newActiveAccount)
        } else if (updatedAccounts.length > 0) {
          await handleAccountSwitch(updatedAccounts[0])
        } else {
          // No accounts left, redirect to login
          window.location.href = "/"
          return true
        }
      }

      return true
    } catch (error) {
      console.error("Error removing account:", error)
      toast({
        title: "Error",
        description: "Failed to remove account. Please try again.",
        variant: "destructive",
      })
      return false
    }
  }

  const normalizedCategory = (value: string) => value.toLowerCase().trim()

  // ✅ NEW: Add dependency on emailStatusData to ensure filteredEmails re-evaluates when status changes
  const filteredEmails = emails
    .filter((email) => {

      if (activeFilter === "notes") return emailsWithNotes.includes(email.id)

      // ✅ NEW: Handled tab shows only emails with status "terminé"
      if (activeFilter === "handled") {
        const status = emailStatusData[email.id]?.status || "à traiter"
        return status === "terminé"
      }

      // ✅ NEW: En attente client tab shows only emails with status "en attente client"
      if (activeFilter === "en_attente_client") {
        const status = emailStatusData[email.id]?.status || "à traiter"
        return status === "en attente client"
      }

      // ✅ NEW: Sent tab shows only emails sent by the user
      if (activeFilter === "sent") {
        return email.sender.toLowerCase() === currentAccount?.email.toLowerCase()
      }

      // ✅ FIXED: Replies tab shows only emails with replies (replyCount > 0)
      if (activeFilter === "replies") {
        return ((email.replyCount && email.replyCount > 0) || email.isThreaded)
      }

      // ✅ FIXED: Inbox tab shows only emails with NO replies (replyCount === 0) AND not sent by user AND not handled AND not en attente client
      if (activeFilter === "inbox") {
        const status = emailStatusData[email.id]?.status || "à traiter"
        return (
          (!email.replyCount || email.replyCount === 0) &&
          !email.isThreaded &&
          email.sender.toLowerCase() !== currentAccount?.email.toLowerCase() &&
          status === "à traiter"
        )
      }

      return true
    })
    .filter((email) => {
      const status = emailStatusData[email.id]?.status || "à traiter"

      if (activeCategory) {
        // ✅ Exclude emails not in "à traiter" when browsing categories
        if (status !== "à traiter") return false

        return normalizedCategory(email.category || "Autre") === normalizedCategory(activeCategory)
      }

      // Special handling for "Autre" (Other) category: exclude handled and en attente client
      if (
        !email.category ||
        normalizedCategory(email.category) === "autre"
      ) {
        if (status === "terminé" || status === "en attente client") return false
      }

      return true
    })
    .filter((email) => {
      if (!activeStatus) return true
      const status = emailStatusData[email.id]?.status || "à traiter"
      return status === activeStatus
    })

  const getCounts = useCallback(() => {
    // ✅ FIXED: Return API-fetched counts directly
    // The sidebar should show exact counts from the loaded emails filtered by the active tab/category
    
    if (!currentAccount) {
      return {
        inbox: 0,
        notes: 0,
        replies: 0,
        sent: 0,
        handled: 0,
        en_attente_client: 0,
      } as Record<string, number>
    }
    
    // Use the updated filterCounts from the API (which now has the correct logic)
    const counts: Record<string, number> = {
      inbox: filterCounts.inbox,
      notes: emailsWithNotes.length,
      replies: filterCounts.replies,
      sent: filterCounts.sent,
      handled: filterCounts.handled,
      en_attente_client: filterCounts.en_attente_client,
    }
    
    // Add category counts
    categories.forEach((cat) => {
      const normalizedName = normalizedCategory(cat.name)
      counts[normalizedName] = categoryCounts[cat.name] || 0
    })

    return counts
  }, [
    currentAccount,
    filterCounts,
    emailsWithNotes,
    categories,
    categoryCounts,
    normalizedCategory,
  ])

  const counts = getCounts()

  const handleCategoryAdded = async () => {
    // Refresh categories
    if (!currentAccount) return

    try {
      const cats = await getStoredCategories(currentAccount.email)
      setCategories(cats)

      // Reload category counts to reflect the new category
      await loadCategoryCounts()

      toast({
        title: "Category Added",
        description: "The new category has been added successfully.",
        variant: "default",
      })
    } catch (error) {
      console.error("Error refreshing categories after add:", error)
    }
  }

  const handleDeleteCategory = (categoryName: string) => {
    // Check permissions before allowing deletion
    if (!agentPermissions.canAddCategories) {
      toast({
        title: "Permission refusée",
        description: "Vous n'avez pas l'autorisation de supprimer des catégories. Contactez votre administrateur.",
        variant: "destructive",
      })
      return
    }

    setCategoryToDelete(categoryName)
  }

  const handleCategoryDeleted = async () => {
    // Refresh categories
    if (!currentAccount) return

    try {
      const updatedCategories = await getStoredCategories(currentAccount.email)
      setCategories(updatedCategories)

      // If the active category was deleted, reset to inbox view
      if (activeCategory === categoryToDelete) {
        setActiveCategory(null)
        setActiveFilter("inbox")
      }

      setCategoryToDelete(null)

      // Reload category counts to reflect the deleted category
      await loadCategoryCounts()

      // Refresh emails to update categories
      await loadEmails()
    } catch (error) {
      console.error("Error refreshing categories after delete:", error)
    }
  }

  const isCategoryProtected = (categoryName: string) => {
    return PROTECTED_CATEGORIES.includes(categoryName)
  }

  // Memoized email click handler to prevent unnecessary re-renders
  const handleEmailClick = useCallback((email: Email) => {
    setSelectedEmail(email)
  }, [])

  const handleSignOut = async () => {
    try {
      // Clear all accounts data
      clearAllAccountsData()

      // Reset UI state
      setEmails([])
      setActiveFilter("inbox")
      setActiveCategory(null)
      setActiveStatus(null)
      setSelectedEmail(null)

      // Sign out from NextAuth session
      await signOut({ redirect: true, callbackUrl: "/" })
    } catch (error) {
      console.error("Error signing out:", error)
      toast({
        title: "Error",
        description: "Failed to sign out. Please try again.",
        variant: "destructive",
      })
    }
  }

  const handleStatusClick = (status: EmailStatusType | null) => {
    setActiveStatus(status)
    setActiveCategory(null)
    setActiveFilter("inbox")
    setActiveTab("emails") // ✅ Add this too
  }

  const handleEmailRefresh = useCallback(() => {
    // Refresh emails and statuses when a reply is sent
    // Skip refreshing emails - let EmailList handle it with lazy loading
    loadEmailStatuses()
    // Also refresh filter counts
    loadFilterCounts()
    loadCategoryCounts()
  }, [loadEmailStatuses, loadFilterCounts, loadCategoryCounts])

  if (!currentAccount) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary mx-auto mb-4"></div>
          <p>Loading account information...</p>
        </div>
      </div>
    )
  }

  // Agent token is provided by server; no client-side loading state

  return (
    <TooltipProvider>
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <header className="sticky top-0 z-10 border-b border-border bg-card px-4 py-3 flex items-center shadow-sm">
          <h1 className="text-xl font-semibold text-foreground">Gmail AI Filter</h1>

          {/* Background Processing Status Indicator */}
          {processingStatus.isProcessing && (
            <div className="flex items-center gap-2 ml-4 px-3 py-1 bg-primary/20 rounded-full">
              <div className="animate-spin rounded-full h-3 w-3 border-t border-b border-primary"></div>
              <span className="text-xs text-primary">Processing {processingStatus.queueSize} emails...</span>
            </div>
          )}

          <div className="ml-auto flex items-center gap-2">
            <AccountSwitcher
              currentAccount={currentAccount}
              accounts={accounts}
              onAccountSwitch={handleAccountSwitch}
              onAccountRemove={handleAccountRemove}
              isLoading={isAccountSwitching}
            />

            <ThemeToggle />

            <Button
              variant="outline"
              size="sm"
              className="border-border text-foreground hover:bg-accent"
              onClick={handleSignOut}
            >
              <LogOut className="mr-2 h-4 w-4" /> Sign Out
            </Button>
          </div>
        </header>

        <main className="flex flex-1 flex-col md:flex-row gap-4 p-4">
          <div className="w-full md:w-64 flex-shrink-0">
            <Button
              onClick={() => setIsComposeOpen(true)}
              className="w-full bg-primary hover:bg-primary/90 mb-4 text-primary-foreground"
            >
              <Send className="mr-2 h-4 w-4" />
              New Message
            </Button>
            <Card className="shadow-md bg-card border-border">
              <CardContent className="p-2">
                <div className="space-y-1 py-2">
                  {[
                    {
                      label: "Inbox",
                      icon: (
                        <div className="relative">
                          <Inbox className="text-primary" />
                          {emailPolling.hasNewEmails && (
                            <div className="absolute -top-1 -right-1 h-2 w-2 bg-green-500 rounded-full animate-pulse" />
                          )}
                        </div>
                      ),
                      filter: "inbox",
                      count: counts.inbox,
                    },
                    {
                      label: "Sent",
                      icon: <SendHorizontal className="text-green-500" />,
                      filter: "sent",
                      count: counts.sent,
                    },
                    {
                      label: "Notes",
                      icon: <StickyNote className="text-purple-500" />,
                      filter: "notes",
                      // Force the count to be the actual length of emailsWithNotes
                      count: emailsWithNotes.length,
                    },

                    {
                      label: "Replies",
                      icon: <Send className="text-amber-500" />,
                      filter: "replies",
                      count: counts.replies,
                    },
                    {
                      label: "Handled",
                      icon: <CheckCircle className="text-green-500" />,
                      filter: "handled",
                      count: counts.handled,
                    },
                    {
                      label: "En attente client",
                      icon: <Clock className="text-amber-500" />,
                      filter: "en_attente_client",
                      count: counts.en_attente_client,
                    },
                  ].map(({ label, icon, filter, count }) => (
                    <Button
                      key={label}
                      variant={activeFilter === filter ? "default" : "ghost"}
                      className={`w-full justify-start ${
                        activeFilter === filter
                          ? "bg-primary hover:bg-primary/90 text-primary-foreground"
                          : "text-foreground hover:bg-accent"
                      }`}
                      size="sm"
                      onClick={() => {
                        if (filter) {
                          // Log the current count when clicking the button
                          if (filter === "notes") {
                            console.log(`Clicking Notes button. Current count: ${emailsWithNotes.length}`)
                          }
                          setActiveFilter(filter)
                          setActiveCategory(null)
                          setActiveStatus(null)
                          setActiveTab("emails") // 👈 forces switch to emails tab
                        }
                      }}
                    >
                      {icon}
                      <span className="ml-2">{label}</span>
                      {count !== undefined && (
                        <Badge
                          className={`ml-auto ${
                            activeFilter === filter ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {count}
                        </Badge>
                      )}
                    </Button>
                  ))}
                </div>

                <div className="mt-6">
                  <div className="flex items-center justify-between mb-2 px-2">
                    <h3 className="text-sm font-medium text-foreground">Categories</h3>
                    {agentPermissions.canAddCategories && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0 rounded-full hover:bg-primary/20"
                        onClick={() => setIsAddCategoryModalOpen(true)}
                      >
                        <Plus className="h-4 w-4 text-primary" />
                      </Button>
                    )}
                  </div>

                  {categories.map((category) => {
                    const isActive = normalizedCategory(activeCategory || "") === normalizedCategory(category.name)
                    const isProtected = isCategoryProtected(category.name)

                    return (
                      <div key={category.name} className="group relative flex items-center w-full">
                        <Button
                          variant={isActive ? "default" : "ghost"}
                          className={`w-full justify-start pr-8 ${
                            isActive
                              ? "bg-primary hover:bg-primary/90 text-primary-foreground"
                              : `hover:${category.color.bg} hover:${category.color.text} hover:bg-accent`
                          }`}
                          size="sm"
                          onClick={() => {
                            setActiveCategory(isActive ? null : (category.name as EmailCategory))
                            setActiveFilter(isActive ? "inbox" : `category:${category.name}`)
                            setActiveStatus(null)
                            setActiveTab("emails") // 👈 This forces switch to Emails tab
                          }}
                        >
                          <Tag className={`mr-2 h-4 w-4 ${isActive ? "text-white" : category.color.text}`} />
                          <span className="truncate">{category.name}</span>
                          <Badge
                            className={`ml-auto ${isActive ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground"}`}
                          >
                            {counts[normalizedCategory(category.name)] || 0}
                          </Badge>
                        </Button>

                        {!isProtected && agentPermissions.canAddCategories && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                className={`absolute right-1 h-6 w-6 flex items-center justify-center rounded-full transition-colors duration-200 ${
                                  isActive ? "text-primary-foreground hover:bg-primary-foreground/20" : "text-red-400 hover:bg-red-500/20"
                                }`}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleDeleteCategory(category.name)
                                }}
                                aria-label={`Delete ${category.name} category`}
                              >
                                <Trash className="h-3.5 w-3.5" />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent side="right">
                              <p>Delete Category</p>
                            </TooltipContent>
                          </Tooltip>
                        )}
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="flex-1">
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <div className="flex justify-between items-center mb-4">
                <div className="flex items-center">
                  <TabsList className="bg-muted">
                    <TabsTrigger
                      value="emails"
                      className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground flex items-center"
                    >
                      <Mail className="h-4 w-4 mr-2" />
                      Emails
                    </TabsTrigger>
                    <TabsTrigger
                      value="statistics"
                      className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground flex items-center"
                    >
                      <BarChart className="h-4 w-4 mr-2" />
                      Statistics
                    </TabsTrigger>
                    {agentPermissions.canAddCategories && (
                      <TabsTrigger
                        value="categories"
                        className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground flex items-center"
                      >
                        <Tag className="h-4 w-4 mr-2" />
                        Categories
                      </TabsTrigger>
                    )}
                    <TabsTrigger
                      value="templates"
                      className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground flex items-center"
                    >
                      <FileText className="h-4 w-4 mr-2" />
                      Templates
                    </TabsTrigger>
                    {agentPermissions.canAddSignature && (
                      <TabsTrigger
                        value="signature"
                        className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground flex items-center"
                      >
                        <Settings className="h-4 w-4 mr-2" />
                        Signature
                      </TabsTrigger>
                    )}
                  </TabsList>


                </div>

                <div className="flex items-center gap-2">
                  {emailPolling.hasNewEmails && (
                    <Badge variant="secondary" className="bg-green-600 text-white animate-pulse">
                      {emailPolling.newEmailCount} new
                    </Badge>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      setActiveTab("emails") // 👈 Ensure user sees updated emails
                      setIsRefreshing(true) // Start refresh loading state

                      try {
                        // Trigger EmailList refresh when lazy loading is enabled - this fetches new emails only
                        const refreshPromises = []

                        if (emailListRef.current) {
                          refreshPromises.push(emailListRef.current.refresh())
                        }

                        // Also refresh filter counts to ensure sidebar counts are up to date
                        refreshPromises.push(loadFilterCounts(), loadCategoryCounts())

                        await Promise.all(refreshPromises)

                        // Reset new email indicator after successful refresh
                        emailPolling.resetNewEmailCount()
                      } catch (error) {
                        console.error("Error during refresh:", error)
                        toast({
                          title: "Error",
                          description: "Failed to refresh emails. Please try again.",
                          variant: "destructive",
                        })
                      } finally {
                        setIsRefreshing(false) // End refresh loading state
                      }
                    }}
                    disabled={isRefreshing}
                    className="border-border text-foreground hover:bg-accent"
                  >
                    <RefreshCw className={`mr-2 h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
                    {isRefreshing ? "Refreshing..." : "Refresh"}
                  </Button>
                </div>
              </div>

              <TabsContent value="emails">
                {activeFilter === "notes" ? (
                  <NotesView emails={emails} onEmailClick={handleEmailClick} />
                ) : (
                  <>
                    <EmailList
                      ref={emailListRef}
                      emails={undefined} // Let EmailList handle its own emails when lazy loading
                      isLoading={undefined} // Let EmailList handle its own loading state when lazy loading
                      onRefresh={undefined} // Let EmailList handle its own refresh when lazy loading
                      setEmails={undefined} // Let EmailList handle its own state when lazy loading

                      categories={categories}
                      currentAccount={currentAccount}
                      enableLazyLoading={true}
                      onTotalCountChange={setLazyLoadingTotalCount}
                      activeFilter={activeFilter}
                      // Parent-child relationship props
                      isParentAccount={agentTokenData?.isParentAccount || false}
                      childAccounts={agentTokenData?.childAccounts || []}
                    />
                  </>
                )}
              </TabsContent>

              <TabsContent value="statistics">
                <StatisticsView />
              </TabsContent>

              {agentPermissions.canAddCategories && (
                <TabsContent value="categories">
                  <CategoryTagManager
                    userEmail={currentAccount?.email}
                    onCategoryAdded={() => {
                      // Refresh categories in the sidebar
                      const refreshCategories = async () => {
                        if (currentAccount) {
                          const storedCategories = await getStoredCategories(currentAccount.email)
                          setCategories(storedCategories)
                        }
                      }
                      refreshCategories()
                    }}
                  />
                </TabsContent>
              )}

              <TabsContent value="templates">
                <div className="space-y-4">
                  <div className="bg-card border border-border rounded-md p-4">
                    <h3 className="text-lg font-medium mb-2 text-foreground">Template Library</h3>
                    <p className="text-muted-foreground mb-4">
                      View admin-created templates that provide context for AI-generated replies{agentPermissions.canCreateTemplates ? ', and manage your personal templates.' : '.'}
                    </p>
                    {currentAccount?.email && <TemplateManagement userEmail={currentAccount.email} />}
                  </div>
                </div>
              </TabsContent>

              {agentPermissions.canAddSignature && (
                <TabsContent value="signature">
                  <div className="space-y-4">
                    <div className="bg-card border border-border rounded-md p-4">
                      <h3 className="text-lg font-medium mb-2 text-foreground">Signature Settings</h3>
                      <p className="text-muted-foreground mb-4">Manage your default signature for replies.</p>
                      {currentAccount?.email && <SignatureSettings />}
                    </div>
                  </div>
                </TabsContent>
              )}
            </Tabs>
          </div>
        </main>

        <AddCategoryModal
          isOpen={isAddCategoryModalOpen}
          onClose={() => setIsAddCategoryModalOpen(false)}
          onSuccess={handleCategoryAdded}
          userEmail={currentAccount?.email}
        />

        {categoryToDelete && (
          <DeleteCategoryModal
            isOpen={!!categoryToDelete}
            onClose={() => setCategoryToDelete(null)}
            onSuccess={handleCategoryDeleted}
            categoryName={categoryToDelete}
            userEmail={currentAccount?.email}
          />
        )}

        {selectedEmail && (
          <EmailDetails
            email={selectedEmail}
            isThreadView={true}
            onClose={useCallback(() => setSelectedEmail(null), [])}
            onCategoryChange={useCallback(async (emailId: string, newCategory: string) => {
              // Update the email in the local state
              setEmails((prevEmails) =>
                prevEmails.map((email) => (email.id === emailId ? { ...email, category: newCategory } : email)),
              )
            }, [])}
            onRefresh={handleEmailRefresh}
            emailStatusData={emailStatusData[selectedEmail.id]}
            onStatusChange={useCallback((emailId: string, status: EmailStatusType) => {
              // ✅ NEW: Update the status in local state immediately for live filtering
              setEmailStatusData((prev) => ({
                ...prev,
                [emailId]: {
                  ...prev[emailId],
                  status,
                  hasNotes: prev[emailId]?.hasNotes || false,
                  isRead: prev[emailId]?.isRead || false,
                },
              }))
            }, [])}
            categories={categories}
          />
        )}
      </div>
      {isComposeOpen && <ComposeEmailCard onClose={() => setIsComposeOpen(false)} />}
    </TooltipProvider>
  )
}
