import { NextRequest } from "next/server"
import { verify } from "jsonwebtoken"
import { cookies } from "next/headers"
import { prisma } from "@/lib/prisma"

export interface AgentEmailAccess {
  id: string
  canRead: boolean
  canWrite: boolean
  canManage: boolean
  emailAddress: {
    id: string
    email: string
    name: string
  }
}

interface AgentAuthResult {
  success: boolean
  agent?: {
    id: string
    username: string
    name: string
    email?: string
    emailAccess: AgentEmailAccess[]
  }
  error?: string
}

export async function verifyAgentToken(req: NextRequest): Promise<AgentAuthResult> {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get("agent-token")?.value

    if (!token) {
      return {
        success: false,
        error: "No agent token provided"
      }
    }

    // Verify JWT token
    const decoded = verify(token, process.env.NEXTAUTH_SECRET!) as {
      agentId: string
      username: string
      role: string
    }

    if (decoded.role !== "agent") {
      return {
        success: false,
        error: "Invalid token role"
      }
    }

    // Verify agent still exists and is active
    const agent = await prisma.agent.findUnique({
      where: { id: decoded.agentId },
      select: {
        id: true,
        username: true,
        name: true,
        email: true,
        isActive: true,
        emailAccess: {
          where: {
            emailAddress: {
              isActive: true
            }
          },
          select: {
            id: true,
            canRead: true,
            canWrite: true,
            canManage: true,
            emailAddress: {
              select: {
                id: true,
                email: true,
                name: true
              }
            }
          }
        },
        teamMembers: {
          where: {
            team: {
              isActive: true
            }
          },
          select: {
            team: {
              select: {
                id: true,
                name: true,
                emailAccess: {
                  where: {
                    emailAddress: {
                      isActive: true
                    }
                  },
                  select: {
                    id: true,
                    canRead: true,
                    canWrite: true,
                    canManage: true,
                    emailAddress: {
                      select: {
                        id: true,
                        email: true,
                        name: true
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    })

    if (!agent) {
      return {
        success: false,
        error: "Agent not found"
      }
    }

    if (!agent.isActive) {
      return {
        success: false,
        error: "Agent account is deactivated"
      }
    }

    // Combine direct email access and team-based email access
    const combinedEmailAccess: AgentEmailAccess[] = [...agent.emailAccess]

    // Add team-based email access
    for (const teamMember of agent.teamMembers) {
      for (const teamEmailAccess of teamMember.team.emailAccess) {
        // Check if this email address is already in direct access
        const existingAccess = combinedEmailAccess.find(
          access => access.emailAddress.id === teamEmailAccess.emailAddress.id
        )

        if (existingAccess) {
          // Merge permissions (take the highest permission level)
          existingAccess.canRead = existingAccess.canRead || teamEmailAccess.canRead
          existingAccess.canWrite = existingAccess.canWrite || teamEmailAccess.canWrite
          existingAccess.canManage = existingAccess.canManage || teamEmailAccess.canManage
        } else {
          // Add new email access from team
          combinedEmailAccess.push({
            id: teamEmailAccess.id,
            canRead: teamEmailAccess.canRead,
            canWrite: teamEmailAccess.canWrite,
            canManage: teamEmailAccess.canManage,
            emailAddress: teamEmailAccess.emailAddress
          })
        }
      }
    }

    return {
      success: true,
      agent: {
        id: agent.id,
        username: agent.username,
        name: agent.name,
        email: agent.email || undefined,
        emailAccess: combinedEmailAccess
      }
    }

  } catch (error) {
    console.error("Agent token verification error:", error)
    return {
      success: false,
      error: "Invalid or expired token"
    }
  }
}

export async function requireAgentAuth(req: NextRequest) {
  const authResult = await verifyAgentToken(req)

  if (!authResult.success) {
    throw new Error(authResult.error || "Authentication required")
  }

  return authResult.agent!
}

/**
 * Get email addresses that an agent has access to with specific permissions (direct or through teams)
 */
export async function getAgentAccessibleEmailAddresses(
  agentId: string,
  permission: 'canRead' | 'canWrite' | 'canManage' = 'canRead'
): Promise<string[]> {
  try {
    // Get direct access
    const directAccess = await prisma.agentEmailAccess.findMany({
      where: {
        agentId,
        [permission]: true,
        emailAddress: {
          isActive: true
        }
      },
      select: {
        emailAddress: {
          select: {
            email: true
          }
        }
      }
    })

    // Get team-based access
    const teamAccess = await prisma.teamMember.findMany({
      where: {
        agentId,
        team: {
          isActive: true,
          emailAccess: {
            some: {
              [permission]: true,
              emailAddress: {
                isActive: true
              }
            }
          }
        }
      },
      select: {
        team: {
          select: {
            emailAccess: {
              where: {
                [permission]: true,
                emailAddress: {
                  isActive: true
                }
              },
              select: {
                emailAddress: {
                  select: {
                    email: true
                  }
                }
              }
            }
          }
        }
      }
    })

    // Combine and deduplicate email addresses
    const emailAddresses = new Set<string>()

    // Add direct access emails
    directAccess.forEach(access => {
      emailAddresses.add(access.emailAddress.email)
    })

    // Add team-based access emails
    teamAccess.forEach(member => {
      member.team.emailAccess.forEach(access => {
        emailAddresses.add(access.emailAddress.email)
      })
    })

    return Array.from(emailAddresses)
  } catch (error) {
    console.error("Error getting agent accessible email addresses:", error)
    return []
  }
}

/**
 * Check if an agent has access to a specific email address (direct or through teams)
 */
export async function hasAgentEmailAccess(
  agentId: string,
  emailAddress: string,
  permission: 'canRead' | 'canWrite' | 'canManage' = 'canRead'
): Promise<boolean> {
  try {
    // Check direct access
    const directAccess = await prisma.agentEmailAccess.findFirst({
      where: {
        agentId,
        [permission]: true,
        emailAddress: {
          email: emailAddress,
          isActive: true
        }
      }
    })

    if (directAccess) {
      return true
    }

    // Check team-based access
    const teamAccess = await prisma.teamMember.findFirst({
      where: {
        agentId,
        team: {
          isActive: true,
          emailAccess: {
            some: {
              [permission]: true,
              emailAddress: {
                email: emailAddress,
                isActive: true
              }
            }
          }
        }
      }
    })

    return !!teamAccess
  } catch (error) {
    console.error("Error checking agent email access:", error)
    return false
  }
}
