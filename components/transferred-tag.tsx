"use client"

import { Forward } from "lucide-react"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

interface TransferredTagProps {
  transferredAt?: string
  size?: "sm" | "md" | "lg"
  className?: string
  showTooltip?: boolean
}

export default function TransferredTag({ 
  transferredAt, 
  size = "sm", 
  className = "", 
  showTooltip = true 
}: TransferredTagProps) {
  const sizeClasses = {
    sm: "text-xs px-1.5 py-0.5 h-5",
    md: "text-sm px-2 py-1 h-6",
    lg: "text-base px-2.5 py-1.5 h-7",
  }

  const iconSizes = {
    sm: "h-3 w-3",
    md: "h-3.5 w-3.5", 
    lg: "h-4 w-4",
  }

  const formatTransferredDate = (dateString?: string) => {
    if (!dateString) return "Transferred"
    
    try {
      const date = new Date(dateString)
      const now = new Date()
      const diffInHours = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60))
      
      if (diffInHours < 1) {
        return "Transferred just now"
      } else if (diffInHours < 24) {
        return `Transferred ${diffInHours}h ago`
      } else {
        const diffInDays = Math.floor(diffInHours / 24)
        return `Transferred ${diffInDays}d ago`
      }
    } catch {
      return "Transferred"
    }
  }

  const tag = (
    <div
      className={`inline-flex items-center rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 ${sizeClasses[size]} font-medium ${className}`}
    >
      <Forward className={`mr-1 ${iconSizes[size]}`} />
      <span>Transferred</span>
    </div>
  )

  if (!showTooltip) {
    return tag
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>{tag}</TooltipTrigger>
        <TooltipContent>
          <p>{formatTransferredDate(transferredAt)}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
