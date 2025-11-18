// app/api/emails/route.ts

import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { fetchEmails } from "@/lib/gmail-actions"
import { prisma } from "@/lib/prisma"
import { verifyAgentToken, getAgentAccessibleEmailAddresses } from "@/lib/agent-auth"



// Define CORS headers
const corsHeaders = {
  "Access-Control-Allow-Origin": "*", // Replace '*' with your frontend domain for better security
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
}

// Handle OPTIONS requests (CORS preflight)
export async function OPTIONS() {
  return new NextResponse(null, { headers: corsHeaders })
}

// GET: initial load
export async function GET(req: NextRequest) {
  try {
    // Check for agent authentication first
    const agentAuth = await verifyAgentToken(req)
    const session = await getServerSession(authOptions)

    // Require either agent or Gmail authentication
    if (!agentAuth.success && (!session?.accessToken || !session?.user?.email)) {
      return new Response("Unauthorized", { status: 401, headers: corsHeaders })
    }

    // Determine user email and access restrictions
    let userEmail: string
    let accessibleEmailAddresses: string[] | null = null

    if (agentAuth.success) {
      // Agent authentication - get accessible email addresses
      accessibleEmailAddresses = await getAgentAccessibleEmailAddresses(agentAuth.agent!.id, 'canRead')

      if (accessibleEmailAddresses.length === 0) {
        // Agent has no email access
        return new Response(JSON.stringify({ emails: [] }), {
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        })
      }

      // For agents, userEmail is not used for filtering (we use accessibleEmailAddresses instead)
      userEmail = session?.user?.email || ""
    } else {
      // Regular Gmail authentication
      userEmail = session!.user!.email!
    }

    // Extract the refresh parameter from the URL
    const url = new URL(req.url)
    const refreshParam = url.searchParams.get("refresh")
    const refresh = refreshParam === "true"
    const page = parseInt(req.nextUrl.searchParams.get("page") || "1");
    const limit = parseInt(req.nextUrl.searchParams.get("limit") || "15");
    const filter = req.nextUrl.searchParams.get("filter") || "inbox";

    // Get the token from the Authorization header if provided
    const authHeader = req.headers.get("Authorization")
    const accessToken = authHeader ? authHeader.replace("Bearer ", "") : session?.accessToken

    try {
      // ✅ First, fetch fresh emails from Gmail if refresh is requested
      if (refresh && accessToken) {
        console.log(`🔄 Fetching emails from Gmail API...`)
        await fetchEmails(accessToken, 50, refresh) // 50 pages × 5 = 250 threads max
      }

      // ✅ For agents, check if they have emails for the specific Gmail address they logged in with
      if (agentAuth.success && !refresh && accessToken && session?.user?.email) {
        const agentGmailAddress = session.user.email

        // Check if agent has any emails for THIS specific Gmail address
        const existingEmailCount = await prisma.email.count({
          where: {
            userEmail: agentGmailAddress,
            trash: false
          }
        })

        // If no emails found for this Gmail address, automatically fetch them
        if (existingEmailCount === 0) {
          console.log(`🆕 Agent ${agentAuth.agent!.id} has no emails for Gmail address ${agentGmailAddress}, automatically fetching from Gmail...`)
          await fetchEmails(accessToken, 10, false) // Fetch initial emails for this Gmail address
        } else {
          console.log(`✅ Agent ${agentAuth.agent!.id} already has ${existingEmailCount} emails for Gmail address ${agentGmailAddress}`)
        }
      }

      // For lazy loading with pagination, use the optimized getAllSavedEmails function
      if (page && limit) {
        const { getAllSavedEmails } = await import("@/app/actions/gmail-actions");
        const result = await getAllSavedEmails(userEmail, page, limit, filter, accessibleEmailAddresses);
        return new Response(JSON.stringify({
          emails: result.emails,
          totalCount: result.totalCount,
          page,
          limit,
          filter
        }), { headers: corsHeaders });
      }

      // ✅ Fallback: get emails from database with attachments included (for non-paginated requests)
      const sevenDaysAgo = new Date()
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)

      const whereClause: any = {
        trash: false, // Don't include trashed emails
        date: {
          gte: sevenDaysAgo // Only show emails from last 7 days
        }
      }

      // Add email address filtering for agents
      if (accessibleEmailAddresses && accessibleEmailAddresses.length > 0) {
        // For agents: only show emails from accessible email addresses
        whereClause.userEmail = { in: accessibleEmailAddresses }
      } else {
        // For regular users: show emails for their email address
        whereClause.userEmail = userEmail
      }

      const emails = await prisma.email.findMany({
        where: whereClause,
        include: {
          category: true,
          attachments: true, // ✅ Include attachments relation
          replies: {
            select: {
              id: true,
              attachments: true, // ✅ Include reply attachments for counting
            },
          },
        },
        orderBy: {
          date: "desc",
        },
      })

      // ✅ Transform emails to match the expected format and include attachment metadata
      const transformedEmails = emails.map((email) => {
        // Count reply attachments
        let replyAttachmentCount = 0
        let firstReplyAttachmentName = ""

        email.replies.forEach((reply) => {
          if (reply.attachments) {
            try {
              const attachments = Array.isArray(reply.attachments)
                ? reply.attachments
                : JSON.parse(reply.attachments as string)

              if (attachments && attachments.length > 0) {
                replyAttachmentCount += attachments.length
                if (!firstReplyAttachmentName) {
                  firstReplyAttachmentName = attachments[0].name || ""
                }
              }
            } catch (e) {
              console.warn(`Failed to parse reply attachments:`, e)
            }
          }
        })

        return {
          id: email.id,
          gmailMessageId: email.gmailMessageId || email.id,
          threadId: email.threadId,
          subject: email.subject,
          sender: email.sender,
          preview: email.preview,
          time: email.date.toISOString(),
          date: email.date.toISOString(),
          body: email.body,
          category: email.category?.name || "Autre",
          categoryId: email.categoryId || "",
          priority: email.priority,
          read: email.read,
          archived: email.archived || false,
          trash: email.trash || false,
          userEmail: email.userEmail,
          isHandled: email.isHandled || false,
          transferred: email.transferred || false,
          transferredAt: email.transferredAt?.toISOString(),
          reply: "",
          // ✅ Include attachments with proper structure
          attachments:
            email.attachments?.map((att) => ({
              id: att.id,
              filename: att.filename,
              mimeType: att.mimeType,
              size: att.size,
              attachmentId: att.attachmentId,
              data: att.data ? att.data.toString("base64") : undefined,
            })) || [],
          replyCount: email.replies.length,
          threadSize: 1, // Will be updated if we implement proper threading
          isThreaded: email.replies.length > 0,
          // ✅ Add reply attachment metadata
          hasReplyAttachments: replyAttachmentCount > 0,
          replyAttachmentCount: replyAttachmentCount,
          firstReplyAttachmentName: firstReplyAttachmentName,
        }
      })

      return new Response(JSON.stringify({ emails: transformedEmails }), {
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      })
    } catch (error) {
      console.error("Error fetching emails:", error)

      if (error instanceof Error && error.message.includes("OPENAI_API_KEY")) {
        return new Response("OpenAI API key is missing. Please add it to your environment variables.", {
          status: 500,
          headers: corsHeaders,
        })
      }

      return new Response("Error fetching emails", { status: 500, headers: corsHeaders })
    }
  } catch (error) {
    console.error("GET /api/emails error:", error)
    return new Response("Internal Server Error", { status: 500, headers: corsHeaders })
  }
}

