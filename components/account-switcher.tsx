"use client"

import { useState, useEffect } from "react"
import { signIn, signOut, useSession } from "next-auth/react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Check, ChevronDown, LogOut, UserPlus } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { clearAllAccountsData } from "@/lib/account-manager"
import { getStoredAccounts } from "@/lib/account-manager"

export interface UserAccount {
  email: string
  name?: string
  image?: string
  accessToken: string
  refreshToken?: string
  expiresAt?: number
  active: boolean
}

interface AccountSwitcherProps {
  currentAccount: UserAccount
  accounts: UserAccount[]
  onAccountSwitch: (account: UserAccount) => Promise<boolean>
  onAccountRemove?: (email: string) => Promise<boolean>
  isLoading?: boolean
}

export default function AccountSwitcher({
  currentAccount,
  accounts,
  onAccountSwitch,
  onAccountRemove,
  isLoading = false,
}: AccountSwitcherProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [isSwitching, setIsSwitching] = useState(false)
  const [isRemoving, setIsRemoving] = useState<string | null>(null)
  const { data: session } = useSession()
  const { toast } = useToast()

  // Update current account when session changes
  useEffect(() => {
    if (session?.user?.email && currentAccount.email !== session.user.email) {
      // Find the account in our accounts list that matches the session
      const sessionAccount = accounts.find(acc => acc.email === session.user?.email)
      if (sessionAccount) {
        // Trigger the onAccountSwitch callback to update the parent component
        onAccountSwitch(sessionAccount)
      }
    }
  }, [session, currentAccount.email, accounts, onAccountSwitch])

  // Log when dropdown opens
  const handleOpenChange = (open: boolean) => {
    setIsOpen(open)
    if (open) {
      console.log("Account dropdown opened")
      console.log("Current account:", currentAccount)
      console.log("All accounts:", accounts)
    }
  }

  const handleAddAccount = async () => {
    try {
      await signIn("google", {
        callbackUrl: window.location.href,
        prompt: "consent", // Force consent screen to allow multiple accounts
        access_type: "offline", // Get refresh token
      })
    } catch (error) {
      console.error("Failed to add account:", error)
      toast({
        title: "Error",
        description: "Failed to add a new account. Please try again.",
        variant: "destructive",
      })
    } finally {
      setIsOpen(false)
    }
  }

  const handleSwitchAccount = async (account: UserAccount) => {
    // Check if account exists in local storage
    const storedAccounts = getStoredAccounts()
    const storedAccount = storedAccounts.find((acc) => acc.email === account.email)
    
    console.log("Switching to account:", account)
    console.log("Stored account found:", storedAccount)
    
    // ALWAYS redirect to Google OAuth when switching accounts
    // This destroys the current session and starts a new one
    try {
      await signIn("google", {
        callbackUrl: window.location.href,
        prompt: "select_account", // Force account selection screen
        access_type: "offline", // Get refresh token
        login_hint: account.email, // Pre-fill the email
      })
      return
    } catch (error) {
      console.error("Failed to authenticate account:", error)
      toast({
        title: "Error",
        description: "Failed to authenticate with this account. Please try again.",
        variant: "destructive",
      })
      return
    }
  }

  const handleRemoveAccount = async (email: string) => {
    if (!onAccountRemove || accounts.length <= 1) {
      toast({
        title: "Cannot remove account",
        description: "You must have at least one connected account.",
        variant: "destructive",
      })
      return
    }

    setIsRemoving(email)
    try {
      const success = await onAccountRemove(email)
      if (success) {
        toast({
          title: "Account removed",
          description: `${email} has been disconnected.`,
        })
      }
    } catch (error) {
      console.error("Failed to remove account:", error)
      toast({
        title: "Error",
        description: "Failed to remove the selected account.",
        variant: "destructive",
      })
    } finally {
      setIsRemoving(null)
      setIsOpen(false)
    }
  }

  const handleSignOut = async () => {
    try {
      setIsOpen(false)

      // Clear all accounts data
      clearAllAccountsData()

      // Sign out from NextAuth session
      await signOut({ redirect: true, callbackUrl: "/" })
    } catch (error) {
      console.error("Failed to sign out:", error)
      toast({
        title: "Error",
        description: "Failed to sign out. Please try again.",
        variant: "destructive",
      })
    }
  }

  return (
    <DropdownMenu open={isOpen} onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger asChild disabled={isLoading || isSwitching}>
        <Button
          variant="outline"
          size="sm"
          className="flex items-center gap-2 border-border text-foreground hover:bg-accent"
        >
          <Avatar className="h-5 w-5">
            <AvatarImage
              src={
                currentAccount.image || `/placeholder.svg?height=40&width=40&query=${currentAccount.email.charAt(0)}`
              }
              alt={currentAccount.name || currentAccount.email}
            />
            <AvatarFallback className="bg-primary text-primary-foreground text-xs">
              {currentAccount.email.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <span className="max-w-[120px] truncate text-sm">{currentAccount.email}</span>
          <ChevronDown className="h-4 w-4 opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[240px] bg-popover border-border">
        <DropdownMenuLabel className="text-foreground">My Gmail Accounts</DropdownMenuLabel>
        <DropdownMenuSeparator className="bg-border" />
        {accounts.map((account) => (
          <DropdownMenuItem
            key={account.email}
            className={`flex items-center justify-between cursor-pointer text-foreground ${
              account.email === currentAccount.email ? "bg-accent" : "hover:bg-accent"
            }`}
            disabled={account.email === currentAccount.email || isSwitching || !!isRemoving}
            onClick={() => handleSwitchAccount(account)}
          >
            <div className="flex items-center gap-2">
              <Avatar className="h-5 w-5">
                <AvatarImage
                  src={account.image || `/placeholder.svg?height=40&width=40&query=${account.email.charAt(0)}`}
                  alt={account.name || account.email}
                />
                <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                  {account.email.charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <span className="max-w-[150px] truncate text-sm">{account.email}</span>
            </div>
            {account.email === currentAccount.email && <Check className="h-4 w-4 text-primary" />}
            {onAccountRemove && account.email !== currentAccount.email && (
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 rounded-full hover:bg-red-500/20 hover:text-red-400"
                onClick={(e) => {
                  e.stopPropagation()
                  handleRemoveAccount(account.email)
                }}
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="sr-only">Remove account</span>
              </Button>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
