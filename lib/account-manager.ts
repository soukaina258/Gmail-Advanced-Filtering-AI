// Constants
const ACCOUNTS_STORAGE_KEY = "gmail-filter-accounts"
const ACTIVE_ACCOUNT_KEY = "gmail-filter-active-account"

// Types
export interface UserAccount {
  email: string
  name?: string
  image?: string
  accessToken: string
  refreshToken?: string
  expiresAt?: number
  active: boolean
}

/**
 * Get all stored accounts from localStorage
 */
export function getStoredAccounts(): UserAccount[] {
  if (typeof window === "undefined") return []

  try {
    const accountsJson = localStorage.getItem(ACCOUNTS_STORAGE_KEY)
    if (!accountsJson) return []
    return JSON.parse(accountsJson)
  } catch (error) {
    console.error("Error retrieving accounts:", error)
    return []
  }
}

/**
 * Add or update an account in localStorage
 */
export function addOrUpdateAccount(account: UserAccount): UserAccount[] {
  const accounts = getStoredAccounts()

  // Check if account already exists
  const existingIndex = accounts.findIndex((acc) => acc.email === account.email)

  if (existingIndex >= 0) {
    // Update existing account
    accounts[existingIndex] = {
      ...accounts[existingIndex],
      ...account,
      // Don't override refreshToken if not provided
      refreshToken: account.refreshToken || accounts[existingIndex].refreshToken,
    }
  } else {
    // Add new account
    accounts.push(account)
  }

  // Save to localStorage
  if (typeof window !== "undefined") {
    localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts))
  }

  return accounts
}

/**
 * Set the active account
 */
export function setActiveAccount(email: string): void {
  if (typeof window === "undefined") return

  const accounts = getStoredAccounts()

  // Update active status for all accounts
  const updatedAccounts = accounts.map((acc) => ({
    ...acc,
    active: acc.email === email,
  }))

  // Save to localStorage
  localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(updatedAccounts))
  localStorage.setItem(ACTIVE_ACCOUNT_KEY, email)

  // Dispatch a custom event to notify components that the active account has changed
  window.dispatchEvent(new CustomEvent("account-changed", { detail: email }))
}

/**
 * Get the active account
 */
export function getActiveAccount(): UserAccount | null {
  if (typeof window === "undefined") return null

  const activeEmail = localStorage.getItem(ACTIVE_ACCOUNT_KEY)
  if (!activeEmail) {
    const accounts = getStoredAccounts()
    return accounts.length > 0 ? accounts[0] : null
  }

  const accounts = getStoredAccounts()
  const activeAccount = accounts.find((acc) => acc.email === activeEmail)

  // If the active account doesn't exist anymore, return the first available account
  if (!activeAccount && accounts.length > 0) {
    setActiveAccount(accounts[0].email)
    return accounts[0]
  }

  return activeAccount || null
}

/**
 * Remove an account
 */
export function removeAccount(email: string): UserAccount[] {
  const accounts = getStoredAccounts()

  // Remove the account
  const updatedAccounts = accounts.filter((acc) => acc.email !== email)

  // Save to localStorage
  if (typeof window !== "undefined") {
    localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(updatedAccounts))

    // If we're removing the active account, set a new active account
    const activeEmail = localStorage.getItem(ACTIVE_ACCOUNT_KEY)
    if (activeEmail === email && updatedAccounts.length > 0) {
      setActiveAccount(updatedAccounts[0].email)
    }
  }

  return updatedAccounts
}

/**
 * Get a user-specific storage key
 */
export function getUserStorageKey(baseKey: string, userEmail: string): string {
  // Normalize the email to avoid issues with special characters
  const normalizedEmail = userEmail.replace(/[^a-zA-Z0-9]/g, "_").toLowerCase()
  return `${baseKey}_${normalizedEmail}`
}

/**
 * Check if token needs refresh
 */
export function isTokenExpired(account: UserAccount): boolean {
  if (!account.expiresAt) return true

  // Add a 5-minute buffer to ensure we refresh before expiration
  const bufferMs = 5 * 60 * 1000
  return Date.now() + bufferMs >= account.expiresAt
}

/**
 * Refresh an account's access token
 */
export async function refreshAccountToken(email: string): Promise<UserAccount | null> {
   try {
    const allAccounts = getStoredAccounts()
    const account = allAccounts.find((acc) => acc.email === email)

    if (!account || !account.refreshToken) {
      throw new Error("Missing account or refresh token")
    }

    const response = await fetch("/api/accounts/refresh", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: account.email,
        refreshToken: account.refreshToken,
      }),
    })

    if (!response.ok) {
      throw new Error(`Failed to refresh token: ${response.statusText}`)
    }

    const { accessToken, refreshToken, expiresAt } = await response.json()

    // Update the account in storage
    const accounts = getStoredAccounts()

    if (!account) return null

    const updatedAccount = {
      ...account,
      accessToken,
      refreshToken: refreshToken || account.refreshToken,
      expiresAt,
    }

    addOrUpdateAccount(updatedAccount)
    return updatedAccount
  } catch (error) {
    console.error("Failed to refresh token:", error)
    return null
  }
}

/**
 * Clear user-specific data for an account
 */
export function clearUserData(email: string): void {
  if (typeof window === "undefined") return

  // List of base keys to clear
  const baseKeys = [
    "email-categories",
    "email-status",
    "custom-categories",
    "email-notes",
    "gmail-filter-trash-items",
    "email-category",
  ]

  // Clear all user-scoped data
  baseKeys.forEach((baseKey) => {
    const scopedKey = getUserStorageKey(baseKey, email)

    // Find and remove all keys that start with the scoped key
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i)
      if (key && key.startsWith(scopedKey)) {
        localStorage.removeItem(key)
      }
    }
  })

  // Also check for any keys that might contain the email directly
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i)
    if (key && (key.includes(email) || key.includes(email.replace(/[^a-zA-Z0-9]/g, "_").toLowerCase()))) {
      localStorage.removeItem(key)
    }
  }
}

/**
 * Clear all accounts and related data
 */
export function clearAllAccountsData(): void {
  if (typeof window === "undefined") return

  // Get all accounts
  const accounts = getStoredAccounts()

  // Clear data for each account
  accounts.forEach((account) => {
    clearUserData(account.email)
  })

  // Remove accounts storage
  localStorage.removeItem(ACCOUNTS_STORAGE_KEY)
  localStorage.removeItem(ACTIVE_ACCOUNT_KEY)
}