// POST: triggered by "Sync Emails" button
export async function POST(req: NextRequest) {
  try {
    // Check for agent authentication first
    const agentAuth = await verifyAgentToken(req)
    const session = await getServerSession(authOptions)

    // Require either agent or Gmail authentication
    if (!agentAuth.success && (!session?.accessToken || !session?.user?.email)) {
      return new Response("Unauthorized", { status: 401, headers: corsHeaders })
    }

    // Determine user email and access restrictions
    let userEmail: string
    let accessibleEmailAddresses: string[] | null = null

    if (agentAuth.success) {
      // Agent authentication - get accessible email addresses
      accessibleEmailAddresses = await getAgentAccessibleEmailAddresses(agentAuth.agent!.id, 'canRead')

      if (accessibleEmailAddresses.length === 0) {
        // Agent has no email access
        return new Response(JSON.stringify({ emails: [] }), {
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        })
      }

      // For agents, userEmail is not used for filtering (we use accessibleEmailAddresses instead)
      userEmail = session?.user?.email || ""
    } else {
      // Regular Gmail authentication
      userEmail = session!.user!.email!
    }

    // Get the token from the Authorization header if provided
    const authHeader = req.headers.get("Authorization")
    const accessToken = authHeader ? authHeader.replace("Bearer ", "") : session?.accessToken

    try {
      // ✅ Fetch fresh emails from Gmail (only if we have access token)
      if (accessToken) {
        await fetchEmails(accessToken, 50, true) // Force refresh
      }

      // ✅ Then return updated emails from database with attachments
      const sevenDaysAgo = new Date()
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)

      const whereClause: any = {
        trash: false,
        date: {
          gte: sevenDaysAgo // Only show emails from last 7 days
        }
      }

      // Add email address filtering for agents
      if (accessibleEmailAddresses && accessibleEmailAddresses.length > 0) {
        // For agents: only show emails from accessible email addresses
        whereClause.userEmail = { in: accessibleEmailAddresses }
      } else {
        // For regular users: show emails for their email address
        whereClause.userEmail = userEmail
      }

      const emails = await prisma.email.findMany({
        where: whereClause,
        include: {
          category: true,
          attachments: true, // ✅ Include attachments relation
          replies: {
            select: {
              id: true,
              attachments: true,
            },
          },
        },
        orderBy: {
          date: "desc",
        },
      })

      // ✅ Transform emails with attachment metadata
      const transformedEmails = emails.map((email) => {
        // Count reply attachments
        let replyAttachmentCount = 0
        let firstReplyAttachmentName = ""

        email.replies.forEach((reply) => {
          if (reply.attachments) {
            try {
              const attachments = Array.isArray(reply.attachments)
                ? reply.attachments
                : JSON.parse(reply.attachments as string)

              if (attachments && attachments.length > 0) {
                replyAttachmentCount += attachments.length
                if (!firstReplyAttachmentName) {
                  firstReplyAttachmentName = attachments[0].name || ""
                }
              }
            } catch (e) {
              console.warn(`Failed to parse reply attachments:`, e)
            }
          }
        })

        return {
          id: email.id,
          gmailMessageId: email.gmailMessageId || email.id,
          threadId: email.threadId,
          subject: email.subject,
          sender: email.sender,
          preview: email.preview,
          time: email.date.toISOString(),
          date: email.date.toISOString(),
          body: email.body,
          category: email.category?.name || "Autre",
          categoryId: email.categoryId || "",
          priority: email.priority,
          read: email.read,
          archived: email.archived || false,
          trash: email.trash || false,
          userEmail: email.userEmail,
          isHandled: email.isHandled || false,
          transferred: email.transferred || false,
          transferredAt: email.transferredAt?.toISOString(),
          reply: "",
          // ✅ Include attachments with proper structure
          attachments:
            email.attachments?.map((att) => ({
              id: att.id,
              filename: att.filename,
              mimeType: att.mimeType,
              size: att.size,
              attachmentId: att.attachmentId,
              data: att.data ? att.data.toString("base64") : undefined,
            })) || [],
          replyCount: email.replies.length,
          threadSize: 1,
          isThreaded: email.replies.length > 0,
          // ✅ Add reply attachment metadata
          hasReplyAttachments: replyAttachmentCount > 0,
          replyAttachmentCount: replyAttachmentCount,
          firstReplyAttachmentName: firstReplyAttachmentName,
        }
      })

      return new Response(JSON.stringify({ emails: transformedEmails }), {
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      })
    } catch (error) {
      console.error("Error fetching emails:", error)

      if (error instanceof Error && error.message.includes("OPENAI_API_KEY")) {
        return new Response("OpenAI API key is missing. Please add it to your environment variables.", {
          status: 500,
          headers: corsHeaders,
        })
      }

      return new Response("Error fetching emails", { status: 500, headers: corsHeaders })
    }
  } catch (error) {
    console.error("POST /api/emails error:", error)
    return new Response("Internal Server Error", { status: 500, headers: corsHeaders })
  }
}
