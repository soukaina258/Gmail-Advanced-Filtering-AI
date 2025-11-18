// lib/request-cache.ts
// Request caching and deduplication system to prevent redundant API calls

interface CacheEntry<T = any> {
  data: T;
  timestamp: number;
  expiresAt: number;
}

interface PendingRequest<T = any> {
  promise: Promise<T>;
  timestamp: number;
}

class RequestCache {
  private cache = new Map<string, CacheEntry>();
  private pendingRequests = new Map<string, PendingRequest>();
  private defaultTTL = 30000; // 30 seconds default TTL

  /**
   * Get data from cache if available and not expired
   */
  get<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;

    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }

    console.log(`🎯 CACHE HIT: ${key}`);
    return entry.data as T;
  }

  /**
   * Set data in cache with optional TTL
   */
  set<T>(key: string, data: T, ttl?: number): void {
    const expiresAt = Date.now() + (ttl || this.defaultTTL);
    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      expiresAt
    });
    console.log(`💾 CACHE SET: ${key} (TTL: ${ttl || this.defaultTTL}ms)`);
  }

  /**
   * Execute a request with deduplication and caching
   */
  async request<T>(
    key: string,
    requestFn: () => Promise<T>,
    options: {
      ttl?: number;
      forceRefresh?: boolean;
    } = {}
  ): Promise<T> {
    const { ttl, forceRefresh = false } = options;

    // Check cache first (unless force refresh)
    if (!forceRefresh) {
      const cached = this.get<T>(key);
      if (cached !== null) {
        return cached;
      }
    }

    // Check if request is already pending
    const pending = this.pendingRequests.get(key);
    if (pending) {
      console.log(`⏳ DEDUP: Waiting for pending request ${key}`);
      return pending.promise as Promise<T>;
    }

    // Execute new request
    console.log(`🚀 REQUEST: ${key}`);
    const promise = requestFn().then(
      (result) => {
        // Cache successful result
        this.set(key, result, ttl);
        // Remove from pending
        this.pendingRequests.delete(key);
        return result;
      },
      (error) => {
        // Remove from pending on error
        this.pendingRequests.delete(key);
        throw error;
      }
    );

    // Store as pending
    this.pendingRequests.set(key, {
      promise,
      timestamp: Date.now()
    });

    return promise;
  }

  /**
   * Clear cache entries matching a pattern
   */
  clearPattern(pattern: string): void {
    const regex = new RegExp(pattern);
    for (const key of this.cache.keys()) {
      if (regex.test(key)) {
        this.cache.delete(key);
        console.log(`🗑️ CACHE CLEAR: ${key}`);
      }
    }
  }

  /**
   * Clear all cache
   */
  clear(): void {
    this.cache.clear();
    this.pendingRequests.clear();
    console.log('🗑️ CACHE CLEARED');
  }

  /**
   * Get cache stats
   */
  getStats() {
    return {
      cacheSize: this.cache.size,
      pendingRequests: this.pendingRequests.size,
      entries: Array.from(this.cache.keys())
    };
  }

  /**
   * Clean up expired entries
   */
  cleanup(): void {
    const now = Date.now();
    let cleaned = 0;

    for (const [key, entry] of this.cache.entries()) {
      if (now > entry.expiresAt) {
        this.cache.delete(key);
        cleaned++;
      }
    }

    // Clean up old pending requests (older than 1 minute)
    for (const [key, pending] of this.pendingRequests.entries()) {
      if (now - pending.timestamp > 60000) {
        this.pendingRequests.delete(key);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      console.log(`🧹 CACHE CLEANUP: Removed ${cleaned} expired entries`);
    }
  }
}

// Global cache instance
export const requestCache = new RequestCache();

// Auto cleanup every 5 minutes
setInterval(() => {
  requestCache.cleanup();
}, 5 * 60 * 1000);

// Helper functions for common API patterns
export const cacheKeys = {
  emails: (userEmail: string, page: number, limit: number, filter: string) =>
    `emails:${userEmail}:${page}:${limit}:${filter}`,
  
  emailStatus: (userEmail: string) =>
    `email-status:${userEmail}`,
  
  emailStatusBatch: (userEmail: string, emailIds: string[]) =>
    `email-status-batch:${userEmail}:${emailIds.sort().join(',')}`,
  
  emailCounts: (filter: string) =>
    `email-counts:${filter}`,
  
  categories: (userEmail: string) =>
    `categories:${userEmail}`,
  
  emailsWithNotes: (userEmail: string) =>
    `emails-with-notes:${userEmail}`,
  
  emailsWithReplies: (userEmail: string) =>
    `emails-with-replies:${userEmail}`,
  
  categoryColors: (userEmail: string, categories: string[]) =>
    `category-colors:${userEmail}:${categories.sort().join(',')}`
};

// Cache TTL constants (in milliseconds)
export const cacheTTL = {
  emails: 30000,        // 30 seconds
  status: 60000,        // 1 minute
  counts: 120000,       // 2 minutes
  categories: 300000,   // 5 minutes
  notes: 60000,         // 1 minute
  replies: 60000,       // 1 minute
  colors: 600000        // 10 minutes
};
