import { useState, useEffect, useCallback, useRef } from 'react'
import type { Email } from '../lib/types'

export interface EmailDetails extends Email {
  headers?: Array<{ name: string; value: string }>
  rawHeaders?: string
  attachments?: Array<{
    attachmentId: string
    filename: string
    mimeType: string
    size: number
    downloadUrl?: string
  }>
}

interface UseEmailDataReturn {
  emailDetails: EmailDetails | null
  isLoading: boolean
  error: Error | null
  refetch: () => Promise<void>
}

interface UseEmailDataOptions {
  enabled?: boolean
  retryCount?: number
  retryDelay?: number
}

// Cache to prevent redundant API calls for the same email
const emailDataCache = new Map<string, {
  data: EmailDetails
  timestamp: number
  promise?: Promise<EmailDetails>
}>()

const CACHE_DURATION = 5 * 60 * 1000 // 5 minutes
const DEFAULT_RETRY_COUNT = 2
const DEFAULT_RETRY_DELAY = 1000

export function useEmailData(
  emailId: string,
  accessToken: string,
  options: UseEmailDataOptions = {}
): UseEmailDataReturn {
  const {
    enabled = true,
    retryCount = DEFAULT_RETRY_COUNT,
    retryDelay = DEFAULT_RETRY_DELAY
  } = options

  const [emailDetails, setEmailDetails] = useState<EmailDetails | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  
  const abortControllerRef = useRef<AbortController | null>(null)
  const isMountedRef = useRef(true)

  // Memoized fetch function to prevent unnecessary re-renders
  const fetchEmailDetails = useCallback(async (signal?: AbortSignal): Promise<EmailDetails> => {
    if (!emailId || !accessToken) {
      throw new Error('Email ID and access token are required')
    }

    // Check cache first
    const cacheKey = `${emailId}-${accessToken}`
    const cached = emailDataCache.get(cacheKey)
    
    if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
      console.log('📦 useEmailData: Using cached data for email:', emailId)
      return cached.data
    }

    // If there's already a pending request for this email, return that promise
    if (cached?.promise) {
      console.log('⏳ useEmailData: Reusing pending request for email:', emailId)
      return cached.promise
    }

    console.log('🔄 useEmailData: Fetching email details for:', emailId)

    const fetchPromise = (async (): Promise<EmailDetails> => {
      let attempt = 0
      let lastError: Error

      while (attempt <= retryCount) {
        try {
          const response = await fetch(`/api/emails/${emailId}/details`, {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
            signal,
          })

          if (!response.ok) {
            if (response.status === 401) {
              throw new Error('Authentication failed. Please sign in again.')
            }
            if (response.status === 404) {
              throw new Error('Email not found')
            }
            throw new Error(`Failed to fetch email details: ${response.status} ${response.statusText}`)
          }

          const data = await response.json()
          
          // Cache the successful result
          emailDataCache.set(cacheKey, {
            data,
            timestamp: Date.now()
          })

          console.log('✅ useEmailData: Successfully fetched email details for:', emailId)
          return data

        } catch (err) {
          lastError = err instanceof Error ? err : new Error('Unknown error occurred')
          
          if (signal?.aborted) {
            throw new Error('Request was cancelled')
          }

          attempt++
          
          if (attempt <= retryCount) {
            console.log(`⚠️ useEmailData: Retry ${attempt}/${retryCount} for email:`, emailId, 'Error:', lastError.message)
            await new Promise(resolve => setTimeout(resolve, retryDelay * attempt))
          }
        }
      }

      throw lastError!
    })()

    // Store the promise in cache to prevent duplicate requests
    emailDataCache.set(cacheKey, {
      data: cached?.data || {} as EmailDetails,
      timestamp: cached?.timestamp || 0,
      promise: fetchPromise
    })

    try {
      const result = await fetchPromise
      // Clear the promise from cache after completion
      const entry = emailDataCache.get(cacheKey)
      if (entry) {
        delete entry.promise
      }
      return result
    } catch (error) {
      // Clear the promise from cache on error
      const entry = emailDataCache.get(cacheKey)
      if (entry) {
        delete entry.promise
      }
      throw error
    }
  }, [emailId, accessToken, retryCount, retryDelay])

  // Memoized refetch function
  const refetch = useCallback(async (): Promise<void> => {
    if (!enabled || !emailId || !accessToken) return

    // Clear cache for this email to force fresh fetch
    const cacheKey = `${emailId}-${accessToken}`
    emailDataCache.delete(cacheKey)

    setIsLoading(true)
    setError(null)

    // Cancel any existing request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }

    // Create new abort controller
    abortControllerRef.current = new AbortController()

    try {
      const data = await fetchEmailDetails(abortControllerRef.current.signal)
      
      if (isMountedRef.current) {
        setEmailDetails(data)
        setError(null)
      }
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to fetch email details')
      
      if (isMountedRef.current && error.message !== 'Request was cancelled') {
        setError(error)
        console.error('❌ useEmailData: Error fetching email details:', error)
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false)
      }
    }
  }, [enabled, emailId, accessToken, fetchEmailDetails])

  // Initial fetch effect
  useEffect(() => {
    if (!enabled || !emailId || !accessToken) {
      setEmailDetails(null)
      setError(null)
      setIsLoading(false)
      return
    }

    // Check if we have cached data first
    const cacheKey = `${emailId}-${accessToken}`
    const cached = emailDataCache.get(cacheKey)
    
    if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
      console.log('📦 useEmailData: Setting cached data immediately for email:', emailId)
      setEmailDetails(cached.data)
      setError(null)
      setIsLoading(false)
      return
    }

    // Fetch fresh data
    refetch()
  }, [enabled, emailId, accessToken, refetch])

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

  return {
    emailDetails,
    isLoading,
    error,
    refetch
  }
}

// Utility function to clear cache for a specific email
export function clearEmailDataCache(emailId: string, accessToken?: string): void {
  if (accessToken) {
    const cacheKey = `${emailId}-${accessToken}`
    emailDataCache.delete(cacheKey)
  } else {
    // Clear all cache entries for this email ID
    for (const [key] of emailDataCache) {
      if (key.startsWith(`${emailId}-`)) {
        emailDataCache.delete(key)
      }
    }
  }
}

// Utility function to clear all cached data
export function clearAllEmailDataCache(): void {
  emailDataCache.clear()
}