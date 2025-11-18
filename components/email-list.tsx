"use client"

import { useState, useEffect, useRef, useMemo, useCallback, forwardRef, useImperativeHandle, memo } from "react"
import type { Dispatch, SetStateAction } from "react"
import type { Email } from "@/lib/types"
import { archiveEmail, updateEmailPriority } from "@/app/api/email-actions"
import { useToast } from "@/hooks/use-toast"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import {
  Search,
  Star,
  AlertCircle,
  Clock,
  Archive,

  RefreshCw,
  ArrowUpDown,
  Tag,


  StickyNote,
  Filter,
  Paperclip,
  MessageSquare,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"
import EmailDetails from "@/components/email-details"
import { type EmailStatusType, getEmailStatusData, updateEmailStatus } from "@/lib/email-status"
import StatusBadge from "./status-badge"
import TransferredTag from "./transferred-tag"
import {
  type CategoryWithColor,
  getCategoryColor,
  preloadCategoryColors,
} from "@/lib/category-manager"
import { saveEmailCategory, getAllEmailCategories } from "@/lib/email-category-storage"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

// Memoized pagination controls to prevent unnecessary re-renders when modal opens
const PaginationControls = memo(({
  totalPages,
  enableLazyLoading,
  totalEmailCount,
  emailsPerPage,
  currentPage,
  isLoading,
  onPageChange
}: {
  totalPages: number
  enableLazyLoading: boolean
  totalEmailCount: number
  emailsPerPage: number
  currentPage: number
  isLoading: boolean
  onPageChange: (page: number) => void
}) => {
  if (!(totalPages > 1 || (enableLazyLoading && totalEmailCount > emailsPerPage))) {
    return null
  }

  return (
    <div className="flex items-center justify-center mt-4 gap-2">
      <Button
        variant="outline"
        size="sm"
        disabled={currentPage === 1 || isLoading}
        onClick={() => onPageChange(currentPage - 1)}
        className="border-border text-foreground hover:bg-accent"
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>

      <div className="flex gap-1 items-center">
        {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
          // Show pages around current page
          let pageNum = Math.max(1, Math.min(
            currentPage - 2,
            totalPages - 4
          )) + i;

          if (pageNum > totalPages) return null;

          return (
            <Button
              key={pageNum}
              variant={pageNum === currentPage ? "default" : "outline"}
              size="sm"
              disabled={isLoading}
              onClick={() => onPageChange(pageNum)}
              className={`${pageNum === currentPage
                ? "bg-primary text-primary-foreground"
                : "border-border text-foreground hover:bg-accent"
                } ${isLoading ? "opacity-50" : ""}`}
            >
              {isLoading && pageNum === currentPage ? (
                <div className="animate-spin rounded-full h-3 w-3 border-t border-b border-current"></div>
              ) : (
                pageNum
              )}
            </Button>
          );
        })}

        {/* Loading indicator next to pagination */}
        {isLoading && (
          <div className="flex items-center gap-1 ml-2 text-muted-foreground">
            <div className="animate-spin rounded-full h-3 w-3 border-t border-b border-primary"></div>
            <span className="text-xs">Loading...</span>
          </div>
        )}
      </div>

      <Button
        variant="outline"
        size="sm"
        disabled={currentPage === totalPages || isLoading}
        onClick={() => onPageChange(currentPage + 1)}
        className="border-border text-foreground hover:bg-accent"
      >
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  )
})
import { useEmailListPresence } from "@/hooks/useEmailListPresence"
import EmailPresenceIndicator from "@/components/email-presence-indicator"
import { Progress } from "@/components/ui/progress"
import { formatDistanceToNow, differenceInHours, differenceInMinutes } from "date-fns"
import { fr } from "date-fns/locale"
import CategorySelector from "./category-selector"
import AddNoteModal from "./add-note-modal"
import { requestCache, cacheKeys, cacheTTL } from "@/lib/request-cache"
import { useEmailModal } from "@/contexts/EmailModalContext"

interface EmailListProps {
  emails?: Email[] // Make optional for lazy loading
  setEmails?: Dispatch<SetStateAction<Email[]>> // Make optional for lazy loading
  isLoading?: boolean // Make optional, will be managed internally
  onRefresh?: () => void // Make optional

  categories?: CategoryWithColor[]
  // New props for lazy loading
  currentAccount?: { accessToken: string; email: string }
  enableLazyLoading?: boolean
  onTotalCountChange?: (count: number) => void // Callback to pass total count back to parent
  activeFilter?: string // Current filter (inbox, sent, etc.)
  // Parent-child relationship props
  isParentAccount?: boolean // Indicates if current account is a parent
  childAccounts?: Array<{ email: string; name: string }> // Child accounts for parent accounts
}

type SortOption = "newest" | "oldest" | "waiting"

