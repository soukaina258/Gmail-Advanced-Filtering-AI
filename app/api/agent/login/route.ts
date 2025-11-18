import { NextRequest, NextResponse } from "next/server"
import { compare } from "bcryptjs"
import { sign } from "jsonwebtoken"
import { cookies } from "next/headers"
import { getServerSession } from "next-auth"
import { prisma } from "@/lib/prisma"
import { authOptions } from "@/lib/auth"
import { getToken } from "next-auth/jwt" 

export async function POST(req: NextRequest) {
  try {
    const { username, password } = await req.json()

    if (!username || !password) {
      return NextResponse.json(
        { error: "Username and password are required" },
        { status: 400 }
      )
    }

    // Read Gmail email from NextAuth JWT (server-side)
    const userToken = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
    const gmailEmail = userToken?.email?.toLowerCase()

    if (!gmailEmail) {
      return NextResponse.json(
        { error: "Gmail authentication required. Please log in with Gmail first." },
        { status: 401 }
      )
    }

    // Find agent by username
    const agent = await prisma.agent.findUnique({
      where: { username },
      include: {
        emailAccess: {
          where: {
            emailAddress: {
              isActive: true
            }
          },
          include: {
            emailAddress: true
          }
        },
        teamMembers: {
          where: {
            team: {
              isActive: true
            }
          },
          include: {
            team: {
              include: {
                emailAccess: {
                  where: {
                    emailAddress: {
                      isActive: true
                    }
                  },
                  include: {
                    emailAddress: true
                  }
                }
              }
            }
          }
        }
      }
    })

    if (!agent) {
      return NextResponse.json(
        { error: "Invalid credentials" },
        { status: 401 }
      )
    }

    // Check if agent is active
    if (!agent.isActive) {
      return NextResponse.json(
        { error: "Agent account is deactivated" },
        { status: 401 }
      )
    }

    // Verify password
    const isValidPassword = await compare(password, agent.password)
    if (!isValidPassword) {
      return NextResponse.json(
        { error: "Invalid credentials" },
        { status: 401 }
      )
    }

    // Check if the agent has access to the Gmail email address they authenticated with
    // Normalize and compare case-insensitively
    const hasDirectAccess = agent.emailAccess.some(
      access => {
        const hasAccess = access.emailAddress.email?.toLowerCase() === gmailEmail && access.canRead;
        console.log("🚀 AGENT-LOGIN: Direct access check:", { 
          agentEmail: access.emailAddress.email?.toLowerCase(), 
          gmailEmail, 
          canRead: access.canRead,
          hasAccess
        });
        return hasAccess;
      }
    );

    // Check team-based access
    const hasTeamAccess = agent.teamMembers.some(member =>
      member.team.emailAccess.some(access => {
        const hasAccess = access.emailAddress.email?.toLowerCase() === gmailEmail && access.canRead;
        console.log("🚀 AGENT-LOGIN: Team access check:", { 
          teamEmail: access.emailAddress.email?.toLowerCase(), 
          gmailEmail, 
          canRead: access.canRead,
          hasAccess
        });
        return hasAccess;
      })
    );

    // Check if the Gmail email is a child account with a parent
    const childEmailAddress = await prisma.emailAddress.findUnique({
      where: { email: gmailEmail },
      include: {
        parent: {
          select: {
            email: true,
            name: true,
            id: true,
            children: {
              where: { isActive: true },
              select: {
                email: true,
                name: true
              }
            }
          }
        }
      }
    })

    console.log("🚀 AGENT-LOGIN: Database query for child account:", { 
      gmailEmail, 
      childEmailAddressResult: childEmailAddress,
      hasParent: !!childEmailAddress?.parent
    });

    // Check if the Gmail email is a parent account with child accounts
    const parentEmailAddress = await prisma.emailAddress.findUnique({
      where: { email: gmailEmail },
      include: {
        children: {
          where: { isActive: true },
          select: {
            email: true,
            name: true
          }
        }
      }
    })

    console.log("🚀 AGENT-LOGIN: Database query for parent account:", { 
      gmailEmail, 
      parentEmailAddressResult: parentEmailAddress,
      childrenCount: parentEmailAddress?.children?.length || 0
    });

    // Determine if this is a parent account or child account
    let isParentAccount = false;
    let actualParentAccount = null;
    let childAccounts: Array<{ email: string; name: string }> = [];
    
    if (parentEmailAddress && parentEmailAddress.children.length > 0) {
      // This is a parent account
      isParentAccount = true;
      actualParentAccount = parentEmailAddress;
      childAccounts = parentEmailAddress.children;
      console.log("🚀 AGENT-LOGIN: Identified as parent account:", { gmailEmail, isParentAccount, childAccounts });
    } else if (childEmailAddress && childEmailAddress.parent) {
      // This is a child account, check if agent has access to parent
      actualParentAccount = childEmailAddress.parent;
      isParentAccount = true; // Treat child login as parent account context
      childAccounts = childEmailAddress.parent.children;
      console.log("🚀 AGENT-LOGIN: Identified as child account, using parent context:", { 
        childEmail: gmailEmail, 
        parentEmail: childEmailAddress.parent.email,
        isParentAccount, 
        childAccounts 
      });
    }

    // For parent accounts, we need to verify access to the parent account itself
    let hasAccessToGmailEmail = hasDirectAccess || hasTeamAccess

    console.log("🚀 AGENT-LOGIN: Access checks result:", { hasDirectAccess, hasTeamAccess, hasAccessToGmailEmail });

    // If it's a parent account context, check if agent has access to the actual parent email address
    if (isParentAccount && actualParentAccount) {
      // Check direct access to parent account
      const hasDirectParentAccess = agent.emailAccess.some(
        access => {
          const hasAccess = access.emailAddress.email?.toLowerCase() === actualParentAccount.email.toLowerCase() && access.canRead;
          console.log("🚀 AGENT-LOGIN: Direct parent access check:", { 
            agentEmail: access.emailAddress.email?.toLowerCase(), 
            parentEmail: actualParentAccount.email.toLowerCase(), 
            canRead: access.canRead,
            hasAccess
          });
          return hasAccess;
        }
      )

      // Check team-based access to parent account
      const hasTeamParentAccess = agent.teamMembers.some(member =>
        member.team.emailAccess.some(access => {
          const hasAccess = access.emailAddress.email?.toLowerCase() === actualParentAccount.email.toLowerCase() && access.canRead;
          console.log("🚀 AGENT-LOGIN: Team parent access check:", { 
            teamEmail: access.emailAddress.email?.toLowerCase(), 
            parentEmail: actualParentAccount.email.toLowerCase(), 
            canRead: access.canRead,
            hasAccess
          });
          return hasAccess;
        })
      )

      hasAccessToGmailEmail = hasDirectParentAccess || hasTeamParentAccess
      console.log("🚀 AGENT-LOGIN: Parent account access check:", { 
        parentEmail: actualParentAccount.email,
        hasDirectParentAccess, 
        hasTeamParentAccess, 
        hasAccessToGmailEmail 
      });
    }

    if (!hasAccessToGmailEmail) {
      console.log(`Agent ${username} attempted to access Gmail email ${gmailEmail} but doesn't have permission`)
      return NextResponse.json(
        {
          error: "Access denied. You don't have permission to access this Gmail account. Please contact your administrator.",
          redirectToGmail: true // Flag to indicate they should be redirected back to Gmail auth
        },
        { status: 403 }
      )
    }

    // Update last login time
    await prisma.agent.update({
      where: { id: agent.id },
      data: { lastLoginAt: new Date() }
    })

    // Create JWT token
    const jwtToken = sign(
      { 
        agentId: agent.id, 
        username: agent.username,
        role: "agent",
        isParentAccount: isParentAccount, // Add parent account flag to token
        childAccounts: isParentAccount ? childAccounts : [] as Array<{ email: string; name: string }> // Add child accounts if parent context
      },
      process.env.NEXTAUTH_SECRET!,
      { expiresIn: "8h" }
    )

    console.log("🚀 AGENT-LOGIN: Creating JWT token with data:", { 
      agentId: agent.id, 
      username: agent.username,
      role: "agent",
      isParentAccount: isParentAccount,
      childAccounts: isParentAccount ? childAccounts : [] as Array<{ email: string; name: string }>
    });

    // Set HTTP-only cookie
    const cookieStore = await cookies()
    console.log("🚀 AGENT-LOGIN: Setting cookie with token");
    cookieStore.set("agent-token", jwtToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 8 * 60 * 60, // 8 hours
      path: "/"
    })
    
    // Also set a non-httpOnly cookie for debugging (REMOVE IN PRODUCTION)
    // cookieStore.set("agent-token-debug", jwtToken, {
    //   httpOnly: false,
    //   secure: process.env.NODE_ENV === "production",
    //   sameSite: "lax",
    //   maxAge: 8 * 60 * 60, // 8 hours
    //   path: "/"
    // })

    console.log("Agent login successful for:", agent.username)

    return NextResponse.json({
      success: true,
      mustChangePassword: agent.mustChangePassword,
      isParentAccount: isParentAccount, // Return parent account status
      childAccounts: isParentAccount ? childAccounts : [] as Array<{ email: string; name: string }>, // Return child accounts if parent
      redirectTo: agent.mustChangePassword ? "/agent/change-password" : "/dashboard",
      agent: {
        id: agent.id,
        username: agent.username,
        name: agent.name,
        email: agent.email
      }
    })

  } catch (error) {
    console.error("Agent login error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

export async function DELETE() {
  try {
    // Logout - clear the agent token cookie
    const cookieStore = await cookies()
    cookieStore.delete("agent-token")

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Agent logout error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}