import { Eye, Users } from "lucide-react"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

interface EmailPresenceIndicatorProps {
  hasViewers: boolean
  className?: string
}

export default function EmailPresenceIndicator({ hasViewers, className = "" }: EmailPresenceIndicatorProps) {
  if (!hasViewers) {
    return null
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <div className={`flex items-center justify-center ${className}`}>
            <div className="relative">
              <Eye className="h-4 w-4 text-green-500" />
              <div className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-green-500 rounded-full animate-pulse" />
            </div>
          </div>
        </TooltipTrigger>
        <TooltipContent>
          <p>This email is currently being viewed by another agent</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
