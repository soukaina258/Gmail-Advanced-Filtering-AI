"use client"

import { useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import { MessageSquare, Clock, Mail, Users, ArrowRight } from "lucide-react"
import type { ConversationData } from "@/lib/types"

interface ConversationThreadProps {
  emailId: string
  isLoading?: boolean
}

interface ExtendedConversationData extends ConversationData {
  emailReplies?: Array<{
    id: string
    sender: string
    body: string
    date: string
    isEmailReply: boolean
  }>
  allReplies?: Array<{
    id: string
    body: string
    timestamp: number
    type: "email" | "user"
    sender?: string
    date?: string
    createdAt?: string
    emailId?: string
  }>
}

export default function ConversationThread({ emailId, isLoading = false }: ConversationThreadProps) {
  const { data: session } = useSession()
  const [conversationData, setConversationData] = useState<ExtendedConversationData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fetchConversation = async () => {
      if (!emailId) return

      // ✅ Clear previous conversation data immediately when emailId changes
      setConversationData(null)
      setLoading(true)
      setError(null)

      try {
        console.log(`🔄 ConversationThread: Fetching conversation for email ${emailId}`)

        const response = await fetch(`/api/emails/${emailId}/conversation`)

        if (!response.ok) {
          throw new Error(`Failed to fetch conversation: ${response.status}`)
        }

        const data: ExtendedConversationData = await response.json()
        console.log(`📨 ConversationThread: Received data:`, {
          emailId: data.email?.id,
          subject: data.email?.subject,
          userRepliesCount: data.replies?.length || 0,
          emailRepliesCount: data.emailReplies?.length || 0,
          totalRepliesCount: data.allReplies?.length || 0,
        })

        // ✅ Only set conversation data after fetch is complete
        setConversationData(data)
      } catch (err) {
        console.error("❌ ConversationThread: Error fetching conversation:", err)
        setError(err instanceof Error ? err.message : "Failed to load conversation")
      } finally {
        // ✅ Set loading to false only after everything is done
        setLoading(false)
      }
    }

    fetchConversation()
  }, [emailId]) // ✅ Re-run when emailId changes

  // ✅ Show loading animation ONLY when loading or external isLoading is true
  if (loading || isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px] py-12 transition-opacity duration-300 ease-in-out">
        <div className="text-center">
          {/* Animated conversation icon */}
          <div className="relative mb-6">
            {/* Main conversation bubble */}
            <div className="relative">
              <div className="w-16 h-16 bg-gradient-to-br from-primary to-primary/80 rounded-2xl flex items-center justify-center shadow-lg animate-pulse">
                <MessageSquare className="w-8 h-8 text-primary-foreground" />
              </div>

              {/* Floating message indicators */}
              <div className="absolute -top-2 -right-2 w-6 h-6 bg-gradient-to-br from-amber-500 to-amber-600 rounded-full flex items-center justify-center shadow-md animate-bounce">
                <Mail className="w-3 h-3 text-white" />
              </div>

              <div
                className="absolute -bottom-1 -left-2 w-5 h-5 bg-gradient-to-br from-green-500 to-green-600 rounded-full flex items-center justify-center shadow-md animate-bounce"
                style={{ animationDelay: "0.5s" }}
              >
                <ArrowRight className="w-2.5 h-2.5 text-white" />
              </div>

              <div
                className="absolute top-1 -left-3 w-4 h-4 bg-gradient-to-br from-purple-500 to-purple-600 rounded-full flex items-center justify-center shadow-md animate-bounce"
                style={{ animationDelay: "1s" }}
              >
                <Users className="w-2 h-2 text-white" />
              </div>
            </div>

            {/* Ripple effect */}
            <div className="absolute inset-0 w-16 h-16 rounded-2xl border-2 border-primary/30 animate-ping"></div>
            <div
              className="absolute inset-0 w-16 h-16 rounded-2xl border-2 border-primary/20 animate-ping"
              style={{ animationDelay: "0.5s" }}
            ></div>
          </div>

          {/* Loading text with animated dots */}
          <div className="space-y-3">
            <h3 className="text-lg font-semibold text-foreground flex items-center justify-center gap-2">
              Loading conversation
              <span className="flex space-x-1">
                <span className="w-1 h-1 bg-primary rounded-full animate-bounce"></span>
                <span
                  className="w-1 h-1 bg-primary rounded-full animate-bounce"
                  style={{ animationDelay: "0.2s" }}
                ></span>
                <span
                  className="w-1 h-1 bg-primary rounded-full animate-bounce"
                  style={{ animationDelay: "0.4s" }}
                ></span>
              </span>
            </h3>

            <p className="text-sm text-muted-foreground max-w-xs mx-auto">
              Fetching the complete thread with all messages and replies
            </p>
          </div>

          {/* Progress indicators */}
          <div className="mt-8 space-y-3">
            <div className="flex items-center justify-center gap-3 text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                <span>Loading thread data</span>
              </div>
            </div>

            <div
              className="flex items-center justify-center gap-3 text-xs text-muted-foreground"
              style={{ animationDelay: "1s" }}
            >
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-amber-500 rounded-full animate-pulse" style={{ animationDelay: "1s" }}></div>
                <span>Organizing messages</span>
              </div>
            </div>

            <div
              className="flex items-center justify-center gap-3 text-xs text-muted-foreground"
              style={{ animationDelay: "2s" }}
            >
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-purple-500 rounded-full animate-pulse" style={{ animationDelay: "2s" }}></div>
                <span>Building conversation</span>
              </div>
            </div>
          </div>

          {/* Loading bar */}
          <div className="mt-6 w-48 mx-auto">
            <div className="h-1 bg-border rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-primary to-primary/80 rounded-full animate-pulse"></div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ✅ Show error state if there's an error
  if (error) {
    return (
      <div className="flex items-center justify-center py-8 text-red-400 transition-opacity duration-500 ease-in-out opacity-0 animate-[fadeIn_0.5s_ease-in-out_forwards]">
        <div className="text-center">
          <MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-50" />
          <p>Failed to load conversation</p>
          <p className="text-sm text-muted-foreground mt-1">{error}</p>
        </div>
      </div>
    )
  }

  // ✅ Show empty state if no conversation data
  if (!conversationData || !conversationData.email) {
    return (
      <div className="flex items-center justify-center py-8 text-muted-foreground transition-opacity duration-500 ease-in-out opacity-0 animate-[fadeIn_0.5s_ease-in-out_forwards]">
        <div className="text-center">
          <MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-50" />
          <p>No conversation available</p>
        </div>
      </div>
    )
  }

  // ✅ Render the actual conversation with fade-in effect
  const { email, allReplies = [], emailReplies = [], replies = [] } = conversationData
  const totalMessages = 1 + (allReplies?.length || 0)

  // Extract sender info from email string format "Name <email@domain.com>"
  const extractSenderInfo = (senderString: string) => {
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
  }

  const formatAbsoluteTime = (dateString: string) => {
    try {
      return new Date(dateString).toLocaleString("fr-FR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    } catch (error) {
      return "Unknown time"
    }
  }

  const originalSender = extractSenderInfo(email.sender)
  const myEmail = session?.user?.email || ""

  console.log(`🎨 ConversationThread: Rendering conversation with ${totalMessages} messages`)

  return (
    <div className="space-y-0 transition-opacity duration-500 ease-in-out opacity-0 animate-[fadeIn_0.5s_ease-in-out_forwards]">
      {/* Conversation header */}
      <div className="border-b border-border pb-4 mb-6">
        <h3 className="text-lg font-semibold text-foreground mb-1">{email.subject}</h3>
        <div className="text-sm text-muted-foreground">
          {totalMessages} message{totalMessages > 1 ? "s" : ""} in this conversation
        </div>
      </div>

      {/* Messages thread with Gmail-style layout */}
      <div className="relative">
        {/* Original Email */}
        <div className="relative">
          {allReplies && allReplies.length > 0 && (
            <div className="absolute left-6 top-16 w-0.5 h-8 bg-border z-0"></div>
          )}

          <div className="relative flex gap-4 pb-6">
            {/* Avatar with message number */}
            <div className="relative flex-shrink-0">
              <div className="w-12 h-12 rounded-full flex items-center justify-center text-sm font-medium shadow-sm bg-amber-500 text-white">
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
                      <span className="text-xs bg-amber-500/20 text-amber-500 px-2 py-0.5 rounded-full border border-amber-500/30">
                        Original
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground">{originalSender.email}</div>
                  </div>
                </div>
                <div className="text-xs text-muted-foreground flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  <span>{formatAbsoluteTime(email.date)}</span>
                </div>
              </div>

              <div className="border rounded-lg p-4 transition-all duration-200 bg-card border-border">
                {email.body && email.body.includes("<") ? (
                  <div
                    className="email-content-wrapper"
                    style={{
                      color: "hsl(var(--foreground))",
                      lineHeight: "1.6",
                      fontSize: "14px",
                    }}
                    dangerouslySetInnerHTML={{
                      __html: email.body,
                    }}
                  />
                ) : (
                  <div
                    className="whitespace-pre-wrap text-sm leading-relaxed text-foreground"
                  >
                    {email.body || "No content available"}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ✅ All Replies (Email replies + User replies) in chronological order */}
        {allReplies &&
          allReplies.map((reply, index) => {
            const isLast = index === allReplies.length - 1
            const isEmailReply = reply.type === "email"
            const isUserReply = reply.type === "user"

            // Determine sender info
            let senderInfo
            let avatarColor
            let badgeInfo

            if (isEmailReply) {
              senderInfo = extractSenderInfo(reply.sender || "Unknown Sender")
              avatarColor = "bg-green-500" // Green for email replies
              badgeInfo = {
                text: "Reply",
                color: "bg-green-500/20 text-green-500 border-green-500/30",
              }
            } else {
              senderInfo = {
                name: session?.user?.name || "You",
                email: myEmail,
              }
              avatarColor = "bg-primary" // Blue for user replies
              badgeInfo = {
                text: "Your Reply",
                color: "bg-primary/20 text-primary border-primary/30",
              }
            }

            const timestamp = isEmailReply ? reply.date : reply.createdAt

            return (
              <div key={`${reply.type}-${reply.id}`} className="relative">
                {!isLast && <div className="absolute left-6 top-16 w-0.5 h-8 bg-border z-0"></div>}

                <div className="relative flex gap-4 pb-6">
                  <div className="relative flex-shrink-0">
                    <div
                      className={`w-12 h-12 rounded-full flex items-center justify-center text-sm font-medium shadow-sm text-white ${avatarColor}`}
                    >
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
                        </div>
                      </div>
                      <div className="text-xs text-muted-foreground flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        <span>{formatAbsoluteTime(timestamp || "")}</span>
                      </div>
                    </div>

                    <div
                      className={`border rounded-lg p-4 transition-all duration-200 shadow-sm ${
                        isEmailReply ? "bg-green-500/5 border-green-500/30" : "bg-primary/5 border-primary/30"
                      }`}
                    >
                      <div className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                        {reply.body || "No content available"}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
      </div>

      {/* Conversation footer */}
      <div className="border-t border-border pt-4 text-center mt-6">
        <div className="text-xs text-muted-foreground">
          End of conversation • {totalMessages} total message{totalMessages > 1 ? "s" : ""}
        </div>
      </div>
    </div>
  )
}
