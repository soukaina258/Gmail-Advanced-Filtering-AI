// app/api/emails/optimized/route.ts
// OPTIMIZED endpoint that returns emails with status data in a single request

import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { getAllSavedEmails } from "@/app/actions/gmail-actions"
import { getAllEmailStatusData } from "@/lib/email-status"

// Define CORS headers
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
}

// Handle OPTIONS requests (CORS preflight)
export async function OPTIONS() {
  return new NextResponse(null, { headers: corsHeaders })
}

// GET: Optimized email loading with status data included
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)

    if (!session?.accessToken || !session?.user?.email) {
      return new Response("Unauthorized", { status: 401, headers: corsHeaders })
    }

    const page = Number.parseInt(req.nextUrl.searchParams.get("page") || "1")
    const limit = Number.parseInt(req.nextUrl.searchParams.get("limit") || "15")
    const filter = req.nextUrl.searchParams.get("filter") || "inbox"

    console.log(`🚀 OPTIMIZED: Loading ${limit} emails for page ${page} with filter ${filter}`)

    try {
      // ✅ NEW: Enhanced filtering - pass status exclusion to email loading
      const [emailResult, statusData] = await Promise.all([
        getAllSavedEmails(session.user.email, page, limit, filter),
        getAllEmailStatusData(session.user.email),
      ])

      const { emails, totalCount } = emailResult

      // ✅ NEW: Server-side status filtering for inbox and replies
      let filteredEmails = emails
      if (filter === "inbox" || filter === "replies") {
        filteredEmails = emails.filter((email) => {
          const emailStatus = statusData[email.id]?.status || "à traiter"
          // Exclude emails with terminé or en attente client status from inbox/replies
          return emailStatus !== "terminé" && emailStatus !== "en attente client"
        })
      }

      // OPTIMIZATION 2: Enrich emails with status data in a single pass
      const enrichedEmails = filteredEmails.map((email) => ({
        ...email,
        // Include status data directly in the email object
        statusData: statusData[email.id] || {
          status: "à traiter",
          hasNotes: false,
          isRead: false,
        },
      }))

      console.log(`✅ OPTIMIZED: Loaded ${emails.length} emails with status data in single request`)

      return new Response(
        JSON.stringify({
          emails: enrichedEmails,
          totalCount,
          page,
          limit,
          filter,
          // Include metadata for debugging
          performance: {
            emailsLoaded: emails.length,
            statusDataIncluded: true,
            timestamp: new Date().toISOString(),
          },
        }),
        { headers: corsHeaders },
      )
    } catch (error) {
      console.error("Error in optimized email loading:", error)

      if (error instanceof Error && error.message.includes("OPENAI_API_KEY")) {
        return new Response("OpenAI API key is missing. Please add it to your environment variables.", {
          status: 500,
          headers: corsHeaders,
        })
      }

      return new Response("Error fetching emails", { status: 500, headers: corsHeaders })
    }
  } catch (error) {
    console.error("GET /api/emails/optimized error:", error)
    return new Response("Internal Server Error", { status: 500, headers: corsHeaders })
  }
}
