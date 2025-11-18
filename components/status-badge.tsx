"use client"

import { EMAIL_STATUSES } from "@/lib/constants"
import type { EmailStatusType } from "@/lib/email-status"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

interface StatusBadgeProps {
  status: EmailStatusType
  size?: "sm" | "md" | "lg"
  className?: string
  showTooltip?: boolean
}

export default function StatusBadge({ status, size = "md", className = "", showTooltip = true }: StatusBadgeProps) {
  const statusConfig = EMAIL_STATUSES[status] 

  const sizeClasses = {
    sm: "text-xs px-1.5 py-0.5",
    md: "text-sm px-2 py-1",
    lg: "text-base px-2.5 py-1.5",
  }

  const descriptions = {
    "à traiter": "Email needs to be processed",
    "en attente client": "Waiting for client response",
    terminé: "Issue resolved and completed",
  }

  const badge = (
    <div
      className={`inline-flex items-center rounded-full ${statusConfig.bgColor} ${statusConfig.color} ${sizeClasses[size]} font-medium ${className}`}
    >
      <span className={`mr-1.5 h-2 w-2 rounded-full ${statusConfig.icon}`}></span>
      {statusConfig.label}
    </div>
  )

  if (!showTooltip) {
    return badge
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>{badge}</TooltipTrigger>
        <TooltipContent>
          <p>{descriptions[status]}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
