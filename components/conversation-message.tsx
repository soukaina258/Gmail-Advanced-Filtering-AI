"use client"

import { Clock } from "lucide-react"

interface ConversationMessageProps {
  messageNumber: number
  sender: string
  senderEmail: string
  content: string
  timestamp: string
  absoluteTimestamp: string
  type: "original" | "reply" | "thread"
  isFromMe: boolean
}

export function ConversationMessage({
  messageNumber,
  sender,
  senderEmail,
  content,
  timestamp,
  absoluteTimestamp,
  type,
  isFromMe,
}: ConversationMessageProps) {
  const getTypeColor = () => {
    switch (type) {
      case "original":
        return "bg-[#f59e0b]"
      case "reply":
        return "bg-[#3c7df7]"
      case "thread":
        return "bg-[#10b981]"
      default:
        return "bg-[#6b7280]"
    }
  }

  const getTypeBadge = () => {
    switch (type) {
      case "original":
        return (
          <span className="text-xs bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 px-2 py-0.5 rounded-full border border-orange-200 dark:border-orange-800/50">
            Original
          </span>
        )
      case "reply":
        return (
          <span className="text-xs bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 px-2 py-0.5 rounded-full border border-blue-200 dark:border-blue-800/50">
            Reply
          </span>
        )
      case "thread":
        return (
          <span className="text-xs bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 px-2 py-0.5 rounded-full border border-green-200 dark:border-green-800/50">
            Thread
          </span>
        )
      default:
        return null
    }
  }

  const getMessageBg = () => {
    switch (type) {
      case "original":
        return "bg-card border-border"
      case "reply":
        return "bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800/30"
      case "thread":
        return "bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800/30"
      default:
        return "bg-card border-border"
    }
  }

  return (
    <div className="relative flex gap-4 pb-6">
      {/* Avatar with message number */}
      <div className="relative flex-shrink-0">
        <div
          className={`w-12 h-12 rounded-full flex items-center justify-center text-sm font-medium shadow-sm text-white ${getTypeColor()}`}
        >
          {senderEmail.charAt(0).toUpperCase()}
        </div>
        <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-background border-2 border-border rounded-full flex items-center justify-center">
          <span className="text-xs font-medium text-muted-foreground">{messageNumber}</span>
        </div>
      </div>

      {/* Message content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-3">
            <div>
              <div className="font-medium text-foreground text-sm flex items-center gap-2">
                {sender}
                {getTypeBadge()}
              </div>
              <div className="text-xs text-muted-foreground">{senderEmail}</div>
            </div>
          </div>
          <div className="text-xs text-muted-foreground flex items-center gap-1" title={absoluteTimestamp}>
            <Clock className="h-3 w-3" />
            <span>{timestamp}</span>
          </div>
        </div>

        <div className={`border rounded-lg p-4 transition-all duration-200 shadow-sm ${getMessageBg()}`}>
          {content && content.includes("<") ? (
            <div
              className="email-content-wrapper"
              style={{
                color: "hsl(var(--foreground))",
                lineHeight: "1.6",
                fontSize: "14px",
              }}
              dangerouslySetInnerHTML={{
                __html: content,
              }}
            />
          ) : (
            <div className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
              {content || "No content available"}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
