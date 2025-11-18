"use client"

import type React from "react"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { type EmailStatusType, updateEmailStatus } from "@/lib/email-status"
import { EMAIL_STATUSES } from "@/lib/constants"
import { CheckCircle, Clock, AlertCircle, ChevronDown } from "lucide-react"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

interface StatusSelectorProps {
  emailId: string
  currentStatus: EmailStatusType
  onStatusChange?: (status: EmailStatusType) => void
  size?: "sm" | "default"
  variant?: "minimal" | "full"
}

export default function StatusSelector({
  emailId,
  currentStatus,
  onStatusChange,
  size = "default",
  variant = "full",
}: StatusSelectorProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [status, setStatus] = useState<EmailStatusType>(currentStatus)

  const statusOptions: { value: EmailStatusType; label: string; icon: React.ReactNode; description: string }[] = [
    {
      value: "à traiter",
      label: "À traiter",
      icon: <AlertCircle className="h-3.5 w-3.5 text-blue-400" />,
      description: "Email needs to be processed",
    },
    {
      value: "en attente client",
      label: "En attente client",
      icon: <Clock className="h-3.5 w-3.5 text-orange-400" />,
      description: "Waiting for client response",
    },
    {
      value: "terminé",
      label: "Terminé",
      icon: <CheckCircle className="h-3.5 w-3.5 text-emerald-400" />,
      description: "Issue resolved and completed",
    },
  ]

  const currentConfig = EMAIL_STATUSES[status]
  const currentOption = statusOptions.find((option) => option.value === status)

  const handleStatusChange = (newStatus: EmailStatusType) => {
    setStatus(newStatus)
    updateEmailStatus(emailId, newStatus)
    if (onStatusChange) {
      onStatusChange(newStatus)
    }
    setIsOpen(false)
  }

  return (
    <TooltipProvider>
      <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size={size}
                className={`${currentConfig.bgColor} ${currentConfig.color} border ${currentConfig.borderColor} hover:${currentConfig.bgColor} hover:${currentConfig.color} transition-all duration-200`}
              >
                {currentOption?.icon}
                {variant === "full" && <span className="ml-1.5">{currentOption?.label}</span>}
                <ChevronDown className={`h-3.5 w-3.5 ${variant === "full" ? "ml-1.5" : "ml-0"}`} />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent>
            <p>Change status</p>
          </TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="end" className="w-48 bg-popover border-border">
          {statusOptions.map((option) => {
            const config = EMAIL_STATUSES[option.value]
            return (
              <DropdownMenuItem
                key={option.value}
                className={`${config.bgColor} ${config.color} cursor-pointer hover:bg-opacity-70 transition-colors duration-150`}
                onClick={() => handleStatusChange(option.value)}
              >
                {option.icon}
                <div className="ml-2">
                  <div>{option.label}</div>
                  <div className="text-xs opacity-80">{option.description}</div>
                </div>
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </TooltipProvider>
  )
}
