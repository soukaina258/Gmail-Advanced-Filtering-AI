"use client"

import React from 'react'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Mail, Globe, User, Users, UsersRound, ChevronDown, ChevronRight, Check, Loader2 } from 'lucide-react'
import { useEmailFilter } from '@/contexts/EmailFilterContext'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { useState } from 'react'
import { cn } from "@/lib/utils"
import { useToast } from "@/hooks/use-toast"

export function EmailFilterDropdown() {
  const {
    selectedEmailAddressId,
    setSelectedEmailAddressId,
    selectedAgentId,
    setSelectedAgentId,
    selectedTeamId,
    setSelectedTeamId,
    filterType,
    setFilterType,
    emailAddresses,
    agents,
    teams,
    loading
  } = useEmailFilter()

  const [expandedTeams, setExpandedTeams] = useState<Set<string>>(new Set())
  const [open, setOpen] = useState(false)
  const [fetchingEmails, setFetchingEmails] = useState<string | null>(null)

  const handleSelection = async (type: 'global' | 'email' | 'agent' | 'team', id?: string) => {
    console.log('🎯 EmailFilterDropdown - Selection:', { type, id })

    if (type === 'global') {
      setSelectedEmailAddressId(null)
      setSelectedAgentId(null)
      setSelectedTeamId(null)
      setFetchingEmails(null)
      console.log('🌍 Set to global view')
    } else if (type === 'email' && id) {
      // Set fetching state for this email address
      setFetchingEmails(id)

      try {
        setSelectedEmailAddressId(id)
        setSelectedAgentId(null)
        setSelectedTeamId(null)
        setFilterType('email')
        console.log('📧 Set email filter:', id)

        // Simulate a brief loading state (you can replace this with actual API call if needed)
        await new Promise(resolve => setTimeout(resolve, 500))
      } finally {
        setFetchingEmails(null)
      }
    } else if (type === 'agent' && id) {
      setSelectedAgentId(id)
      setSelectedEmailAddressId(null)
      setSelectedTeamId(null)
      setFilterType('agent')
      setFetchingEmails(null)
      console.log('👤 Set agent filter:', id)
    } else if (type === 'team' && id) {
      setSelectedTeamId(id)
      setSelectedEmailAddressId(null)
      setSelectedAgentId(null)
      setFilterType('team')
      setFetchingEmails(null)
      console.log('🏢 Set team filter:', id)
    }
    setOpen(false)
  }



  const getDisplayText = () => {
    if (selectedEmailAddressId) {
      const emailAddress = emailAddresses.find(e => e.id === selectedEmailAddressId)
      return emailAddress ? emailAddress.name : 'Unknown Email'
    }
    if (selectedAgentId) {
      const agent = agents.find(a => a.id === selectedAgentId)
      return agent ? agent.name : 'Unknown Agent'
    }
    if (selectedTeamId) {
      const team = teams.find(t => t.id === selectedTeamId)
      return team ? team.name : 'Unknown Team'
    }
    return 'Global Statistics'
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 min-w-[200px]">
        <Mail className="h-4 w-4 text-muted-foreground" />
        <div className="h-8 w-32 bg-muted animate-pulse rounded" />
      </div>
    )
  }

  // Debug logging
  console.log('🔍 EmailFilterDropdown - Current state:', {
    selectedTeamId,
    selectedAgentId,
    selectedEmailAddressId,
    teamsCount: teams.length,
    teams: teams.map(t => ({ id: t.id, name: t.name, members: t.members?.length || 0 }))
  })

  return (
    <div className="flex items-center gap-2">
      <Mail className="h-4 w-4 text-muted-foreground" />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="min-w-[250px] justify-between"
            disabled={loading}
          >
            <div className="flex items-center gap-2">
              {selectedEmailAddressId && <Mail className="h-4 w-4" />}
              {selectedAgentId && <User className="h-4 w-4" />}
              {selectedTeamId && <UsersRound className="h-4 w-4" />}
              {!selectedEmailAddressId && !selectedAgentId && !selectedTeamId && <Globe className="h-4 w-4" />}
              <span>{getDisplayText()}</span>
            </div>
            <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[280px] p-0 max-h-[400px] overflow-y-auto" align="start">
          <div className="space-y-1 p-1">
            <Button
              variant="ghost"
              className={cn(
                "w-full justify-start",
                !selectedEmailAddressId && !selectedAgentId && !selectedTeamId && "bg-accent"
              )}
              onClick={() => handleSelection('global')}
            >
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4" />
                <span>Global Statistics</span>
                <Badge variant="secondary" className="ml-auto">All</Badge>
              </div>
            </Button>

            {/* Email Address Section */}
            {emailAddresses.length > 0 && (
              <>
                <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground border-b">
                  Email Addresses
                </div>
                {emailAddresses.map((emailAddress) => (
                  <Button
                    key={emailAddress.id}
                    variant="ghost"
                    className={cn(
                      "w-full justify-start",
                      selectedEmailAddressId === emailAddress.id && "bg-accent"
                    )}
                    onClick={() => handleSelection('email', emailAddress.id)}
                    disabled={fetchingEmails === emailAddress.id}
                  >
                    <div className="flex items-center gap-2">
                      {fetchingEmails === emailAddress.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Mail className="h-4 w-4" />
                      )}
                      <div className="flex flex-col">
                        <span className="font-medium">{emailAddress.name}</span>
                        <span className="text-xs text-muted-foreground">{emailAddress.email}</span>
                      </div>
                      {fetchingEmails === emailAddress.id && (
                        <Badge variant="secondary" className="ml-auto">Fetching...</Badge>
                      )}
                      {!emailAddress.isActive && fetchingEmails !== emailAddress.id && (
                        <Badge variant="outline" className="ml-auto">Inactive</Badge>
                      )}
                    </div>
                  </Button>
                ))}
              </>
            )}

            {/* Teams Section */}
            {teams.length > 0 && (
              <>
                <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground border-b">
                  Teams & Agents
                </div>
                {teams.map((team) => (
                  <div key={team.id}>
                    <Collapsible
                      open={expandedTeams.has(team.id)}
                      onOpenChange={(isOpen) => {
                        const newExpanded = new Set(expandedTeams)
                        if (isOpen) {
                          newExpanded.add(team.id)
                        } else {
                          newExpanded.delete(team.id)
                        }
                        setExpandedTeams(newExpanded)
                      }}
                    >
                      <div className="flex items-center">
                        <Button
                          variant="ghost"
                          className={cn(
                            "flex-1 justify-start",
                            selectedTeamId === team.id && "bg-accent"
                          )}
                          onClick={() => handleSelection('team', team.id)}
                        >
                          <div className="flex items-center gap-2">
                            {team.color && (
                              <div
                                className="w-3 h-3 rounded-full"
                                style={{ backgroundColor: team.color }}
                              />
                            )}
                            <UsersRound className="h-4 w-4" />
                            <div className="flex flex-col">
                              <span className="font-medium">{team.name}</span>
                              <span className="text-xs text-muted-foreground">
                                {team.members?.length || 0} members
                              </span>
                            </div>
                            {!team.isActive && (
                              <Badge variant="outline" className="ml-auto">Inactive</Badge>
                            )}
                          </div>
                        </Button>
                        <CollapsibleTrigger asChild>
                          <Button variant="ghost" size="sm" className="p-1">
                            {expandedTeams.has(team.id) ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </Button>
                        </CollapsibleTrigger>
                      </div>
                      <CollapsibleContent className="ml-6 space-y-1">
                        {team.members?.map((member) => (
                          <Button
                            key={member.agent.id}
                            variant="ghost"
                            className={cn(
                              "w-full justify-start text-sm",
                              selectedAgentId === member.agent.id && "bg-accent"
                            )}
                            onClick={() => handleSelection('agent', member.agent.id)}
                          >
                            <div className="flex items-center gap-2">
                              <User className="h-3 w-3" />
                              <div className="flex flex-col">
                                <span className="font-medium">{member.agent.name}</span>
                                <span className="text-xs text-muted-foreground">
                                  @{member.agent.username} • {member.role}
                                </span>
                              </div>
                              {!member.agent.isActive && (
                                <Badge variant="outline" className="ml-auto text-xs">Inactive</Badge>
                              )}
                            </div>
                          </Button>
                        ))}
                      </CollapsibleContent>
                    </Collapsible>
                  </div>
                ))}
              </>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}
