import { NextRequest } from "next/server"
import { verifyAgentToken } from "@/lib/agent-auth"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

export interface AgentPermissionCheckResult {
  success: boolean
  error?: string
  isAgent: boolean
  agentId?: string
  userEmail?: string
}

/**
 * Check if the current user (agent or regular user) has permission to create templates
 */
export async function checkTemplateCreationPermission(
  req: NextRequest
): Promise<AgentPermissionCheckResult> {
  try {
    // First try agent authentication
    const agentAuth = await verifyAgentToken(req)
    
    if (agentAuth.success) {
      // Agent authentication successful - check template creation permission
      const agent = await prisma.agent.findUnique({
        where: { id: agentAuth.agent!.id },
        select: { canCreateTemplates: true }
      })
      
      if (!agent?.canCreateTemplates) {
        return {
          success: false,
          error: "Agent does not have permission to create templates",
          isAgent: true,
          agentId: agentAuth.agent!.id
        }
      }
      
      return {
        success: true,
        isAgent: true,
        agentId: agentAuth.agent!.id
      }
    }
    
    // Agent auth failed, try regular user authentication
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.email) {
      return {
        success: false,
        error: "Authentication required",
        isAgent: false
      }
    }
    
    // Regular users have all permissions
    return {
      success: true,
      isAgent: false,
      userEmail: session.user.email
    }
    
  } catch (error) {
    console.error("Error checking template creation permission:", error)
    return {
      success: false,
      error: "Internal server error",
      isAgent: false
    }
  }
}

/**
 * Check if the current user (agent or regular user) has permission to add categories
 */
export async function checkCategoryAdditionPermission(
  req: NextRequest
): Promise<AgentPermissionCheckResult> {
  try {
    // First try agent authentication
    const agentAuth = await verifyAgentToken(req)
    
    if (agentAuth.success) {
      // Agent authentication successful - check category addition permission
      const agent = await prisma.agent.findUnique({
        where: { id: agentAuth.agent!.id },
        select: { canAddCategories: true }
      })
      
      if (!agent?.canAddCategories) {
        return {
          success: false,
          error: "Agent does not have permission to add categories",
          isAgent: true,
          agentId: agentAuth.agent!.id
        }
      }
      
      return {
        success: true,
        isAgent: true,
        agentId: agentAuth.agent!.id
      }
    }
    
    // Agent auth failed, try regular user authentication
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.email) {
      return {
        success: false,
        error: "Authentication required",
        isAgent: false
      }
    }
    
    // Regular users have all permissions
    return {
      success: true,
      isAgent: false,
      userEmail: session.user.email
    }
    
  } catch (error) {
    console.error("Error checking category addition permission:", error)
    return {
      success: false,
      error: "Internal server error",
      isAgent: false
    }
  }
}

/**
 * Check if the current user (agent or regular user) has permission to add/edit signatures
 */
export async function checkSignaturePermission(
  req: NextRequest
): Promise<AgentPermissionCheckResult> {
  try {
    // First try agent authentication
    const agentAuth = await verifyAgentToken(req)
    
    if (agentAuth.success) {
      // Agent authentication successful - check signature permission
      const agent = await prisma.agent.findUnique({
        where: { id: agentAuth.agent!.id },
        select: { canAddSignature: true }
      })
      
      if (!agent?.canAddSignature) {
        return {
          success: false,
          error: "Agent does not have permission to add/edit signatures",
          isAgent: true,
          agentId: agentAuth.agent!.id
        }
      }
      
      return {
        success: true,
        isAgent: true,
        agentId: agentAuth.agent!.id
      }
    }
    
    // Agent auth failed, try regular user authentication
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.email) {
      return {
        success: false,
        error: "Authentication required",
        isAgent: false
      }
    }
    
    // Regular users have all permissions
    return {
      success: true,
      isAgent: false,
      userEmail: session.user.email
    }
    
  } catch (error) {
    console.error("Error checking signature permission:", error)
    return {
      success: false,
      error: "Internal server error",
      isAgent: false
    }
  }
}

/**
 * Get agent permissions for UI display
 */
export async function getAgentPermissions(agentId: string) {
  try {
    const agent = await prisma.agent.findUnique({
      where: { id: agentId },
      select: {
        canCreateTemplates: true,
        canAddCategories: true,
        canAddSignature: true
      }
    })
    
    return agent || {
      canCreateTemplates: false,
      canAddCategories: false,
      canAddSignature: false
    }
  } catch (error) {
    console.error("Error getting agent permissions:", error)
    return {
      canCreateTemplates: false,
      canAddCategories: false,
      canAddSignature: false
    }
  }
}
