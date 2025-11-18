import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { getToken } from "next-auth/jwt"
import { listGmailAliases, addGmailAlias, updateGmailAlias, sendEmailWithAlias } from "@/lib/gmail-aliases"

/**
 * GET /api/gmail-aliases
 * List all Gmail aliases for the authenticated user
 */
export async function GET(req: Request) {
  console.log("📥 Gmail Aliases API: GET request received")
  
  try {
    // Get the user's session
    const session = await getServerSession(authOptions)
    console.log("🔐 Gmail Aliases API: Session retrieved", !!session)
    
    if (!session || !session.accessToken) {
      console.error("❌ Gmail Aliases API: Unauthorized - No session or access token")
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    console.log("🔍 Gmail Aliases API: Fetching aliases for user")
    // List all Gmail aliases
    const aliases = await listGmailAliases(session.accessToken as string)
    
    console.log(`✅ Gmail Aliases API: Successfully fetched ${aliases.length} aliases`)
    console.log("📋 Gmail Aliases API: Aliases data:", aliases)
    
    return NextResponse.json({ aliases })
  } catch (error) {
    console.error("🔥 Gmail Aliases API: Error fetching Gmail aliases:", error)
    return NextResponse.json(
      { error: "Failed to fetch Gmail aliases" }, 
      { status: 500 }
    )
  }
}

/**
 * POST /api/gmail-aliases
 * Add a new Gmail alias
 * 
 * POST /api/gmail-aliases/send
 * Send an email using a specific alias
 */
export async function POST(req: Request) {
  console.log("📥 Gmail Aliases API: POST request received")
  
  try {
    // Determine the action based on the URL path
    const url = new URL(req.url)
    const action = url.pathname.split("/").pop()
    
    // Get the user's session
    const session = await getServerSession(authOptions)
    console.log("🔐 Gmail Aliases API: Session retrieved", !!session)
    
    if (!session || !session.accessToken) {
      console.error("❌ Gmail Aliases API: Unauthorized - No session or access token")
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Handle sending email action
    if (action === "send") {
      // Parse the request body
      const body = await req.json()
      const { to, subject, message, fromAddress, cc, bcc } = body
      console.log("📄 Gmail Aliases API: Send email request body:", { to, subject, fromAddress, cc, bcc })

      // Validate required fields
      if (!to || !subject || !message || !fromAddress) {
        console.error("❌ Gmail Aliases API: Missing required fields", { to: !!to, subject: !!subject, message: !!message, fromAddress: !!fromAddress })
        return NextResponse.json(
          { error: "to, subject, message, and fromAddress are required" }, 
          { status: 400 }
        )
      }

      console.log("🔍 Gmail Aliases API: Sending email with alias", fromAddress)
      // Send the email using the specified alias
      const messageId = await sendEmailWithAlias(session.accessToken as string, {
        to,
        subject,
        message,
        fromAddress,
        cc,
        bcc
      })
      
      console.log("✅ Gmail Aliases API: Successfully sent email with ID", messageId)
      
      return NextResponse.json({ messageId })
    }
    
    // Handle adding alias action (default)
    // Parse the request body
    const body = await req.json()
    const { displayName, sendAsEmail, replyToAddress } = body
    console.log("📄 Gmail Aliases API: Request body:", { displayName, sendAsEmail, replyToAddress })

    // Validate required fields
    if (!sendAsEmail) {
      console.error("❌ Gmail Aliases API: sendAsEmail is required")
      return NextResponse.json(
        { error: "sendAsEmail is required" }, 
        { status: 400 }
      )
    }

    console.log("🔍 Gmail Aliases API: Adding new alias")
    // Add the new Gmail alias
    const newAlias = await addGmailAlias(session.accessToken as string, {
      displayName,
      sendAsEmail,
      replyToAddress
    })
    
    console.log("✅ Gmail Aliases API: Successfully added alias", newAlias.sendAsEmail)
    console.log("📋 Gmail Aliases API: New alias data:", newAlias)
    
    return NextResponse.json({ alias: newAlias })
  } catch (error) {
    console.error("🔥 Gmail Aliases API: Error in POST request:", error)
    return NextResponse.json(
      { error: "Failed to process request" }, 
      { status: 500 }
    )
  }
}

/**
 * PATCH /api/gmail-aliases
 * Update an existing Gmail alias
 */
export async function PATCH(req: Request) {
  console.log("📥 Gmail Aliases API: PATCH request received")
  
  try {
    // Get the user's session
    const session = await getServerSession(authOptions)
    console.log("🔐 Gmail Aliases API: Session retrieved", !!session)
    
    if (!session || !session.accessToken) {
      console.error("❌ Gmail Aliases API: Unauthorized - No session or access token")
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Parse the request body
    const body = await req.json()
    const { sendAsEmail, updates } = body
    console.log("📄 Gmail Aliases API: Request body:", { sendAsEmail, updates })

    // Validate required fields
    if (!sendAsEmail) {
      console.error("❌ Gmail Aliases API: sendAsEmail is required")
      return NextResponse.json(
        { error: "sendAsEmail is required" }, 
        { status: 400 }
      )
    }

    if (!updates || Object.keys(updates).length === 0) {
      console.error("❌ Gmail Aliases API: updates object is required")
      return NextResponse.json(
        { error: "updates object is required" }, 
        { status: 400 }
      )
    }

    console.log("🔍 Gmail Aliases API: Updating alias", sendAsEmail)
    // Update the Gmail alias
    const updatedAlias = await updateGmailAlias(
      session.accessToken as string,
      sendAsEmail,
      updates
    )
    
    console.log("✅ Gmail Aliases API: Successfully updated alias", sendAsEmail)
    console.log("📋 Gmail Aliases API: Updated alias data:", updatedAlias)
    
    return NextResponse.json({ alias: updatedAlias })
  } catch (error) {
    console.error("🔥 Gmail Aliases API: Error updating Gmail alias:", error)
    return NextResponse.json(
      { error: "Failed to update Gmail alias" }, 
      { status: 500 }
    )
  }
}
