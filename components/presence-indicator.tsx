"use client"

import React from 'react'
import { Badge } from '@/components/ui/badge'

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Users, Eye } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { EmailViewer } from '@/hooks/useEmailPresence'

interface PresenceIndicatorProps {
  viewers: EmailViewer[]
  className?: string
  variant?: 'default' | 'compact' | 'minimal'
  showIcon?: boolean
  maxVisible?: number
}

export function PresenceIndicator({
  viewers,
  className,
  variant = 'default',
  showIcon = true,
  maxVisible = 5
}: PresenceIndicatorProps) {
  // Don't render if no viewers
  if (!viewers || viewers.length === 0) {
    return null
  }

  const visibleViewers = viewers.slice(0, maxVisible)
  const hiddenCount = Math.max(0, viewers.length - maxVisible)



  if (variant === 'minimal') {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <div className={cn(
              "flex items-center gap-1 text-xs text-muted-foreground",
              className
            )}>
              {showIcon && <Eye className="h-3 w-3" />}
              <span>{viewers.length}</span>
            </div>
          </TooltipTrigger>
          <TooltipContent>
            <div className="text-sm">
              <div className="font-medium mb-1">Currently viewing:</div>
              <div className="space-y-1">
                {viewers.map((viewer) => (
                  <div key={viewer.agentId}>
                    <span>{viewer.name}</span>
                  </div>
                ))}
              </div>
            </div>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    )
  }

  if (variant === 'compact') {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge 
              variant="secondary" 
              className={cn(
                "flex items-center gap-1.5 px-2 py-1 text-xs",
                className
              )}
            >
              {showIcon && <Users className="h-3 w-3" />}
              <span>
                {viewers.length === 1
                  ? viewers[0].name
                  : viewers.length === 2
                  ? `${viewers[0].name}, ${viewers[1].name}`
                  : `${viewers.length} agents`
                }
              </span>
            </Badge>
          </TooltipTrigger>
          <TooltipContent>
            <div className="text-sm">
              <div className="font-medium mb-1">
                {viewers.length} agent{viewers.length > 1 ? 's' : ''} viewing
              </div>
              <div className="space-y-1">
                {viewers.map((viewer) => (
                  <div key={viewer.agentId}>
                    <span>{viewer.name}</span>
                  </div>
                ))}
              </div>
            </div>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    )
  }

  // Default variant
  return (
    <div className={cn(
      "flex items-center gap-3 p-3 bg-muted/50 border border-border rounded-lg",
      className
    )}>
      <div className="flex items-center gap-2">
        {showIcon && (
          <div className="flex items-center justify-center w-8 h-8 bg-primary/10 rounded-full">
            <Users className="h-4 w-4 text-primary" />
          </div>
        )}
        <div className="text-sm">
          <div className="font-medium text-foreground">
            {viewers.length === 1
              ? `${viewers[0].name} viewing`
              : viewers.length === 2
              ? `${viewers[0].name} and ${viewers[1].name} viewing`
              : `${viewers.length} agents viewing`
            }
          </div>
          <div className="text-xs text-muted-foreground">
            Live collaboration
          </div>
        </div>
      </div>

      {/* Show additional viewer names if there are more than what's shown in the main text */}
      {viewers.length > 2 && (
        <div className="flex items-center gap-2 ml-auto">
          <div className="text-xs text-muted-foreground">
            {viewers.slice(2).map(viewer => viewer.name).join(', ')}
          </div>
        </div>
      )}
    </div>
  )
}

// Export a simpler version for quick use
export function SimplePresenceIndicator({ 
  viewers, 
  className 
}: { 
  viewers: EmailViewer[]
  className?: string 
}) {
  return (
    <PresenceIndicator 
      viewers={viewers} 
      variant="compact" 
      className={className}
    />
  )
}

// Export a minimal version for status bars
export function MinimalPresenceIndicator({ 
  viewers, 
  className 
}: { 
  viewers: EmailViewer[]
  className?: string 
}) {
  return (
    <PresenceIndicator 
      viewers={viewers} 
      variant="minimal" 
      className={className}
    />
  )
}
