"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useToast } from "@/components/ui/use-toast"
import { Plus, Mail, Link, Unlink, GitBranch, Move } from "lucide-react"
import { Tree as TreeView, DndProvider } from "@minoru/react-dnd-treeview"
import type { NodeModel } from "@minoru/react-dnd-treeview"
import { MultiBackend, getBackendOptions } from "@minoru/react-dnd-treeview"
import { 
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

// Updated interface to match API response
interface EmailAddress {
  id: string
  email: string
  name: string
  description?: string
  isActive: boolean
  createdAt: string
  parentId?: string | null
  children?: EmailAddress[]
}

// Interfaces for API response data
interface ApiEmailAddress {
  id: string
  email: string
  name: string
  description?: string
  isActive: boolean
  createdAt: string
  parentId?: string | null
  children?: ApiEmailAddress[]
}

interface EmailHierarchyResponse {
  emailHierarchy: ApiEmailAddress[]
}

interface EmailAddressesResponse {
  emailAddresses: ApiEmailAddress[]
}

export default function EmailHierarchyPage() {
  const [emailHierarchy, setEmailHierarchy] = useState<EmailAddress[]>([])
  const [allEmailAddresses, setAllEmailAddresses] = useState<EmailAddress[]>([])
  const [loading, setLoading] = useState(true)
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const { toast } = useToast()

  // Form state
  const [formData, setFormData] = useState({
    parentId: "",
    childId: ""
  })

  useEffect(() => {
    fetchEmailHierarchy()
    fetchAllEmailAddresses()
  }, [])

  const fetchEmailHierarchy = async () => {
    try {
      setLoading(true)
      const response = await fetch("/api/admin/email-hierarchy")
      if (response.ok) {
        const data: EmailHierarchyResponse = await response.json()
        // Ensure we have a valid array
        const hierarchy = Array.isArray(data.emailHierarchy) ? data.emailHierarchy : []
        // Ensure each item has the required properties
        const validatedHierarchy = hierarchy.map((item) => ({
          id: item.id || "",
          email: item.email || "",
          name: item.name || "",
          description: item.description || "",
          isActive: item.isActive !== undefined ? item.isActive : true,
          createdAt: item.createdAt || new Date().toISOString(),
          parentId: item.parentId !== undefined ? item.parentId : undefined,
          children: Array.isArray(item.children) ? item.children.map((child) => ({
            id: child.id || "",
            email: child.email || "",
            name: child.name || "",
            description: child.description || "",
            isActive: child.isActive !== undefined ? child.isActive : true,
            createdAt: child.createdAt || new Date().toISOString(),
            parentId: child.parentId !== undefined ? child.parentId : undefined
          })) : []
        }))
        setEmailHierarchy(validatedHierarchy)
      } else {
        throw new Error("Failed to fetch email address hierarchy")
      }
    } catch (error) {
      console.error("Error fetching email address hierarchy:", error)
      toast({
        title: "Error",
        description: "Failed to fetch email address hierarchy",
        variant: "destructive",
      })
      // Set empty array on error to prevent UI issues
      setEmailHierarchy([])
    } finally {
      setLoading(false)
    }
  }

  const fetchAllEmailAddresses = async () => {
    try {
      const response = await fetch("/api/admin/email-addresses")
      if (response.ok) {
        const data: EmailAddressesResponse = await response.json()
        // Ensure we have a valid array
        const addresses = Array.isArray(data.emailAddresses) ? data.emailAddresses : []
        // Ensure each item has the required properties
        const validatedAddresses = addresses.map((item) => ({
          id: item.id || "",
          email: item.email || "",
          name: item.name || "",
          description: item.description || "",
          isActive: item.isActive !== undefined ? item.isActive : true,
          createdAt: item.createdAt || new Date().toISOString(),
          parentId: item.parentId !== undefined ? item.parentId : undefined
        }))
        setAllEmailAddresses(validatedAddresses)
      }
    } catch (error) {
      console.error("Error fetching all email addresses:", error)
      // Set empty array on error to prevent UI issues
      setAllEmailAddresses([])
    }
  }

  const handleRemoveRelationship = async (childId: string) => {
    if (!confirm("Are you sure you want to remove this relationship?")) {
      return
    }

    try {
      const response = await fetch(`/api/admin/email-hierarchy?childId=${childId}`, {
        method: "DELETE",
      })

      if (response.ok) {
        await fetchEmailHierarchy()
        toast({
          title: "Success",
          description: "Email address relationship removed successfully",
        })
      } else {
        const error = await response.json()
        throw new Error(error.error || "Failed to remove email address relationship")
      }
    } catch (error: any) {
      console.error("Error removing email address relationship:", error)
      toast({
        title: "Error",
        description: error.message || "Failed to remove email address relationship",
        variant: "destructive",
      })
    }
  }

  const resetForm = () => {
    setFormData({ parentId: "", childId: "" })
  }

  // Convert email hierarchy to tree data structure
  const convertToTreeData = useCallback((allAddresses: EmailAddress[]): NodeModel[] => {
    const treeData: NodeModel[] = []
    
    // Add a special root drop zone node
    treeData.push({
      id: "root-drop-zone",
      parent: "0",
      droppable: true,
      text: "🔵 Drop here to make email address independent"
    })
    
    const processNode = (node: EmailAddress, parentId: string | null = null): NodeModel => {
      // All nodes should be droppable to allow them to become parents again
      const treeNode: NodeModel = {
        id: node.id,
        parent: parentId || "0",
        droppable: true, // All nodes are droppable
        text: `${node.email} - ${node.name || "Unnamed"}`
      }
      
      return treeNode
    }
    
    // Process all addresses
    allAddresses.forEach(address => {
      // If this address is a child (has a parentId), we'll add it under its parent later
      if (address.parentId) {
        return
      }
      
      // This is either a parent or an orphan
      // Add it as a root node
      const node = processNode(address, "0")
      treeData.push(node)
    })
    
    // Now add all children under their parents
    allAddresses.forEach(address => {
      if (!address.parentId) {
        return
      }
      
      // This is a child, add it under its parent
      const node = processNode(address, address.parentId)
      treeData.push(node)
    })
    
    return treeData
  }, [])

  // Handle drag and drop
  const handleDrop = async (newTree: NodeModel[], options: { dragSourceId?: string | number; dropTargetId: string | number; monitor: any }) => {
    try {
      console.log("🔄 Drag and drop operation:", {
        dragSourceId: options.dragSourceId,
        dropTargetId: options.dropTargetId,
        isDropToRoot: options.dropTargetId === "0"
      })

      const childId = options.dragSourceId ? options.dragSourceId.toString() : null
      const newParentId = (options.dropTargetId === "0" || options.dropTargetId === "root-drop-zone") ? null : options.dropTargetId.toString()

      console.log("📤 Sending API request:", { childId, newParentId })

      // Update the relationship via API
      const response = await fetch("/api/admin/email-hierarchy", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          childId,
          newParentId
        }),
      })

      if (response.ok) {
        const result = await response.json()
        console.log("✅ API response:", result)
        
        // Refresh both email hierarchy and all email addresses to ensure we have the latest data
        await Promise.all([fetchEmailHierarchy(), fetchAllEmailAddresses()])
        
        const message = newParentId === null 
          ? "Email address moved to root level (made independent)"
          : "Email address relationship updated successfully"
          
        toast({
          title: "Success",
          description: message,
        })
      } else {
        const error = await response.json()
        console.error("❌ API error:", error)
        throw new Error(error.error || "Failed to update email address relationship")
      }
    } catch (error: any) {
      console.error("Error updating email address relationship:", error)
      toast({
        title: "Error",
        description: error.message || "Failed to update email address relationship",
        variant: "destructive",
      })
      // Revert the tree state by refetching
      await Promise.all([fetchEmailHierarchy(), fetchAllEmailAddresses()])
    }
  }

  // Custom node renderer for the tree
  const NodeRenderer = ({ node, depth, isOpen, onToggle }: { node: NodeModel; depth: number; isOpen: boolean; onToggle: () => void }) => {
    // Handle special root drop zone node
    if (node.id === "root-drop-zone") {
      return (
        <div className="p-4 border-2 border-dashed border-blue-300 bg-blue-50/50 rounded-lg text-center text-sm text-blue-600 hover:bg-blue-100/50 transition-colors mb-4">
          <div className="flex items-center justify-center gap-2">
            <Unlink className="h-5 w-5" />
            <span className="font-medium">Drop here to make an email address independent</span>
          </div>
          <div className="text-xs text-blue-500 mt-1">
            (Remove from hierarchy and make it a root-level email address)
          </div>
        </div>
      )
    }
    
    // Check if this node is a child (has a parent other than "0")
    const isChild = node.parent !== "0"
    
    return (
      <div className="flex items-center justify-between py-2 px-3 hover:bg-accent rounded-md group">
        <div className="flex items-center" style={{ marginLeft: depth * 20 }}>
          {node.droppable && node.id !== "root-drop-zone" && (
            <button className="mr-2" onClick={onToggle}>
              {isOpen ? "▼" : "▶"}
            </button>
          )}
          <Mail className="h-4 w-4 text-muted-foreground mr-2" />
          <span>{node.text}</span>
          {isChild && (
            <span className="ml-2 text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded">
              Child
            </span>
          )}
        </div>
        
        {/* Action buttons - only show for child nodes */}
        {isChild && (
          <div className="opacity-0 group-hover:opacity-100 transition-opacity">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleRemoveRelationship(node.id.toString())}
              className="h-6 w-6 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
              title="Remove from hierarchy (make independent)"
            >
              <Unlink className="h-3 w-3" />
            </Button>
          </div>
        )}
      </div>
    )
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-lg">Loading email address hierarchy...</div>
      </div>
    )
  }

  const treeData = convertToTreeData(allEmailAddresses)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Email Address Hierarchy</h1>
          <p className="text-muted-foreground">
            Manage parent-child relationships between email accounts
          </p>
        </div>
      </div>

      <Card>
        <CardContent>
          <div className="min-h-[400px] border-2 border-dashed border-muted rounded-lg p-4">
            {treeData.length > 0 ? (
              <DndProvider backend={MultiBackend} options={getBackendOptions()}>
                <TreeView
                    tree={treeData}
                    rootId="0"
                    onDrop={handleDrop}
                    canDrop={(tree, { dragSourceId, dropTargetId }) => {
                      // Always allow dropping to root or root drop zone - makes item independent
                      if (dropTargetId === "0" || dropTargetId === "root-drop-zone") return true;
                      
                      // Prevent dropping a node onto itself
                      if (dragSourceId === dropTargetId) return false;
                      
                      // Don't allow dropping on the root drop zone node itself
                      if (dragSourceId === "root-drop-zone") return false;
                      
                      // Prevent circular relationships - don't allow dropping a parent onto its own child
                      const dragSourceNode = tree.find(node => node.id === dragSourceId);
                      const dropTargetNode = tree.find(node => node.id === dropTargetId);
                      
                      if (!dragSourceNode || !dropTargetNode) return false;
                      
                      // Check if the drop target is currently a child of the drag source
                      // This would create a circular relationship
                      if (dropTargetNode.parent === dragSourceId) return false;
                      
                      // Only allow dropping on nodes that are at the root level (can become parents)
                      // Root-level nodes have parent === "0"
                      return dropTargetNode.parent === "0";
                    }}
                    render={(node, { depth, isOpen, onToggle }) => (
                      <NodeRenderer node={node} depth={depth} isOpen={isOpen} onToggle={onToggle} />
                    )}
                    classes={{
                      root: "w-full min-h-[300px] p-4 border border-gray-200 rounded-lg bg-gray-50/30", // Make root area more visible
                      container: "w-full",
                      listItem: "w-full",
                      draggingSource: "opacity-30",
                      dropTarget: "bg-accent/50 border-2 border-dashed border-primary rounded-md"
                    }}
                  />
              </DndProvider>
            ) : (
              <div className="flex items-center justify-center h-64 text-muted-foreground">
                No email hierarchy found. Add relationships to see them here.
              </div>
            )}
          </div>

          <div className="mt-4 space-y-2 text-sm text-muted-foreground">
            <div className="flex items-center">
              <Move className="h-4 w-4 mr-2" />
              <span>Drag and drop emails to define parent-child relationships</span>
            </div>
            <div className="flex items-center">
              <Unlink className="h-4 w-4 mr-2" />
              <span>Drop child emails in the blue drop zone or click the unlink button to make them independent</span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
