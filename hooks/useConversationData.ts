import { useState, useEffect, useCallback, useRef } from 'react'
import type { EmailReply } from '../lib/types'

export interface ConversationReply {
  id: string
  type: 'email' | 'user'
  sender?: string
  body: string
  cleanBody?: string
  hasQuotedContent?: boolean
  conversationDepth?: number
  date?: string
  createdAt?: string
  cc?: string
  attachments?: Array<{
    id?: string
    name?: string
    filename?: string
    type?: string
    mimeType?: string
    size?: number
    content?: string
    data?: string
    attachmentId?: string
  }>
}

export interface ConversationData {
  email: any // Original email data from API
  replies: EmailReply[]
  allReplies: ConversationReply[]
  threadEmails?: any[]
  emailReplies?: any[]
}

interface UseConversationDataReturn {
  replies: EmailReply[]
  allReplies: ConversationReply[]
  conversationData: ConversationData | null
  isLoading: boolean
  error: Error | null
  refetch: () => Promise<void>
}

interface UseConversationDataOptions {
  enabled?: boolean
  lazy?: boolean // Only fetch when explicitly requested
  retryCount?: number
  retryDelay?: number
}

// Cache to prevent redundant API calls for the same conversation
const conversationDataCache = new Map<string, {
  data: ConversationData
  timestamp: number
  promise?: Promise<ConversationData>
}>()

const CACHE_DURATION = 2 * 60 * 1000 // 2 minutes (shorter than email data since conversations change more frequently)
const DEFAULT_RETRY_COUNT = 2
const DEFAULT_RETRY_DELAY = 1000

