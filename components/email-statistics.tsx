"use client"

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { Badge } from "@/components/ui/badge"
import type { EmailStatusType } from "@/lib/email-status"

interface EmailStatisticsProps {
  totalCount: number
  statusCounts: {
    "à traiter": number
    "en attente client": number
    terminé: number
  }
  onStatusClick: (status: EmailStatusType | null) => void
}

export function EmailStatistics({ totalCount, statusCounts, onStatusClick }: EmailStatisticsProps) {
  return (
    <TooltipProvider>
      <div className="flex items-center ml-4 space-x-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge
              variant="outline"
              className="cursor-pointer bg-[#1a1f36] hover:bg-[#252b43] text-[#e6e8f0] border-[#2d3452]"
              onClick={() => onStatusClick(null)}
            >
              {totalCount}
            </Badge>
          </TooltipTrigger>
          <TooltipContent>
            <p>Total emails</p>
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Badge
              variant="outline"
              className="cursor-pointer bg-blue-900/20 text-blue-400 border-blue-700 hover:bg-blue-900/30"
              onClick={() => onStatusClick("à traiter")}
            >
              {statusCounts["à traiter"]}
            </Badge>
          </TooltipTrigger>
          <TooltipContent>
            <p>À Traiter</p>
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Badge
              variant="outline"
              className="cursor-pointer bg-orange-900/20 text-orange-400 border-orange-700 hover:bg-orange-900/30"
              onClick={() => onStatusClick("en attente client")}
            >
              {statusCounts["en attente client"]}
            </Badge>
          </TooltipTrigger>
          <TooltipContent>
            <p>En Attente Client</p>
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Badge
              variant="outline"
              className="cursor-pointer bg-emerald-900/20 text-emerald-400 border-emerald-700 hover:bg-emerald-900/30"
              onClick={() => onStatusClick("terminé")}
            >
              {statusCounts["terminé"]}
            </Badge>
          </TooltipTrigger>
          <TooltipContent>
            <p>Terminé</p>
          </TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>
  )
}
