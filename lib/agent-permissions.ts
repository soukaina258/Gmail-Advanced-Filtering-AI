import { NextRequest } from "next/server"
import { verifyAgentToken, hasAgentEmailAccess, getAgentAccessibleEmailAddresses } from "@/lib/agent-auth"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

export interface PermissionCheckResult {
  success: boolean
  error?: string
  isAgent: boolean
  agentId?: string
  userEmail?: string
}

/**
 * Check if the current user (agent or regular user) has permission to perform an action on an email address
 */
export async function checkEmailAddressPermission(
  req: NextRequest,
  emailAddress: string,
  permission: 'canRead' | 'canWrite' | 'canManage' = 'canRead'
): Promise<PermissionCheckResult> {
  try {
    // First try agent authentication
    const agentAuth = await verifyAgentToken(req)
    
    if (agentAuth.success) {
      // Agent authentication successful - check specific permissions using accessible email addresses
      const accessibleEmailAddresses = await getAgentAccessibleEmailAddresses(
        agentAuth.agent!.id,
        permission
      )
      
      const hasAccess = accessibleEmailAddresses.includes(emailAddress)
      
      if (!hasAccess) {
        return {
          success: false,
          error: `Agent does not have ${permission} permission for email address ${emailAddress}`,
          isAgent: true,
          agentId: agentAuth.agent!.id
        }
      }
      
      return {
        success: true,
        isAgent: true,
        agentId: agentAuth.agent!.id,
        userEmail: emailAddress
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
    
    // For regular users, they can only access their own email address
    if (session.user.email !== emailAddress) {
      return {
        success: false,
        error: "Access denied: You can only access your own email address",
        isAgent: false,
        userEmail: session.user.email
      }
    }
    
    return {
      success: true,
      isAgent: false,
      userEmail: session.user.email
    }
    
  } catch (error) {
    console.error("Error checking email address permission:", error)
    return {
      success: false,
      error: "Internal server error",
      isAgent: false
    }
  }
}

/**
 * Check if the current user can perform write operations (update status, send replies, etc.)
 */
export async function checkWritePermission(
  req: NextRequest,
  emailAddress: string
): Promise<PermissionCheckResult> {
  return checkEmailAddressPermission(req, emailAddress, 'canWrite')
}

/**
 * Check if the current user can perform management operations (delete, manage categories, etc.)
 */
export async function checkManagePermission(
  req: NextRequest,
  emailAddress: string
): Promise<PermissionCheckResult> {
  return checkEmailAddressPermission(req, emailAddress, 'canManage')
}

/**
 * Get all email addresses that the current user has access to with specific permission
 */
export async function getUserAccessibleEmailAddresses(
  req: NextRequest,
  permission: 'canRead' | 'canWrite' | 'canManage' = 'canRead'
): Promise<string[]> {
  try {
    // First try agent authentication
    const agentAuth = await verifyAgentToken(req)
    
    if (agentAuth.success) {
      // Agent authentication successful - get accessible email addresses
      const { getAgentAccessibleEmailAddresses } = await import("@/lib/agent-auth")
      return await getAgentAccessibleEmailAddresses(agentAuth.agent!.id, permission)
    }
    
    // Agent auth failed, try regular user authentication
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.email) {
      return []
    }
    
    // For regular users, they can only access their own email address
    return [session.user.email]
    
  } catch (error) {
    console.error("Error getting user accessible email addresses:", error)
    return []
  }
}