export function useConversationData(
  emailId: string,
  options: UseConversationDataOptions = {}
): UseConversationDataReturn {
  const {
    enabled = true,
    lazy = false,
    retryCount = DEFAULT_RETRY_COUNT,
    retryDelay = DEFAULT_RETRY_DELAY
  } = options

  const [replies, setReplies] = useState<EmailReply[]>([])
  const [allReplies, setAllReplies] = useState<ConversationReply[]>([])
  const [conversationData, setConversationData] = useState<ConversationData | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  
  const abortControllerRef = useRef<AbortController | null>(null)
  const isMountedRef = useRef(true)
  const hasInitializedRef = useRef(false)

  // Memoized fetch function to prevent unnecessary re-renders
  const fetchConversationData = useCallback(async (signal?: AbortSignal): Promise<ConversationData> => {
    if (!emailId) {
      throw new Error('Email ID is required')
    }

    // Check cache first
    const cached = conversationDataCache.get(emailId)
    
    if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
      console.log('📦 useConversationData: Using cached data for email:', emailId)
      return cached.data
    }

    // If there's already a pending request for this conversation, return that promise
    if (cached?.promise) {
      console.log('⏳ useConversationData: Reusing pending request for email:', emailId)
      return cached.promise
    }

    console.log('🔄 useConversationData: Fetching conversation data for:', emailId)

    const fetchPromise = (async (): Promise<ConversationData> => {
      let attempt = 0
      let lastError: Error

      while (attempt <= retryCount) {
        try {
          const response = await fetch(`/api/emails/${emailId}/conversation`, {
            signal,
          })

          if (!response.ok) {
            if (response.status === 401) {
              throw new Error('Authentication failed. Please sign in again.')
            }
            if (response.status === 404) {
              throw new Error('Conversation not found')
            }
            
            const errorData = await response.json().catch(() => ({ error: response.statusText }))
            throw new Error(errorData.error || `Failed to fetch conversation: ${response.status}`)
          }

          const data = await response.json()
          
          console.log('🔍 useConversationData: API Response Data:', {
            threadEmailsCount: data.threadEmails?.length || 0,
            allRepliesCount: data.allReplies?.length || 0,
            emailRepliesCount: data.emailReplies?.length || 0,
            userRepliesCount: data.replies?.length || 0
          })

          const conversationData: ConversationData = {
            email: data.email,
            replies: data.replies || [],
            allReplies: data.allReplies || [],
            threadEmails: data.threadEmails,
            emailReplies: data.emailReplies
          }
          
          // Cache the successful result
          conversationDataCache.set(emailId, {
            data: conversationData,
            timestamp: Date.now()
          })

          console.log('✅ useConversationData: Successfully fetched conversation data for:', emailId)
          return conversationData

        } catch (err) {
          lastError = err instanceof Error ? err : new Error('Unknown error occurred')
          
          if (signal?.aborted) {
            throw new Error('Request was cancelled')
          }

          attempt++
          
          if (attempt <= retryCount) {
            console.log(`⚠️ useConversationData: Retry ${attempt}/${retryCount} for email:`, emailId, 'Error:', lastError.message)
            await new Promise(resolve => setTimeout(resolve, retryDelay * attempt))
          }
        }
      }

      throw lastError!
    })()

    // Store the promise in cache to prevent duplicate requests
    conversationDataCache.set(emailId, {
      data: cached?.data || {} as ConversationData,
      timestamp: cached?.timestamp || 0,
      promise: fetchPromise
    })

    try {
      const result = await fetchPromise
      // Clear the promise from cache after completion
      const entry = conversationDataCache.get(emailId)
      if (entry) {
        delete entry.promise
      }
      return result
    } catch (error) {
      // Clear the promise from cache on error
      const entry = conversationDataCache.get(emailId)
      if (entry) {
        delete entry.promise
      }
      throw error
    }
  }, [emailId, retryCount, retryDelay])

  // Memoized refetch function
  const refetch = useCallback(async (): Promise<void> => {
    if (!enabled || !emailId) return

    // Clear cache for this conversation to force fresh fetch
    conversationDataCache.delete(emailId)

    setIsLoading(true)
    setError(null)

    // Cancel any existing request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }

    // Create new abort controller
    abortControllerRef.current = new AbortController()

    try {
      const data = await fetchConversationData(abortControllerRef.current.signal)
      
      if (isMountedRef.current) {
        setConversationData(data)
        setReplies(data.replies)
        setAllReplies(data.allReplies)
        setError(null)
        hasInitializedRef.current = true
      }
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to fetch conversation data')
      
      if (isMountedRef.current && error.message !== 'Request was cancelled') {
        setError(error)
        console.error('❌ useConversationData: Error fetching conversation data:', error)
        
        // Set empty arrays on error to prevent undefined states
        setReplies([])
        setAllReplies([])
        setConversationData(null)
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false)
      }
    }
  }, [enabled, emailId, fetchConversationData])

  // Initial fetch effect (only if not lazy)
  useEffect(() => {
    if (!enabled || !emailId || lazy || hasInitializedRef.current) {
      return
    }

    // Check if we have cached data first
    const cached = conversationDataCache.get(emailId)
    
    if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
      console.log('📦 useConversationData: Setting cached data immediately for email:', emailId)
      setConversationData(cached.data)
      setReplies(cached.data.replies)
      setAllReplies(cached.data.allReplies)
      setError(null)
      setIsLoading(false)
      hasInitializedRef.current = true
      return
    }

    // Fetch fresh data
    refetch()
  }, [enabled, emailId, lazy, refetch])

  // Cleanup effect
  useEffect(() => {
    isMountedRef.current = true

    return () => {
      isMountedRef.current = false
      
      // Cancel any pending requests
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
    }
  }, [])

  // Reset state when emailId changes
  useEffect(() => {
    hasInitializedRef.current = false
    setReplies([])
    setAllReplies([])
    setConversationData(null)
    setError(null)
    setIsLoading(false)
  }, [emailId])

  return {
    replies,
    allReplies,
    conversationData,
    isLoading,
    error,
    refetch
  }
}

// Utility function to clear cache for a specific conversation
export function clearConversationDataCache(emailId: string): void {
  conversationDataCache.delete(emailId)
}

// Utility function to clear all cached conversation data
export function clearAllConversationDataCache(): void {
  conversationDataCache.clear()
}

// Utility function to invalidate cache when new replies are added
export function invalidateConversationCache(emailId: string): void {
  const cached = conversationDataCache.get(emailId)
  if (cached) {
    // Mark as expired by setting timestamp to 0
    cached.timestamp = 0
  }
}