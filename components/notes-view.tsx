"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Search, RefreshCw, StickyNote } from "lucide-react"
import { getEmailsWithNotes, searchNotes, getEmailStatusData } from "@/lib/email-status"
import { Skeleton } from "@/components/ui/skeleton"
import EmailNotes from "./email-notes"
import { useToast } from "@/hooks/use-toast"
import type { Email } from "@/lib/types"

interface NotesViewProps {
  emails: Email[]
  onEmailClick: (email: Email) => void
}

export default function NotesView({ emails, onEmailClick }: NotesViewProps) {
  const [searchTerm, setSearchTerm] = useState("")
  const [filteredEmailIds, setFilteredEmailIds] = useState<string[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const { toast } = useToast()

  // Update the loadEmailsWithNotes function to ensure it's triggered correctly
  const loadEmailsWithNotes = async () => {
    setIsLoading(true)
    try {
      if (searchTerm.trim()) {
        const results = await searchNotes(searchTerm) || []
        setFilteredEmailIds(results)
      } else {
        const results =  await getEmailsWithNotes() || []
        setFilteredEmailIds(results)
      }
    } catch (error) {
      console.error("Error loading emails with notes:", error)
      toast({
        title: "Error",
        description: "Failed to load notes. Please try again.",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadEmailsWithNotes()

    // Listen for notes changes
    const handleNotesChanged = () => {
      loadEmailsWithNotes()
    }

    window.addEventListener("notes-changed", handleNotesChanged)
    window.addEventListener("storage", handleNotesChanged)

    return () => {
      window.removeEventListener("notes-changed", handleNotesChanged)
      window.removeEventListener("storage", handleNotesChanged)
    }
  }, [searchTerm])

  const filteredEmails = emails.filter((email) => filteredEmailIds?.includes(email.id))

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    loadEmailsWithNotes()
  }

  const handleRefresh = () => {
    loadEmailsWithNotes()
    toast({
      title: "Refreshed",
      description: "Notes view has been refreshed.",
    })
  }

  return (
    <Card className="shadow-md bg-card border-border">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg flex items-center text-foreground">
          <StickyNote className="h-5 w-5 mr-2 text-purple-600" />
          Notes
        </CardTitle>
      </CardHeader>
      <CardContent className="p-4">
        <form onSubmit={handleSearch} className="flex items-center gap-2 mb-4">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search in notes..."
              className="pl-8 bg-background border-border text-foreground"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={handleRefresh}
            className="border-border text-muted-foreground hover:bg-accent"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
        </form>

        {isLoading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="p-4 border border-border rounded-md">
                <Skeleton className="h-5 w-3/4 bg-muted mb-2" />
                <Skeleton className="h-4 w-1/2 bg-muted mb-4" />
                <Skeleton className="h-20 w-full bg-muted" />
              </div>
            ))}
          </div>
        ) : filteredEmails.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <StickyNote className="h-12 w-12 mx-auto mb-2 opacity-50" />
            <p className="mb-2">{searchTerm ? "No notes matching your search" : "No emails with notes found"}</p>
            {searchTerm && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSearchTerm("")}
                className="border-border text-muted-foreground hover:bg-accent"
              >
                Clear search
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredEmails.map((email) => {
              const statusData = getEmailStatusData(email.id)

              return (
                <div
                  key={email.id}
                  className="p-4 border border-border rounded-md bg-muted hover:bg-accent cursor-pointer transition-colors"
                  onClick={() => onEmailClick(email)}
                >
                  <div className="mb-2">
                    <h3 className="font-medium text-foreground mb-1">{email.subject}</h3>
                    <p className="text-sm text-muted-foreground">From: {email.sender}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Category: {email.category} • {new Date(email.date).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="mt-3 border-t border-border pt-3">
                    <EmailNotes emailId={email.id} compact={true} />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