const EmailList = forwardRef<{ refresh: () => void }, EmailListProps>(({
  emails: propEmails,
  setEmails: propSetEmails,
  isLoading: propIsLoading,
  onRefresh: propOnRefresh,

  categories = [],
  currentAccount,
  enableLazyLoading = false,
  onTotalCountChange,
  activeFilter = "inbox",
  isParentAccount = false,
  childAccounts = [],
}: EmailListProps, ref) => {

  const { toast } = useToast()
  const { isEmailModalOpen } = useEmailModal()

  // Debounce modal state changes to prevent rapid pagination resets
  const [debouncedModalOpen, setDebouncedModalOpen] = useState(isEmailModalOpen)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedModalOpen(isEmailModalOpen)
    }, 100) // Small delay to debounce rapid state changes

    return () => clearTimeout(timer)
  }, [isEmailModalOpen])

  // Expose refresh method to parent component
  useImperativeHandle(ref, () => ({
    refresh: async () => {
      if (enableLazyLoading) {
        return await refreshWithNewEmails()
      } else if (onRefresh) {
        return onRefresh()
      }
    }
  }))

  // Internal state for lazy loading
  const [internalEmails, setInternalEmails] = useState<Email[]>([])
  const [internalIsLoading, setInternalIsLoading] = useState(enableLazyLoading) // Only start loading if lazy loading is enabled
  const [hasMorePages, setHasMorePages] = useState(true)
  const [totalEmailCount, setTotalEmailCount] = useState(0)
  const [hasInitialLoad, setHasInitialLoad] = useState(!enableLazyLoading) // Only false if lazy loading is enabled
  const [lastActiveFilter, setLastActiveFilter] = useState(activeFilter) // Track filter changes

  // Performance optimizations
  const [localCache, setLocalCache] = useState<Map<string, any>>(new Map())
  const abortControllerRef = useRef<AbortController | null>(null)
  const lastToastTimeRef = useRef<number>(0)

  // Use internal state when lazy loading is enabled, otherwise use props
  const emails = enableLazyLoading ? internalEmails : (propEmails || [])
  const setEmails = enableLazyLoading ? setInternalEmails : (propSetEmails || (() => { }))
  // Don't show loading state when modal is open and we have emails (preserve pagination state)
  const isLoading = enableLazyLoading
    ? (internalIsLoading && !(debouncedModalOpen && emails.length > 0 && hasInitialLoad))
    : (propIsLoading || false)
  const onRefresh = enableLazyLoading ? (() => loadFirstPage()) : (propOnRefresh || (() => { }))

  const [searchTerm, setSearchTerm] = useState("")

  // Email presence tracking for list indicators
  const emailIds = useMemo(() => emails.map(email => email.id), [emails])
  const { hasViewers } = useEmailListPresence(emailIds, true)
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("")
  const [selectedPriority, setSelectedPriority] = useState("all")
  const [selectedStatus, setSelectedStatus] = useState<EmailStatusType | "all">("all")
  const [selectedEmails, setSelectedEmails] = useState<string[]>([])
  const [selectedEmail, setSelectedEmail] = useState<Email | null>(null)
  const [sortOption, setSortOption] = useState<SortOption>("newest")
  const [emailStatuses, setEmailStatuses] = useState<Record<string, boolean>>({})
  const [emailStatusData, setEmailStatusData] = useState<
    Record<string, { status: EmailStatusType; hasNotes: boolean; isRead: boolean }>
  >({})

  const [emailCategories, setEmailCategories] = useState<Record<string, string>>({})
  const [categoryColors, setCategoryColors] = useState<Record<string, { text: string; bg: string; border: string }>>({})
  const [currentTime, setCurrentTime] = useState(new Date())
  const timerRef = useRef<NodeJS.Timeout | null>(null)

  // Track previous filter state to prevent unnecessary pagination resets
  const prevFiltersRef = useRef({
    searchTerm: debouncedSearchTerm,
    priority: selectedPriority,
    status: selectedStatus,
    sortOption,
    activeFilter
  })

  // Cache pagination state to preserve it across modal opens/closes
  const paginationCacheRef = useRef({
    currentPage: 1,
    totalPages: 1,
    totalEmailCount: 0,
    hasInitialLoad: false
  })
  const [addNoteModalOpen, setAddNoteModalOpen] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const emailsPerPage = 15
  const [selectedEmailForNote, setSelectedEmailForNote] = useState<Email | null>(null)
  const [processingEmails, setProcessingEmails] = useState<Set<string>>(new Set())
  const [pendingAIRequests, setPendingAIRequests] = useState<Set<string>>(new Set())

  // Processing status state
  const [processingStatus, setProcessingStatus] = useState({
    isProcessing: false,
    queueSize: 0,
    processingEmails: [] as string[],
    timestamp: ''
  })
  const processingStatusIntervalRef = useRef<NodeJS.Timeout | null>(null)

  // Initial load for lazy loading - PRIORITY: Load emails first, everything else after
  useEffect(() => {
    if (enableLazyLoading && currentAccount?.accessToken) {
      // Set loading state immediately
      setInternalIsLoading(true);
      setHasInitialLoad(false);
      // Immediately load first page of emails
      loadFirstPage();
    }
  }, [enableLazyLoading, currentAccount?.accessToken]);

  // Update current time every minute to refresh waiting times
  useEffect(() => {
    timerRef.current = setInterval(() => {
      setCurrentTime(new Date())
    }, 60000) // Update every minute

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current)
      }
    }
  }, [])

  // Load email statuses from localStorage on mount - OPTIMIZED for lazy loading
  useEffect(() => {
    // OPTIMIZATION: Skip status loading if using lazy loading (status data comes from API)
    if (enableLazyLoading) {
      console.log('🚀 OPTIMIZED: Skipping status loading - data comes from optimized API');
      return;
    }

    const loadEmailStatuses = async () => {
      if (emails.length === 0) return;

      // Initialize with default values immediately so emails can be displayed
      const initialStatuses: Record<string, boolean> = {}
      const initialStatusData: Record<string, { status: EmailStatusType; hasNotes: boolean; isRead: boolean }> = {}

      emails.forEach(email => {
        initialStatuses[email.id] = email?.isHandled || false
        initialStatusData[email.id] = {
          status: "à traiter", // Default status
          hasNotes: false,
          isRead: false,
        }
      });

      // Set initial values immediately
      setEmailStatuses(initialStatuses);
      setEmailStatusData(initialStatusData);

      // OPTIMIZATION: Use cached batch endpoint to load all status data at once
      setTimeout(async () => {
        try {
          const emailIds = emails.map(email => email.id);

          // Use request cache to prevent redundant batch requests
          const batchStatusData = await requestCache.request(
            cacheKeys.emailStatusBatch(currentAccount?.email || '', emailIds),
            async () => {
              const response = await fetch('/api/emails/status-data/batch', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({ emailIds })
              });

              if (response.ok) {
                const data = await response.json();
                return data.statusData || {};
              } else {
                throw new Error('Failed to load batch status data');
              }
            },
            { ttl: cacheTTL.status }
          );

          console.log(`🚀 CACHED BATCH: Loaded status data for ${Object.keys(batchStatusData).length} emails`);

          // Update status data with batch results
          setEmailStatusData(prev => ({ ...prev, ...batchStatusData }));

          // Update email statuses
          const batchStatuses: Record<string, boolean> = {};
          emails.forEach(email => {
            batchStatuses[email.id] = email?.isHandled || false;
          });
          setEmailStatuses(prev => ({ ...prev, ...batchStatuses }));
        } catch (error) {
          console.error('Error loading cached batch status data:', error);
        }
      }, 100); // Small delay to ensure emails render first
    }

    loadEmailStatuses()
    // Add event listener for storage changes (in case another tab updates)
    window.addEventListener("storage", loadEmailStatuses)
    window.addEventListener("notes-changed", loadEmailStatuses)

    return () => {
      window.removeEventListener("storage", loadEmailStatuses)
      window.removeEventListener("notes-changed", loadEmailStatuses)
    }
  }, [emails, enableLazyLoading])

  // Load email categories from localStorage - NON-BLOCKING background loading
  useEffect(() => {
    const loadEmailCategories = async () => {
      if (!currentAccount?.email) return;

      try {
        const storedCategories = await getAllEmailCategories(currentAccount.email)
        setEmailCategories(storedCategories)

        // Update emails with stored categories in background
        setTimeout(() => {
          setEmails((prevEmails) =>
            prevEmails.map((email) => {
              const storedCategory = storedCategories[email.id]
              if (storedCategory) {
                return { ...email, category: storedCategory }
              }
              return email
            }),
          )
        }, 100); // Small delay to not block initial email display
      } catch (error) {
        console.warn("Failed to load email categories:", error);
      }
    }

    // Load categories in background
    setTimeout(loadEmailCategories, 50);

    window.addEventListener("storage", loadEmailCategories)
    window.addEventListener("categories-changed", loadEmailCategories)

    return () => {
      window.removeEventListener("storage", loadEmailCategories)
      window.removeEventListener("categories-changed", loadEmailCategories)
    }
  }, [setEmails, currentAccount?.email])

  // Fetch pending AI categorization requests
  const fetchPendingAIRequests = useCallback(async () => {
    try {
      const response = await fetch('/api/ai-requests/pending')
      if (response.ok) {
        const data = await response.json()
        setPendingAIRequests(new Set(data.pendingEmailIds || []))
      }
    } catch (error) {
      console.error('Error fetching pending AI requests:', error)
    }
  }, [])

  // Fetch pending AI requests on mount and periodically
  useEffect(() => {
    fetchPendingAIRequests()

    // Refresh every 3 seconds to track AI processing progress
    const interval = setInterval(fetchPendingAIRequests, 3000)

    return () => clearInterval(interval)
  }, [fetchPendingAIRequests])

  // Also fetch pending requests when emails change
  useEffect(() => {
    if (emails.length > 0) {
      fetchPendingAIRequests()
    }
  }, [emails.length, fetchPendingAIRequests])

  // Only process emails with "Autre" category - don't reprocess already categorized emails
  useEffect(() => {
    const autreEmails = emails.filter(email => email.category === "Autre")

    if (autreEmails.length > 0) {
      console.log(`📂 AI-QUEUE: Found ${autreEmails.length} emails with "Autre" category - will be processed by AI system`)
      // These emails will be automatically processed by the AI categorization system
      // No manual intervention needed here
    }
  }, [emails])

  // Pre-load category colors when emails change - PERFORMANCE OPTIMIZATION
  useEffect(() => {
    const loadCategoryColors = async () => {
      if (!currentAccount?.email || emails.length === 0) return;

      // Get unique categories from current emails
      const uniqueCategories = [...new Set(emails.map(email => email.category).filter((cat): cat is string => Boolean(cat)))]

      if (uniqueCategories.length === 0) return;

      try {
        // Use the new preloadCategoryColors function for better performance
        const colors = await preloadCategoryColors(uniqueCategories, currentAccount.email)
        setCategoryColors(colors)
      } catch (error) {
        console.warn("Failed to preload category colors:", error)
      }
    }

    // Load category colors in background with a small delay
    setTimeout(loadCategoryColors, 150)
  }, [emails, currentAccount?.email])


  // Processing status polling
  const checkProcessingStatus = async () => {
    try {
      const response = await fetch('/api/emails/processing-status', {
        credentials: 'include'
      })
      if (response.ok) {
        const status = await response.json()
        setProcessingStatus({
          ...status,
          processingEmails: status.processingEmails || []
        })

        // Update processing emails set based on server response
        setProcessingEmails(new Set(status.processingEmails || []))

        // If processing just completed, refresh the email list
        if (!status.isProcessing && processingStatus.isProcessing) {
          console.log('📧 Processing completed, refreshing email list')
          if (enableLazyLoading) {
            await loadFirstPage()
          } else if (onRefresh) {
            onRefresh()
          }
        }
      }
    } catch (error) {
      console.error('Error checking processing status:', error)
    }
  }

  // Poll for processing status when processing is active
  useEffect(() => {
    if (processingStatus.isProcessing) {
      processingStatusIntervalRef.current = setInterval(checkProcessingStatus, 2000) // Poll every 2 seconds
    } else {
      if (processingStatusIntervalRef.current) {
        clearInterval(processingStatusIntervalRef.current)
        processingStatusIntervalRef.current = null
      }
    }

    return () => {
      if (processingStatusIntervalRef.current) {
        clearInterval(processingStatusIntervalRef.current)
      }
    }
  }, [processingStatus.isProcessing])

  // Initial processing status check
  useEffect(() => {
    checkProcessingStatus()
  }, [])

  // Listen for email processing events
  useEffect(() => {
    const handleEmailProcessed = (event: CustomEvent) => {
      const { emailId, categoryId, jobType } = event.detail || {}

      // Remove from processing set when completed
      if (jobType === 'reprocess' && emailId) {
        setProcessingEmails(prev => {
          const newSet = new Set(prev)
          newSet.delete(emailId)
          return newSet
        })

        // Update the email's category in the UI
        setEmails(prevEmails =>
          prevEmails.map(email =>
            email.id === emailId
              ? { ...email, category: categoryId ? 'Updated' : 'Autre' }
              : email
          )
        )
        console.log(`✅ Email ${emailId} processing completed`)
      }
    }

    const handleCategoryReprocessingStarted = (event: CustomEvent) => {
      const { emailIds } = event.detail || {}

      // Mark all these emails as processing
      if (emailIds && Array.isArray(emailIds)) {
        setProcessingEmails(prev => {
          const newSet = new Set(prev)
          emailIds.forEach((id: string) => newSet.add(id))
          return newSet
        })
        console.log(`📧 Marked ${emailIds.length} emails as processing`)

        // Start polling for processing status
        checkProcessingStatus()
      } else {
        console.warn('⚠️ No emailIds provided in category reprocessing event')
      }
    }

    window.addEventListener('email-processed', handleEmailProcessed as EventListener)
    window.addEventListener('category-reprocessing-started', handleCategoryReprocessingStarted as EventListener)

    return () => {
      window.removeEventListener('email-processed', handleEmailProcessed as EventListener)
      window.removeEventListener('category-reprocessing-started', handleCategoryReprocessingStarted as EventListener)
    }
  }, [setEmails, processingStatus.isProcessing])

  const filteredEmails = useMemo(() => emails.filter((email) => {
    const matchesSearch =
      email.subject.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
      email.sender.toLowerCase().includes(debouncedSearchTerm.toLowerCase())
    const matchesPriority = selectedPriority === "all" || email.priority === selectedPriority
    const matchesStatus =
      selectedStatus === "all" || (emailStatusData[email.id] && emailStatusData[email.id].status === selectedStatus)

    // Handle different views based on activeFilter
    if (selectedStatus === "all") {
      const isSentEmail = email.sender.toLowerCase() === currentAccount?.email.toLowerCase()
      const status = emailStatusData[email.id]?.status || "à traiter"

      // For inbox view, show only unhandled emails (à traiter and en attente client)
      if (activeFilter === "inbox") {
        if (isSentEmail) {
          // Sent emails don't need status filtering in inbox
          return matchesSearch && matchesPriority
        }
        // Show emails that need attention (not completed)
        return matchesSearch && matchesPriority && (status === "à traiter" || status === "en attente client")
      }

      // For handled view, show only completed emails
      if (activeFilter === "handled") {
        if (isSentEmail) {
          return false // Don't show sent emails in handled view
        }
        return matchesSearch && matchesPriority && status === "terminé"
      }

      // For category filters, let the server-side filtering handle it
      if (activeFilter.startsWith("category:")) {
        return matchesSearch && matchesPriority
      }

      if (isSentEmail) {
        return matchesSearch && matchesPriority
      }
      return matchesSearch && matchesPriority
    }

    return matchesSearch && matchesPriority && matchesStatus
  }), [emails, debouncedSearchTerm, selectedPriority, selectedStatus, emailStatusData, currentAccount?.email, activeFilter])



  // Lazy loading functions
  const fetchEmailsForPage = async (pageNumber: number) => {
    if (!enableLazyLoading || !currentAccount?.accessToken) {
      return;
    }

    // Cancel previous request if still pending
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    // Create new abort controller for this request
    abortControllerRef.current = new AbortController();

    // Check cache first
    const cacheKey = `${activeFilter}-${pageNumber}-${emailsPerPage}`;
    const cachedData = localCache.get(cacheKey);
    if (cachedData && Date.now() - cachedData.timestamp < 30000) { // 30 second cache
      console.log("🚀 EMAIL-LIST: Using cached data");
      setInternalEmails(cachedData.emails);
      setTotalEmailCount(cachedData.totalCount);
      setCurrentPage(pageNumber);
      if (onTotalCountChange) {
        onTotalCountChange(cachedData.totalCount);
      }
      return;
    }

    setInternalIsLoading(true);

    try {
      // For parent accounts, we need to fetch emails from both parent and child accounts
      if (isParentAccount) {
        // OPTIMIZATION: Use parent-child endpoint that includes child account emails
        const response = await fetch(`/api/emails/parent-child?page=${pageNumber}&limit=${emailsPerPage}&filter=${activeFilter}`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${currentAccount.accessToken}`,
          },
          signal: abortControllerRef.current.signal,
        });

        if (!response.ok) {
          const errorText = await response.text();
          console.error("🚀 PARENT-CHILD: API error response:", errorText);
          throw new Error(`Failed to fetch emails: ${response.statusText} - ${errorText}`);
        }

        const data = await response.json();
        const newEmails = data.emails || [];

        // OPTIMIZATION: Extract status data from enriched emails
        const statusDataMap: Record<string, { status: EmailStatusType; hasNotes: boolean; isRead: boolean }> = {};
        let hasAnyStatusData = false;

        if (newEmails.length > 0) {
          newEmails.forEach((email: any) => {
            if (email.statusData) {
              statusDataMap[email.id] = email.statusData;
              hasAnyStatusData = true;
              // Remove statusData from email object to keep it clean
              delete email.statusData;
            }
          });

          // Update status data immediately if we found any
          if (hasAnyStatusData) {
            console.log(`🚀 OPTIMIZED: Extracted status data for ${Object.keys(statusDataMap).length} emails`);
            setEmailStatusData(prev => ({ ...prev, ...statusDataMap }));
          } else {
            console.warn('⚠️ OPTIMIZED: No status data found in emails response');
          }
        }

        // Cache the response
        setLocalCache(prev => new Map(prev.set(cacheKey, {
          emails: newEmails,
          totalCount: data.totalCount,
          timestamp: Date.now()
        })));

        // For pagination, always replace emails with the current page's emails
        setInternalEmails(newEmails);

        // Update pagination state
        setHasMorePages(newEmails.length === emailsPerPage);
        if (data.totalCount !== undefined) {
          setTotalEmailCount(data.totalCount);
          // Pass the total count back to parent component
          if (onTotalCountChange) {
            onTotalCountChange(data.totalCount);
          }
        }
        setCurrentPage(pageNumber);
        setHasInitialLoad(true); // Mark that we've completed initial load

        // FALLBACK: If no status data was found, load it separately
        if (newEmails.length > 0 && Object.keys(statusDataMap).length === 0) {
          console.log('🔄 FALLBACK: Loading status data separately since none was found in optimized response');
          setTimeout(async () => {
            try {
              const emailIds = newEmails.map((email: any) => email.id);
              const response = await fetch('/api/emails/status-data/batch', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({ emailIds })
              });

              if (response.ok) {
                const data = await response.json();
                const fallbackStatusData = data.statusData || {};
                console.log(`✅ FALLBACK: Loaded status data for ${Object.keys(fallbackStatusData).length} emails`);
                setEmailStatusData(prev => ({ ...prev, ...fallbackStatusData }));
              }
            } catch (error) {
              console.error('Error loading fallback status data:', error);
            }
          }, 50); // Small delay to not block UI
        }
      } else {
        // OPTIMIZATION: Use optimized endpoint that includes status data
        const response = await fetch(`/api/emails/optimized?page=${pageNumber}&limit=${emailsPerPage}&filter=${activeFilter}`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${currentAccount.accessToken}`,
          },
          signal: abortControllerRef.current.signal,
        });

        if (!response.ok) {
          throw new Error(`Failed to fetch emails: ${response.statusText}`);
        }

        const data = await response.json();
        const newEmails = data.emails || [];

        // 🔧 FIX: Handle new Gmail accounts that have never used the app
        // If no emails found and this is the first page, trigger initial email fetch for new users
        // This solves the bug where new Gmail accounts show empty inbox because no emails were ever fetched from Gmail API
        if (newEmails.length === 0 && pageNumber === 1 && data.totalCount === 0) {
          console.log("🆕 No emails found for new user, triggering initial email fetch...");

          // Show toast to inform user
          toast({
            title: "Welcome! Setting up your emails...",
            description: "We're fetching your recent emails. This may take a moment.",
          });

          try {
            // Trigger initial email fetch
            const fetchResponse = await fetch('/api/emails?refresh=true', {
              method: "GET",
              headers: {
                Authorization: `Bearer ${currentAccount.accessToken}`,
              },
            });

            if (fetchResponse.ok) {
              console.log("✅ Initial email fetch completed, reloading emails...");

              // Retry the optimized endpoint to get the newly fetched emails
              const retryResponse = await fetch(`/api/emails/optimized?page=${pageNumber}&limit=${emailsPerPage}&filter=${activeFilter}`, {
                method: "GET",
                headers: {
                  Authorization: `Bearer ${currentAccount.accessToken}`,
                },
                signal: abortControllerRef.current.signal,
              });

              if (retryResponse.ok) {
                const retryData = await retryResponse.json();
                const retryEmails = retryData.emails || [];

                if (retryEmails.length > 0) {
                  console.log(`🎉 Successfully loaded ${retryEmails.length} emails for new user`);

                  // Show success toast
                  toast({
                    title: "Emails loaded successfully!",
                    description: `Found ${retryEmails.length} recent emails in your account.`,
                  });

                  // Update with the newly fetched emails
                  setInternalEmails(retryEmails);
                  setTotalEmailCount(retryData.totalCount || 0);
                  setCurrentPage(pageNumber);
                  setHasInitialLoad(true);

                  if (onTotalCountChange) {
                    onTotalCountChange(retryData.totalCount || 0);
                  }

                  // Cache the result
                  const cacheKey = `${activeFilter}-${pageNumber}-${emailsPerPage}`;
                  localCache.set(cacheKey, {
                    emails: retryEmails,
                    totalCount: retryData.totalCount || 0,
                    timestamp: Date.now()
                  });

                  setInternalIsLoading(false);
                  return;
                } else {
                  // Still no emails found after fetch
                  console.log("ℹ️ No emails found even after initial fetch - user may have an empty inbox");
                  toast({
                    title: "No emails found",
                    description: "Your Gmail account appears to be empty or you may not have received any emails in the last 30 days.",
                  });
                }
              }
            }
          } catch (fetchError) {
            console.error("❌ Failed to fetch initial emails for new user:", fetchError);

            // Show error toast
            toast({
              title: "Failed to load emails",
              description: "There was an issue loading your emails. Please try refreshing the page.",
              variant: "destructive",
            });

            // Continue with empty state rather than failing completely
          }
        }

        // OPTIMIZATION: Extract status data from enriched emails
        const statusDataMap: Record<string, { status: EmailStatusType; hasNotes: boolean; isRead: boolean }> = {};
        let hasAnyStatusData = false;

        if (newEmails.length > 0) {
          newEmails.forEach((email: any) => {
            if (email.statusData) {
              statusDataMap[email.id] = email.statusData;
              hasAnyStatusData = true;
              // Remove statusData from email object to keep it clean
              delete email.statusData;
            }
          });

          // Update status data immediately if we found any
          if (hasAnyStatusData) {
            console.log(`🚀 OPTIMIZED: Extracted status data for ${Object.keys(statusDataMap).length} emails`);
            setEmailStatusData(prev => ({ ...prev, ...statusDataMap }));
          } else {
            console.warn('⚠️ OPTIMIZED: No status data found in emails response');
          }
        }

        // Cache the response
        setLocalCache(prev => new Map(prev.set(cacheKey, {
          emails: newEmails,
          totalCount: data.totalCount,
          timestamp: Date.now()
        })));

        // For pagination, always replace emails with the current page's emails
        setInternalEmails(newEmails);

        // Update pagination state
        setHasMorePages(newEmails.length === emailsPerPage);
        if (data.totalCount !== undefined) {
          setTotalEmailCount(data.totalCount);
          // Pass the total count back to parent component
          if (onTotalCountChange) {
            onTotalCountChange(data.totalCount);
          }
        }
        setCurrentPage(pageNumber);
        setHasInitialLoad(true); // Mark that we've completed initial load

        // FALLBACK: If no status data was found, load it separately
        if (newEmails.length > 0 && Object.keys(statusDataMap).length === 0) {
          console.log('🔄 FALLBACK: Loading status data separately since none was found in optimized response');
          setTimeout(async () => {
            try {
              const emailIds = newEmails.map((email: any) => email.id);
              const response = await fetch('/api/emails/status-data/batch', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({ emailIds })
              });

              if (response.ok) {
                const data = await response.json();
                const fallbackStatusData = data.statusData || {};
                console.log(`✅ FALLBACK: Loaded status data for ${Object.keys(fallbackStatusData).length} emails`);
                setEmailStatusData(prev => ({ ...prev, ...fallbackStatusData }));
              }
            } catch (error) {
              console.error('Error loading fallback status data:', error);
            }
          }, 50); // Small delay to not block UI
        }
      }

    } catch (error: any) {
      // Don't show error for aborted requests
      if (error.name !== 'AbortError') {
        console.error("Error loading emails for page:", error);
        toast({
          title: "Error",
          description: "Failed to load emails. Please try again.",
          variant: "destructive",
        });
      }
    } finally {
      setInternalIsLoading(false);
    }
  };

  // Cleanup abort controller on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  // Debounce search term for better performance
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 300); // 300ms debounce

    return () => clearTimeout(timer);
  }, [searchTerm]);

  const loadFirstPage = async (preservePaginationState = false) => {
    if (!preservePaginationState) {
      setCurrentPage(1);
      setTotalPages(1); // Reset total pages when loading first page
    }
    await fetchEmailsForPage(1);
  };


  const refreshWithNewEmails = async () => {
    if (!currentAccount?.accessToken) return;

    setInternalIsLoading(true);

    try {
      console.log("🔍 Fetching new emails...");

      // Save current pagination state before refresh
      const savedPaginationState = {
        currentPage,
        totalPages,
        totalEmailCount,
        hasInitialLoad
      };

      // Directly fetch new emails - this will return empty array if no new emails
      const response = await fetch(`/api/emails/fetch-new`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${currentAccount.accessToken}`,
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch new emails: ${response.statusText}`);
      }

      const fetchData = await response.json();
      const newEmailCount = fetchData.newEmails || 0;
      const categorization = fetchData.categorization || {};
      const categorizedCount = categorization.processed || 0;

      console.log(`✅ ${newEmailCount} new emails fetched and processed`);
      console.log(`🤖 ${categorizedCount} emails auto-categorized`);

      // Clear cache to ensure fresh data
      setLocalCache(new Map());

      // Load the first page with fresh data, preserving pagination state
      await loadFirstPage(true);

      // Restore pagination state after refresh to maintain current page
      // But only if we had a valid pagination state before
      if (savedPaginationState.totalEmailCount > 0) {
        // Update the pagination cache with the saved state
        paginationCacheRef.current = savedPaginationState;
        
        // If the saved page is still valid, restore it
        if (savedPaginationState.currentPage <= totalPages && savedPaginationState.currentPage > 0) {
          setCurrentPage(savedPaginationState.currentPage);
          setTotalPages(savedPaginationState.totalPages);
          setTotalEmailCount(savedPaginationState.totalEmailCount);
          setHasInitialLoad(savedPaginationState.hasInitialLoad);
        }
      }

      // Show appropriate toast based on results (with debounce to prevent duplicates)
      const now = Date.now();
      const timeSinceLastToast = now - lastToastTimeRef.current;

      // Only show toast if it's been at least 3 seconds since the last one
      if (timeSinceLastToast > 3000) {
        lastToastTimeRef.current = now;

        if (newEmailCount === 0) {
          toast({
            title: "Everything is up to date",
            description: "No new emails found.",
            variant: "default",
          });
        } else {
          // Enhanced toast with categorization info
          const categorizationText = categorizedCount > 0
            ? ` (${categorizedCount} auto-categorized)`
            : '';

          toast({
            title: "Emails refreshed",
            description: `${newEmailCount} new email${newEmailCount > 1 ? 's' : ''} found and loaded${categorizationText}.`,
            variant: "default",
          });

          // Show categorization results if available
          if (categorization.results && categorization.results.length > 0) {
            console.log('🤖 Categorization results:', categorization.results);

            // Optional: Show detailed categorization in a separate toast
            setTimeout(() => {
              const categoryBreakdown = categorization.results.reduce((acc: any, result: any) => {
                acc[result.categoryName] = (acc[result.categoryName] || 0) + 1;
                return acc;
              }, {});
              const categoryText = Object.entries(categoryBreakdown)
                .map(([category, count]) => `${count} → ${category}`)
                .join(', ');

              if (categoryText) {
                toast({
                  title: "Auto-categorization complete",
                  description: `Categories assigned: ${categoryText}`,
                  variant: "default",
                });
              }
            }, 1500); // Show after main toast
          }
        }
      }

    } catch (error) {
      console.error("Error refreshing emails:", error);
      toast({
        title: "Error",
        description: "Failed to refresh emails. Please try again.",
        variant: "destructive",
      });
    } finally {
      setInternalIsLoading(false);
    }
  };



  // Memoized page change handler to prevent unnecessary re-renders
  const handlePageChange = useCallback((newPage: number) => {
    if (newPage < 1 || newPage > totalPages || newPage === currentPage) return;

    if (enableLazyLoading) {
      fetchEmailsForPage(newPage);
    } else {
      setCurrentPage(newPage);
    }
  }, [enableLazyLoading, totalPages, currentPage, fetchEmailsForPage]);



  // Group emails by thread and show only the latest from each thread - optimized with useMemo
  const threadGroupedEmails = useMemo(() => {
    // Group emails by threadId
    const threads: Record<string, Email[]> = {}

    filteredEmails.forEach(email => {
      const threadKey = email.threadId || email.id
      if (!threads[threadKey]) {
        threads[threadKey] = []
      }
      threads[threadKey].push(email)
    })

    // Get the latest email from each thread
    const latestFromEachThread = Object.values(threads).map(threadEmails => {
      // Sort by date (newest first)
      const sorted = [...threadEmails].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      const latest = sorted[0]

      // Add thread metadata
      return {
        ...latest,
        threadSize: threadEmails.length,
        isThreaded: threadEmails.length > 1,
        replyCount: threadEmails.length - 1, // Subtract 1 for the original email
        threadEmails: sorted // Store all emails in the thread for reference
      }
    })

    return latestFromEachThread
  }, [filteredEmails])

  // Sort the thread-grouped emails based on selected sort option - optimized with useMemo
  const sortedEmails = useMemo(() => {
    return [...threadGroupedEmails].sort((a, b) => {
      const dateA = new Date(a.date).getTime()
      const dateB = new Date(b.date).getTime()

      if (sortOption === "newest") {
        return dateB - dateA // newest first
      } else if (sortOption === "oldest") {
        return dateA - dateB // oldest first
      } else if (sortOption === "waiting") {
        // Sort by waiting time (longest first), but only for unhandled emails
        const statusA = emailStatusData[a.id]?.status || "à traiter"
        const statusB = emailStatusData[b.id]?.status || "à traiter"

        // First sort by status (à traiter first, then en attente client, then terminé)
        if (statusA !== statusB) {
          if (statusA === "à traiter") return -1
          if (statusB === "à traiter") return 1
          if (statusA === "en attente client") return -1
          if (statusB === "en attente client") return 1
        }

        // Then sort by date within the same status
        if (statusA === "à traiter" && statusB === "à traiter") {
          return dateA - dateB // oldest first for "à traiter"
        } else if (statusA === "en attente client" && statusB === "en attente client") {
          return dateA - dateB // oldest first for "en attente client"
        }

        return dateB - dateA // newest first for other cases
      }

      return 0
    })
  }, [threadGroupedEmails, sortOption, emailStatusData])


  // Optimize displayed emails with virtual scrolling for large lists
  const displayedEmails = useMemo(() => {
    if (enableLazyLoading) {
      return sortedEmails // Show all loaded emails when lazy loading (they're already paginated from server)
    } else {
      return sortedEmails.slice((currentPage - 1) * emailsPerPage, currentPage * emailsPerPage)
    }
  }, [enableLazyLoading, sortedEmails, currentPage, emailsPerPage])

  // Calculate total pages for traditional pagination
  useEffect(() => {
    if (!enableLazyLoading) {
      const calculatedTotalPages = Math.max(1, Math.ceil(sortedEmails.length / emailsPerPage))
      setTotalPages(calculatedTotalPages)
    } else {
      // For lazy loading, calculate total pages based on total email count from server
      if (totalEmailCount > 0) {
        const calculatedTotalPages = Math.max(1, Math.ceil(totalEmailCount / emailsPerPage))
        setTotalPages(calculatedTotalPages)
      }
    }
  }, [enableLazyLoading, sortedEmails.length, emailsPerPage, totalEmailCount])

  // Track modal state to prevent pagination reset when modal opens
  const modalStateRef = useRef(debouncedModalOpen)

  // Update modal state ref when it changes (using debounced value)
  useEffect(() => {
    const wasOpen = modalStateRef.current
    modalStateRef.current = debouncedModalOpen

    // When modal opens, save current pagination state
    if (!wasOpen && debouncedModalOpen) {
      console.log('📧 Modal opened - saving pagination state:', {
        currentPage,
        totalPages,
        totalEmailCount,
        hasInitialLoad
      })
      paginationCacheRef.current = {
        currentPage,
        totalPages,
        totalEmailCount,
        hasInitialLoad
      }
    }

    // When modal closes, restore pagination state if it was changed
    if (wasOpen && !debouncedModalOpen) {
      const cached = paginationCacheRef.current
      if (cached.currentPage !== currentPage || cached.totalPages !== totalPages) {
        console.log('📧 Modal closed - restoring pagination state:', cached)
        setCurrentPage(cached.currentPage)
        setTotalPages(cached.totalPages)
        setTotalEmailCount(cached.totalEmailCount)
        setHasInitialLoad(cached.hasInitialLoad)
      }
    }
  }, [debouncedModalOpen, currentPage, totalPages, totalEmailCount, hasInitialLoad])

  // Reset current page when filters or sorting change (but preserve pagination when only modal state changes)
  useEffect(() => {
    // Skip pagination reset if modal is currently open
    if (modalStateRef.current) {
      console.log('📧 Skipping pagination reset - modal is open')
      return
    }

    const currentFilters = {
      searchTerm: debouncedSearchTerm,
      priority: selectedPriority,
      status: selectedStatus,
      sortOption,
      activeFilter
    }

    // Check if any actual filter has changed (not just modal state)
    const filtersChanged =
      prevFiltersRef.current.searchTerm !== currentFilters.searchTerm ||
      prevFiltersRef.current.priority !== currentFilters.priority ||
      prevFiltersRef.current.status !== currentFilters.status ||
      prevFiltersRef.current.sortOption !== currentFilters.sortOption ||
      prevFiltersRef.current.activeFilter !== currentFilters.activeFilter

    // Only reset pagination if filters actually changed
    if (filtersChanged) {
      console.log('📧 Filters changed, resetting pagination:', {
        prev: prevFiltersRef.current,
        current: currentFilters
      })

      setCurrentPage(1)
      // Reset pagination state when switching filters
      setTotalPages(1)
      setTotalEmailCount(0)

      // For lazy loading, reload the first page when filters change
      if (enableLazyLoading && currentAccount?.accessToken) {
        setInternalIsLoading(true);
        setHasInitialLoad(false);
        // Clear current emails to show skeleton
        setInternalEmails([]);
        // Clear cache when filter changes to avoid stale data
        setLocalCache(new Map());
        loadFirstPage();
      }

      // Update the previous filters ref
      prevFiltersRef.current = currentFilters
    } else {
      console.log('📧 No filter changes detected, preserving pagination state')
    }
  }, [debouncedSearchTerm, selectedPriority, selectedStatus, sortOption, activeFilter])

  // Ensure current page is within valid range (but not when modal is open)
  useEffect(() => {
    if (!debouncedModalOpen && currentPage > totalPages && totalPages > 0) {
      console.log('📧 Adjusting current page to valid range:', { currentPage, totalPages })
      setCurrentPage(totalPages)
    }
  }, [totalPages, currentPage, debouncedModalOpen])

  const getPriorityIcon = (priority: string) => {
    switch (priority) {
      case "urgent":
        return <AlertCircle className="h-4 w-4 text-red-400" />
      case "important":
        return <Star className="h-4 w-4 text-amber-400" />
      case "low":
        return <Clock className="h-4 w-4 text-slate-400" />
      default:
        return null
    }
  }

  const getWaitingTime = (dateString: string) => {
    try {
      const emailDate = new Date(dateString)
      return formatDistanceToNow(emailDate, { addSuffix: false, locale: fr })
    } catch (error) {
      return "Unknown"
    }
  }

  const getWaitingTimeLabel = (dateString: string) => {
    try {
      const emailDate = new Date(dateString)
      const now = new Date()
      const diffHours = differenceInHours(now, emailDate)

      if (diffHours < 24) {
        return `Waiting ${diffHours}h`
      } else {
        const days = Math.floor(diffHours / 24)
        return `Waiting ${days}d`
      }
    } catch (error) {
      return "Waiting"
    }
  }

  // Enhanced waiting time label with conversation indicator
  const getWaitingTimeLabelWithConversation = (email: Email) => {
    const waitingTime = getWaitingTimeLabel(email.date)

    // Check if this email is part of a thread (has replies or is threaded)
    if (email.replyCount && email.replyCount > 0) {
      return (
        <div className="flex items-center gap-1">
          <MessageSquare className="h-3 w-3 text-blue-400" />
          <span>
            Thread ({email.replyCount + 1}) • {waitingTime}
          </span>
        </div>
      )
    }

    if (email.isThreaded || (email.threadSize && email.threadSize > 1)) {
      return (
        <div className="flex items-center gap-1">
          <MessageSquare className="h-3 w-3 text-blue-400" />
          <span>
            Thread ({email.threadSize || 1}) • {waitingTime}
          </span>
        </div>
      )
    }

    // Show account name for parent account emails
    if (isParentAccount && email.userEmail && email.userEmail !== currentAccount?.email) {
      const childAccount = childAccounts.find(acc => acc.email === email.userEmail);
      const accountName = childAccount ? childAccount.name : email.userEmail;

      return (
        <div className="flex items-center gap-1">
          <span className="text-xs bg-blue-500/20 text-blue-300 px-1.5 py-0.5 rounded">
            {accountName}
          </span>
          <span>• {waitingTime}</span>
        </div>
      )
    }

    return waitingTime
  }

  const getAgeIndicatorColor = (dateString: string) => {
    try {
      const emailDate = new Date(dateString)
      const now = new Date()
      const diffHours = differenceInHours(now, emailDate)

      if (diffHours < 4) {
        return "bg-emerald-500" // Fresh - green
      } else if (diffHours < 24) {
        return "bg-amber-500" // Medium - amber
      } else {
        return "bg-red-500" // Old - red
      }
    } catch (error) {
      return "bg-gray-500"
    }
  }

  const getAgeIndicatorProgress = (dateString: string) => {
    try {
      const emailDate = new Date(dateString)
      const now = new Date()
      const diffMinutes = differenceInMinutes(now, emailDate)

      // Cap at 48 hours (2880 minutes)
      const maxMinutes = 2880
      const progress = Math.min((diffMinutes / maxMinutes) * 100, 100)
      return Math.round(progress)
    } catch (error) {
      return 0
    }
  }

  // ✅ Helper function to check if email has any attachments (original email or replies)
  const hasAnyAttachments = (email: Email) => {
    // Check main email attachments
    const emailHasAttachments = email.attachments && email.attachments.length > 0

    // Check if any replies have attachments
    const hasReplyAttachments = email.hasReplyAttachments || false

    return emailHasAttachments || hasReplyAttachments
  }

  // ✅ Helper function to get attachment display info
  const getAttachmentDisplayInfo = (email: Email) => {
    let totalCount = 0
    let displayName = ""

    // Count and get name from main email attachments
    if (email.attachments && email.attachments.length > 0) {
      totalCount += email.attachments.length
      displayName = email.attachments[0].filename
    }

    // Add reply attachment count and name if no main email attachments
    if (email.replyAttachmentCount) {
      totalCount += email.replyAttachmentCount
      if (!displayName && email.firstReplyAttachmentName) {
        displayName = email.firstReplyAttachmentName
      }
    }

    // Truncate filename if too long
    const truncatedName = displayName.length > 20 ? `${displayName.slice(0, 20)}...` : displayName

    // Add count indicator if multiple attachments
    const countText = totalCount > 1 ? ` (+${totalCount - 1})` : ""

    return `${truncatedName}${countText}`
  }

  const handleSelectEmail = (emailId: string) => {
    setSelectedEmails((prev) => (prev.includes(emailId) ? prev.filter((id) => id !== emailId) : [...prev, emailId]))
  }

  const handleSelectAll = () => {
    if (selectedEmails.length === displayedEmails.length) {
      setSelectedEmails([])
    } else {
      setSelectedEmails(displayedEmails.map((email) => email.id))
    }
  }

  const handleBulkAction = async (action: "archive") => {
    try {
      // Archive
      const promises = selectedEmails.map((id) => archiveEmail(id))
      await Promise.all(promises)

      toast({
        title: "Emails archived",
        description: `${selectedEmails.length} email(s) archived.`,
      })

      setSelectedEmails([])
      onRefresh()
    } catch (error) {
      toast({
        title: "Error",
        description: `Failed to ${action} selected emails.`,
        variant: "destructive",
      })
    }
  }

  const handleEmailClick = async (email: Email) => {
    setSelectedEmail(email)
    // Note: We don't mark as read here - only when replied or marked as "no response needed"
  }

  const handleChangePriority = async (emailId: string, priority: string) => {
    try {
      await updateEmailPriority(emailId, priority)
      toast({
        title: "Priority updated",
        description: `Email marked as ${priority}`,
      })
      onRefresh()
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update email priority.",
        variant: "destructive",
      })
    }
  }

  const handleChangeCategory = async (emailId: string, newCategory: string) => {
    // Prevent category changes for emails being processed (either old system or AI requests)
    if (processingEmails.has(emailId) || pendingAIRequests.has(emailId)) {
      toast({
        title: "Cannot change category",
        description: "This email is currently being processed. Please wait.",
        variant: "destructive",
      })
      return
    }

    try {
      // Update the email category locally first for immediate feedback
      setEmails((prev) =>
        prev.map((email) => (email.id === emailId ? { ...email, category: newCategory as any } : email)),
      )

      // Save the category assignment persistently
      saveEmailCategory(emailId, newCategory, currentAccount?.email || "")

      // Update local state
      setEmailCategories((prev) => ({
        ...prev,
        [emailId]: newCategory,
      }))

      // Dispatch event to refresh category counts in dashboard
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("category-counts-changed", {
            detail: { emailId, newCategory },
          }),
        )
      }

      toast({
        title: "Category updated",
        description: `Email moved to ${newCategory}`,
      })
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update email category.",
        variant: "destructive",
      })
    }
  }

  const handleStatusChange = (emailId: string, status: EmailStatusType) => {
    // Update local state for immediate feedback
    setEmailStatusData((prev) => ({
      ...prev,
      [emailId]: {
        ...prev[emailId],
        status,
      },
    }))

    // Update status in storage
    updateEmailStatus(emailId, status)

    onRefresh()
  }

  const handleBulkStatusChange = async (status: EmailStatusType) => {
    try {
      // Update status for all selected emails (excluding sent emails)
      const eligibleEmails = selectedEmails.filter(emailId => {
        const email = emails.find(e => e.id === emailId)
        return email && email.sender.toLowerCase() !== currentAccount?.email.toLowerCase()
      })

      eligibleEmails.forEach((emailId) => {
        handleStatusChange(emailId, status)
      })

      toast({
        title: "Status updated",
        description: `${eligibleEmails.length} email(s) updated to ${status === "à traiter" ? "À traiter" : status === "en attente client" ? "En attente client" : "Terminé"}`,
      })
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update email statuses.",
        variant: "destructive",
      })
    }
  }

  const handleAddNote = (email: Email) => {
    setSelectedEmailForNote(email)
    setAddNoteModalOpen(true)
  }

  const handleNoteAdded = async () => {
    // Refresh email statuses to show the note icon
    const loadEmailStatuses = async () => {
      const statusData: Record<string, { status: EmailStatusType; hasNotes: boolean; isRead: boolean }> = {}

      emails.forEach(async (email) => {
        const data = await getEmailStatusData(email.id)
        statusData[email.id] = {
          status: data.status,
          hasNotes: data.notes && data.notes.length > 0,
          isRead: data.isRead,
        }
      })

      setEmailStatusData(statusData)
      onRefresh()
    }

    loadEmailStatuses()
  }

  // Show skeleton when:
  // 1. Dashboard is loading (refresh button spinning) AND no emails
  // 2. Lazy loading is enabled AND (loading OR no initial load) AND no emails
  // 3. Filter has changed and we're loading new data
  // 4. First time entering the app (no initial load completed)
  const shouldShowSkeleton = enableLazyLoading
    ? ((internalIsLoading || !hasInitialLoad) && emails.length === 0)
    : (propIsLoading && emails.length === 0)

  // Show skeleton loading state when the refresh button is loading
  // The skeleton should follow the same state as the refresh button (propIsLoading from dashboard)

  if (shouldShowSkeleton) {
    return (
      <Card className="shadow-md bg-card border-border">
        <CardContent className="p-4">
          {/* Search and filter skeleton */}
          <div className="flex flex-col md:flex-row items-start md:items-center gap-4 mb-4">
            <div className="relative flex-1 w-full">
              <Skeleton className="h-10 w-full bg-muted" />
            </div>
            <div className="flex flex-wrap gap-2 w-full md:w-auto">
              <>
                <Skeleton className="h-10 w-[180px] bg-muted" />
                <Skeleton className="h-10 w-[180px] bg-muted" />
              </>
              <Skeleton className="h-10 w-[180px] bg-muted" />
            </div>
          </div>

          {/* Email list skeleton */}
          <div className="space-y-2">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="flex items-start gap-2 p-2 rounded-md bg-accent/20">
                <Skeleton className="h-4 w-4 mt-1.5 bg-muted" />
                <Skeleton className="h-8 w-8 rounded-full mt-1 bg-muted" />
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <Skeleton className="h-4 w-32 bg-muted" />
                    <Skeleton className="h-4 w-16 bg-muted ml-auto" />
                  </div>
                  <Skeleton className="h-4 w-full bg-muted" />
                  <Skeleton className="h-3 w-3/4 mt-2 bg-muted" />
                  <div className="flex items-center gap-2 mt-2">
                    <Skeleton className="h-5 w-16 bg-muted" />
                    <Skeleton className="h-5 w-20 bg-muted" />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Loading indicator */}
          <div className="flex items-center justify-center mt-6 py-4">
            <div className="flex items-center gap-2 text-muted-foreground">
              <div className="animate-spin rounded-full h-4 w-4 border-t border-b border-primary"></div>
              <span className="text-sm">Loading emails...</span>
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <TooltipProvider>
      <Card className="shadow-md bg-card border-border">
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row items-start md:items-center gap-4 mb-4">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search emails..."
                className="pl-8 bg-background border-border text-foreground"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap gap-2 w-full md:w-auto">
              <>
                <Select
                  value={selectedStatus as string}
                  onValueChange={(value) => setSelectedStatus(value as EmailStatusType | "all")}
                >
                  <SelectTrigger className="w-[180px] bg-background border-border text-foreground">
                    <Filter className="h-4 w-4 mr-2 text-muted-foreground" />
                    <SelectValue placeholder="Filter by status" />
                  </SelectTrigger>
                  <SelectContent className="bg-popover border-border">
                    <SelectItem value="all" className="text-foreground">
                      All Statuses
                    </SelectItem>
                    <SelectItem value="à traiter" className="text-blue-400">
                      À traiter
                    </SelectItem>
                    <SelectItem value="en attente client" className="text-orange-400">
                      En attente client
                    </SelectItem>
                    <SelectItem value="terminé" className="text-emerald-400">
                      Terminé
                    </SelectItem>
                  </SelectContent>
                </Select>

                <Select value={selectedPriority} onValueChange={setSelectedPriority}>
                  <SelectTrigger className="w-[180px] bg-background border-border text-foreground">
                    <AlertCircle className="h-4 w-4 mr-2 text-muted-foreground" />
                    <SelectValue placeholder="Filter by priority" />
                  </SelectTrigger>
                  <SelectContent className="bg-popover border-border">
                    <SelectItem value="all" className="text-foreground">
                      All Priorities
                    </SelectItem>
                    <SelectItem value="urgent" className="text-red-400">
                      Urgent
                    </SelectItem>
                    <SelectItem value="important" className="text-amber-400">
                      Important
                    </SelectItem>
                    <SelectItem value="low" className="text-slate-400">
                      Low
                    </SelectItem>
                  </SelectContent>
                </Select>
              </>


              <Select value={sortOption} onValueChange={(value) => setSortOption(value as SortOption)}>
                <SelectTrigger className="w-[180px] bg-background border-border text-foreground">
                  <ArrowUpDown className="h-4 w-4 mr-2 text-muted-foreground" />
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent className="bg-popover border-border">
                  <SelectItem value="waiting" className="text-foreground">
                    Longest Waiting
                  </SelectItem>
                  <SelectItem value="newest" className="text-foreground">
                    Newest First
                  </SelectItem>
                  <SelectItem value="oldest" className="text-foreground">
                    Oldest First
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Processing Status Banner */}
          {processingStatus.isProcessing && processingStatus.queueSize > 0 && (
            <div className="bg-blue-50/10 border border-blue-200/20 rounded-lg p-4 mb-4 flex items-center space-x-3">
              <div className="animate-spin h-5 w-5 border-2 border-blue-400 border-t-transparent rounded-full"></div>
              <div className="flex-1">
                <p className="text-sm font-medium text-blue-300">
                  Processing emails for new category...
                </p>
                <p className="text-xs text-blue-400">
                  {processingStatus.processingEmails?.length || processingStatus.queueSize || 0} emails being processed
                </p>
              </div>
              <div className="w-32 bg-blue-200/20 rounded-full h-2">
                <div
                  className="bg-blue-400 h-2 rounded-full transition-all duration-300"
                  style={{
                    width: processingStatus.queueSize > 0
                      ? `${Math.max(10, ((processingStatus.processingEmails?.length || 0) / processingStatus.queueSize) * 100)}%`
                      : '100%'
                  }}
                />
              </div>
            </div>
          )}

          {sortedEmails.length > 0 && (
            <div className="flex items-center gap-2 mb-2">
              <Checkbox
                checked={selectedEmails.length === displayedEmails.length && displayedEmails.length > 0}
                onCheckedChange={handleSelectAll}
                className="border-border"
              />
              <span className="text-sm text-muted-foreground">
                {selectedEmails.length > 0 ? `${selectedEmails.length} selected` : "Select all"}
              </span>
              {selectedEmails.length > 0 && (
                <div className="ml-auto flex flex-wrap gap-2">
                  <>
                    {/* Only show status change for non-sent emails */}
                    {selectedEmails.some(emailId => {
                      const email = emails.find(e => e.id === emailId)
                      return email && email.sender.toLowerCase() !== currentAccount?.email.toLowerCase()
                    }) && (
                        <Select onValueChange={(value) => handleBulkStatusChange(value as EmailStatusType)}>
                          <SelectTrigger className="h-8 px-2 bg-background border-border text-foreground">
                            <span className="text-xs">Change Status</span>
                          </SelectTrigger>
                          <SelectContent className="bg-popover border-border">
                            <SelectItem value="à traiter" className="text-blue-400">
                              À traiter
                            </SelectItem>
                            <SelectItem value="en attente client" className="text-orange-400">
                              En attente client
                            </SelectItem>
                            <SelectItem value="terminé" className="text-emerald-400">
                              Terminé
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      )}

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleBulkAction("archive")}
                      className="border-border text-foreground hover:bg-accent"
                    >
                      <Archive className="h-4 w-4 mr-1" />
                      Archive
                    </Button>
                  </>
                </div>
              )}
            </div>
          )}

          {sortedEmails.length === 0 && !isLoading && !shouldShowSkeleton ? (
            <div className="text-center py-8">
              <div className="text-muted-foreground mb-2">No emails found</div>
              <Button
                variant="outline"
                size="sm"
                onClick={onRefresh}
                className="border-border text-foreground hover:bg-accent"
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                Refresh
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              {displayedEmails.map((email) => {
                const status = emailStatusData[email.id]?.status || "à traiter"
                const hasNotes = emailStatusData[email.id]?.hasNotes || false
                const isRead = emailStatusData[email.id]?.isRead || false


                // Get category color from cache or use default
                const isProcessing = processingEmails.has(email.id) || pendingAIRequests.has(email.id) || !email.category || email.category === ""
                const categoryColor = isProcessing
                  ? { text: "text-yellow-400", bg: "bg-yellow-900/20", border: "border-yellow-500" }
                  : categoryColors[email.category || ""] || { text: "text-gray-400", bg: "bg-gray-900/20", border: "border-gray-500" }
                const ageIndicatorColor = getAgeIndicatorColor(email.date)
                const ageProgress = getAgeIndicatorProgress(email.date)

                return (
                  <div
                    key={email.id}
                    className={`flex items-start gap-2 p-2 rounded-md hover:bg-accent cursor-pointer border-l-4 transition-all duration-200 ${!isRead ? "border-primary bg-accent/40" : "border-transparent bg-accent/20"
                      }`}
                    onClick={() => handleEmailClick(email)}
                  >
                    <Checkbox
                      className="mt-1.5 border-border"
                      checked={selectedEmails.includes(email.id)}
                      onCheckedChange={() => handleSelectEmail(email.id)}
                      onClick={(e) => e.stopPropagation()}
                    />
                    <Avatar className="h-8 w-8 mt-1 bg-muted">
                      <AvatarImage src={`/placeholder-text.png?text=${email.sender[0]}`} alt={email.sender} />
                      <AvatarFallback className="bg-muted text-foreground">{email.sender.charAt(0)}</AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <div
                          className={`font-medium truncate ${!isRead ? "text-foreground font-semibold" : "text-muted-foreground"}`}
                        >
                          {!isRead && <span className="inline-block h-2 w-2 rounded-full bg-primary mr-1.5"></span>}
                          {email.sender}
                        </div>

                        <div className="flex items-center ml-auto space-x-2">
                          {/* Thread indicator for conversations */}
                          {email.isThreaded && email.replyCount > 0 && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <div className="flex items-center gap-1 text-xs text-muted-foreground bg-accent/50 px-2 py-1 rounded">
                                  <MessageSquare className="h-3.5 w-3.5" />
                                  <span>{email.replyCount}</span>
                                </div>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p>Conversation with {email.replyCount} {email.replyCount === 1 ? 'reply' : 'replies'}</p>
                              </TooltipContent>
                            </Tooltip>
                          )}

                          {hasNotes && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <div className="flex items-center">
                                  <StickyNote className="h-4 w-4 text-amber-400" />
                                </div>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p>Has notes</p>
                              </TooltipContent>
                            </Tooltip>
                          )}

                          {/* Email presence indicator */}
                          <EmailPresenceIndicator hasViewers={hasViewers(email.id)} />

                          <div className="flex items-center text-xs text-muted-foreground">
                            <Clock className="h-3.5 w-3.5 mr-1" />
                            {/* ✅ Enhanced waiting time with conversation indicator */}
                            {getWaitingTimeLabelWithConversation(email)}
                          </div>
                        </div>
                      </div>
                      <div className={`text-sm truncate ${!isRead ? "text-foreground" : "text-muted-foreground"}`}>
                        {email.subject}
                      </div>
                      {/* ✅ Fixed attachment display logic */}
                      {hasAnyAttachments(email) && (
                        <div className="flex items-center gap-1 mt-1 text-xs text-muted-foreground">
                          <Paperclip className="h-3.5 w-3.5 flex-shrink-0" />
                          <span className="truncate">{getAttachmentDisplayInfo(email)}</span>
                        </div>
                      )}
                      <div className="mt-1">
                        <Progress value={ageProgress} className={`h-1 w-full ${ageIndicatorColor}`} />
                      </div>
                      <div className="flex items-center gap-2 mt-1.5 text-xs">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Badge className={`bg-transparent border ${categoryColor.border} ${categoryColor.text}`}>
                              {isProcessing ? (
                                <div className="animate-spin h-3 w-3 mr-1 border border-yellow-400 border-t-transparent rounded-full"></div>
                              ) : (
                                <Tag className="h-3 w-3 mr-1" />
                              )}
                              {isProcessing ? "Processing..." : email.category}
                            </Badge>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p>Category: {isProcessing ? "Processing..." : email.category}</p>
                          </TooltipContent>
                        </Tooltip>

                        {email.sender.toLowerCase() !== currentAccount?.email.toLowerCase() && <StatusBadge status={status} />}

                        {email.transferred && <TransferredTag transferredAt={email.transferredAt} />}

                        <div className="ml-auto flex items-center gap-1">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-5 px-1.5 text-xs text-muted-foreground hover:bg-accent"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleAddNote(email)
                                }}
                              >
                                <StickyNote className="h-3 w-3 mr-1" />
                                Note
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>Add a note</p>
                            </TooltipContent>
                          </Tooltip>

                          <div onClick={(e) => e.stopPropagation()}>
                            <CategorySelector
                              currentCategory={email.category || "Autre"}
                              onCategoryChange={(newCategory) => handleChangeCategory(email.id, newCategory)}
                              categories={categories}
                              variant="minimal"
                              disabled={isProcessing}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          <PaginationControls
            totalPages={totalPages}
            enableLazyLoading={enableLazyLoading}
            totalEmailCount={totalEmailCount}
            emailsPerPage={emailsPerPage}
            currentPage={currentPage}
            isLoading={isLoading}
            onPageChange={handlePageChange}
          />

        </CardContent>
      </Card>

      {selectedEmail && (
        <EmailDetails
          email={selectedEmail}
          onClose={() => setSelectedEmail(null)}
          onCategoryChange={handleChangeCategory}
          onPriorityChange={handleChangePriority}
          emailStatusData={emailStatusData[selectedEmail.id]}
          onStatusChange={handleStatusChange}
          categories={categories}
          onRefresh={onRefresh}
          isThreadView={Boolean(selectedEmail.replyCount && selectedEmail.replyCount > 0)}
        />
      )}

      {selectedEmailForNote && (
        <AddNoteModal
          isOpen={addNoteModalOpen}
          onClose={() => {
            setAddNoteModalOpen(false)
            setSelectedEmailForNote(null)
          }}
          emailId={selectedEmailForNote.id}
          emailSubject={selectedEmailForNote.subject}
          onSuccess={handleNoteAdded}
        />
      )}
    </TooltipProvider>
  )
})

EmailList.displayName = "EmailList"

export default EmailList
