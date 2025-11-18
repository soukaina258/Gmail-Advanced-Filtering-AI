"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { addEmailNote, deleteEmailNote, getEmailStatusData, updateEmailNote } from "@/lib/email-status"
import { StickyNote, Plus, Save, Trash2, Edit2, X, Clock } from "lucide-react"
import { formatDistanceToNow } from "date-fns"
import { fr } from "date-fns/locale"
import { useToast } from "@/hooks/use-toast"
import { Markdown } from "@/components/ui/markdown"

interface EmailNotesProps {
  emailId: string
  onNotesChange?: () => void
  compact?: boolean
}

export default function EmailNotes({ emailId, onNotesChange, compact = false }: EmailNotesProps) {
  const [notes, setNotes] = useState<{ text: string; timestamp: string }[]>([])
  const [newNote, setNewNote] = useState("")
  const [editingIndex, setEditingIndex] = useState<number | null>(null)
  const [editText, setEditText] = useState("")
  const { toast } = useToast()

  useEffect(() => {
    const fetchEmailStatusData = async () => {
      const statusData = await getEmailStatusData(emailId)
      // Convert old format notes to new format if needed
      const formattedNotes = statusData.notes.map((note) => {
        if (typeof note === "string") {
          return {
            text: note,
            timestamp: statusData.updatedAt,
          }
        }
        return note as { text: string; timestamp: string }
      })
      setNotes(formattedNotes)
    }
    fetchEmailStatusData()
  }, [emailId])

  const handleAddNote = () => {
    if (newNote.trim()) {
      const timestamp = new Date().toISOString()
      const newNoteObj = { text: newNote.trim(), timestamp }

      addEmailNote(emailId, newNoteObj)
      setNotes((prev) => [...prev, newNoteObj])
      setNewNote("")
      if (onNotesChange) onNotesChange()

      // Dispatch a custom event to notify that notes have changed
      window.dispatchEvent(new CustomEvent("notes-changed"))

      toast({
        title: "Note added",
        description: "Your note has been added to this email.",
      })
    }
  }

  const handleEditNote = (index: number) => {
    setEditingIndex(index)
    setEditText(notes[index].text)
  }

  const handleSaveEdit = (index: number) => {
    if (editText.trim()) {
      const timestamp = new Date().toISOString()
      const updatedNote = { text: editText.trim(), timestamp }

      updateEmailNote(emailId, index, updatedNote)
      setNotes((prev) => {
        const updated = [...prev]
        updated[index] = updatedNote
        return updated
      })
      setEditingIndex(null)
      if (onNotesChange) onNotesChange()

      // Dispatch a custom event to notify that notes have changed
      window.dispatchEvent(new CustomEvent("notes-changed"))

      toast({
        title: "Note updated",
        description: "Your note has been updated.",
      })
    }
  }

  const handleDeleteNote = (index: number) => {
    deleteEmailNote(emailId, index)
    setNotes((prev) => prev.filter((_, i) => i !== index))
    if (onNotesChange) onNotesChange()

    // Dispatch a custom event to notify that notes have changed
    window.dispatchEvent(new CustomEvent("notes-changed"))

    toast({
      title: "Note deleted",
      description: "Your note has been deleted.",
    })
  }

  const handleCancelEdit = () => {
    setEditingIndex(null)
  }

  if (compact) {
    return (
      <div className="space-y-2 p-2">
        {notes.length > 0 ? (
          <div className="space-y-2">
            {notes.map((note, index) => (
              <div key={index} className="p-2 rounded-md bg-card border border-border text-sm">
                <div className="text-xs text-muted-foreground flex items-center mb-1">
                  <Clock className="h-3 w-3 mr-1" />
                  {formatDistanceToNow(new Date(note.timestamp), {
                    addSuffix: true,
                    locale: fr,
                  })}
                </div>
                <div className="text-foreground">
                  <Markdown>{note.text}</Markdown>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-2 text-muted-foreground text-sm">
            <p>No notes for this email</p>
          </div>
        )}
      </div>
    )
  }

  return (
    <Card className="bg-card border-border shadow-md">
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center text-foreground">
          <StickyNote className="h-4 w-4 mr-2 text-purple-600" />
          Internal Notes
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {notes.length > 0 ? (
          <div className="space-y-3">
            {notes.map((note, index) => (
              <div
                key={index}
                className="p-3 rounded-md bg-muted border border-border transition-all duration-200"
              >
                {editingIndex === index ? (
                  <div className="space-y-2">
                    <Textarea
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      className="min-h-[80px] bg-background border-border text-foreground"
                    />
                    <div className="flex justify-end space-x-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleCancelEdit}
                      >
                        <X className="h-3.5 w-3.5 mr-1" />
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => handleSaveEdit(index)}
                        className="bg-primary hover:bg-primary/90"
                      >
                        <Save className="h-3.5 w-3.5 mr-1" />
                        Save
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="text-xs text-muted-foreground flex items-center mb-1">
                      <Clock className="h-3.5 w-3.5 mr-1" />
                      {formatDistanceToNow(new Date(note.timestamp), {
                        addSuffix: true,
                        locale: fr,
                      })}
                    </div>
                    <div className="text-sm text-foreground whitespace-pre-wrap markdown-content">
                      <Markdown>{note.text}</Markdown>
                    </div>
                    <div className="flex justify-end items-center mt-2">
                      <div className="flex space-x-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleEditNote(index)}
                          className="h-7 px-2 text-muted-foreground hover:text-foreground"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDeleteNote(index)}
                          className="h-7 px-2 text-muted-foreground hover:text-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-4 text-muted-foreground">
            <StickyNote className="h-8 w-8 mx-auto mb-2 opacity-50" />
            <p>No notes for this email</p>
          </div>
        )}

        <div className="space-y-2">
          <Textarea
            placeholder="Add an internal note... (Markdown supported)"
            value={newNote}
            onChange={(e) => setNewNote(e.target.value)}
            className="min-h-[80px] bg-background border-border text-foreground"
          />
          <Button
            onClick={handleAddNote}
            disabled={!newNote.trim()}
            className="w-full bg-purple-600 hover:bg-purple-600/90 transition-colors duration-200"
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Note
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
