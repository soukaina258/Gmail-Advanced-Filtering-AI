// app/api/emails/parent-child/route.ts
// Endpoint for parent accounts to fetch emails from both parent and child accounts

import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { getAllSavedEmails } from "@/app/actions/gmail-actions"
import { getAllEmailStatusData } from "@/lib/email-status"
import { prisma } from "@/lib/prisma"
import { getValidAccessToken } from "@/lib/token-storage"
import { fetchNewEmailsForEmailAddress } from "@/app/actions/gmail-actions"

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

// GET: Fetch emails for parent account including child account emails
export async function GET(req: NextRequest) {
  console.log("🚀 PARENT-CHILD: Endpoint called");
  try {
    const session = await getServerSession(authOptions)
    console.log("🚀 PARENT-CHILD: Session data:", session?.user?.email);

    if (!session?.accessToken || !session?.user?.email) {
      console.log("🚀 PARENT-CHILD: Unauthorized access attempt");
      return new Response("Unauthorized", { status: 401, headers: corsHeaders })
    }

    const page = Number.parseInt(req.nextUrl.searchParams.get("page") || "1")
    const limit = Number.parseInt(req.nextUrl.searchParams.get("limit") || "15")
    const filter = req.nextUrl.searchParams.get("filter") || "inbox"

    console.log(`🚀 PARENT-CHILD: Loading emails for parent ${session.user.email} with filter ${filter}`)

    try {
      // First, get the parent email address record to find child accounts
      const parentEmailAddress = await prisma.emailAddress.findUnique({
        where: { email: session.user.email },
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

      console.log("🚀 PARENT-CHILD: Database query result:", { parentEmailAddress });

      if (!parentEmailAddress) {
        // If no email address record exists, treat as regular user
        console.log(`ℹ️ No email address record found for ${session.user.email}, treating as regular user`)
        const [emailResult, statusData] = await Promise.all([
          getAllSavedEmails(session.user.email, page, limit, filter),
          getAllEmailStatusData(session.user.email),
        ])

        const { emails, totalCount } = emailResult

        // Enrich emails with status data
        const enrichedEmails = emails.map((email) => ({
          ...email,
          statusData: statusData[email.id] || {
            status: "à traiter",
            hasNotes: false,
            isRead: false,
          },
        }))

        return new Response(
          JSON.stringify({
            emails: enrichedEmails,
            totalCount,
            page,
            limit,
            filter,
          }),
          { headers: corsHeaders }
        )
      }

      // Get child accounts
      const childAccounts = parentEmailAddress.children
      console.log(`📋 Found ${childAccounts.length} child accounts for parent ${session.user.email}`)

      // Fetch new emails from child accounts if they have tokens
      const childEmailPromises = childAccounts.map(async (child) => {
        try {
          // Get valid access token for child account
          const childAccessToken = await getValidAccessToken(child.email)
          
          if (childAccessToken) {
            console.log(`🔄 Fetching new emails for child account: ${child.email}`)
            // Fetch new emails for child account
            await fetchNewEmailsForEmailAddress(childAccessToken, child.email, 2)
            return child.email
          } else {
            console.log(`⚠️ No valid access token for child account: ${child.email}`)
            return null
          }
        } catch (error) {
          console.error(`❌ Error fetching emails for child account ${child.email}:`, error)
          return null
        }
      })

      // Wait for all child email fetches to complete
      const fetchedChildAccounts = (await Promise.all(childEmailPromises)).filter(Boolean) as string[]
      console.log(`✅ Fetched emails from ${fetchedChildAccounts.length} child accounts`)

      // Get all accessible email addresses (parent + active children)
      const accessibleEmailAddresses = [
        session.user.email,
        ...childAccounts.map(child => child.email)
      ]

      console.log("🚀 PARENT-CHILD: Accessible email addresses:", accessibleEmailAddresses);

      // Fetch emails from all accounts
      const [emailResult, statusData] = await Promise.all([
        getAllSavedEmails(session.user.email, page, limit, filter, accessibleEmailAddresses),
        getAllEmailStatusData(session.user.email),
      ])

      const { emails, totalCount } = emailResult

      // Enrich emails with status data and add account identification
      const enrichedEmails = emails.map((email) => ({
        ...email,
        // Add account name for identification
        accountName: email.userEmail === session.user?.email 
          ? "You" 
          : childAccounts.find(child => child.email === email.userEmail)?.name || email.userEmail,
        statusData: statusData[email.id] || {
          status: "à traiter",
          hasNotes: false,
          isRead: false,
        },
      }))

      console.log(`✅ PARENT-CHILD: Loaded ${emails.length} emails from ${accessibleEmailAddresses.length} accounts`)

      return new Response(
        JSON.stringify({
          emails: enrichedEmails,
          totalCount,
          page,
          limit,
          filter,
          parentAccount: session.user.email,
          childAccounts: childAccounts.map(child => ({
            email: child.email,
            name: child.name
          })),
          // Include metadata for debugging
          performance: {
            emailsLoaded: emails.length,
            parentAccount: session.user.email,
            childAccountsCount: childAccounts.length,
            statusDataIncluded: true,
            timestamp: new Date().toISOString(),
          },
        }),
        { headers: corsHeaders }
      )
    } catch (error) {
      console.error("Error in parent-child email loading:", error)

      if (error instanceof Error && error.message.includes("OPENAI_API_KEY")) {
        return new Response("OpenAI API key is missing. Please add it to your environment variables.", {
          status: 500,
          headers: corsHeaders,
        })
      }

      return new Response("Error fetching emails", { status: 500, headers: corsHeaders })
    }
  } catch (error) {
    console.error("GET /api/emails/parent-child error:", error)
    return new Response("Internal Server Error", { status: 500, headers: corsHeaders })
  }
}
