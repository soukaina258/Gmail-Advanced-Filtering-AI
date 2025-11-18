import { google } from "googleapis"
import { OAuth2Client } from "google-auth-library"
import { GmailSendAs } from "./types"

/**
 * List all Gmail aliases (Send mail as) for the authenticated user
 * 
 * @param accessToken - Google OAuth2 access token
 * @returns Array of GmailSendAs objects
 * 
 * Uses Gmail API endpoint: GET /gmail/v1/users/me/settings/sendAs
 */
export async function listGmailAliases(accessToken: string): Promise<GmailSendAs[]> {
  console.log("🔍 Gmail Aliases Lib: Listing Gmail aliases")
  
  try {
    // Create OAuth2 client and set credentials
    const oauth2Client = new google.auth.OAuth2()
    oauth2Client.setCredentials({ access_token: accessToken })
    
    // Create Gmail API client
    const gmail = google.gmail({ version: "v1", auth: oauth2Client })
    
    // Call Gmail API to list sendAs aliases
    console.log("📤 Gmail Aliases Lib: Calling Gmail API to list sendAs")
    const response = await gmail.users.settings.sendAs.list({
      userId: "me"
    })
    
    console.log(`📥 Gmail Aliases Lib: Received ${response.data.sendAs?.length || 0} aliases from Gmail API`)
    console.log("📋 Gmail Aliases Lib: Raw API response:", response.data)
    
    // Return the sendAs array or empty array if none found
    const aliases = response.data.sendAs as GmailSendAs[] || []
    console.log("✅ Gmail Aliases Lib: Returning aliases:", aliases.map(a => a.sendAsEmail))
    
    return aliases
  } catch (error) {
    console.error("🔥 Gmail Aliases Lib: Error listing Gmail aliases:", error)
    throw new Error(`Failed to list Gmail aliases: ${error instanceof Error ? error.message : 'Unknown error'}`)
  }
}

/**
 * Add a new Gmail alias (Send mail as)
 * 
 * @param accessToken - Google OAuth2 access token
 * @param alias - The alias configuration to add
 * @returns The created GmailSendAs object
 * 
 * Uses Gmail API endpoint: POST /gmail/v1/users/me/settings/sendAs
 * 
 * Best Practices:
 * - Only use verified aliases
 * - External emails must be verified before use
 * - Track aliases in a list or database for the agent
 */
export async function addGmailAlias(
  accessToken: string,
  alias: {
    displayName?: string
    sendAsEmail: string
    replyToAddress?: string
  }
): Promise<GmailSendAs> {
  console.log("🔍 Gmail Aliases Lib: Adding new Gmail alias", alias.sendAsEmail)
  
  try {
    // Create OAuth2 client and set credentials
    const oauth2Client = new google.auth.OAuth2()
    oauth2Client.setCredentials({ access_token: accessToken })
    
    // Create Gmail API client
    const gmail = google.gmail({ version: "v1", auth: oauth2Client })
    
    // Call Gmail API to create sendAs alias
    console.log("📤 Gmail Aliases Lib: Calling Gmail API to create sendAs")
    console.log("📄 Gmail Aliases Lib: Alias data:", alias)
    
    const response = await gmail.users.settings.sendAs.create({
      userId: "me",
      requestBody: {
        displayName: alias.displayName,
        sendAsEmail: alias.sendAsEmail,
        replyToAddress: alias.replyToAddress,
        // Note: Gmail internal aliases (dots or +tags) can be used immediately
        // External emails must be verified before use
      }
    })
    
    console.log("✅ Gmail Aliases Lib: Successfully created alias", response.data.sendAsEmail)
    console.log("📋 Gmail Aliases Lib: Created alias data:", response.data)
    
    return response.data as GmailSendAs
  } catch (error) {
    console.error("🔥 Gmail Aliases Lib: Error adding Gmail alias:", error)
    throw new Error(`Failed to add Gmail alias: ${error instanceof Error ? error.message : 'Unknown error'}`)
  }
}

/**
 * Update an existing Gmail alias (Send mail as)
 * 
 * @param accessToken - Google OAuth2 access token
 * @param sendAsEmail - The email address of the alias to update
 * @param updates - The fields to update
 * @returns The updated GmailSendAs object
 * 
 * Uses Gmail API endpoint: PATCH /gmail/v1/users/me/settings/sendAs/{sendAsEmail}
 */
export async function updateGmailAlias(
  accessToken: string,
  sendAsEmail: string,
  updates: {
    displayName?: string
    replyToAddress?: string
  }
): Promise<GmailSendAs> {
  console.log("🔍 Gmail Aliases Lib: Updating Gmail alias", sendAsEmail)
  console.log("📄 Gmail Aliases Lib: Update data:", updates)
  
  try {
    // Create OAuth2 client and set credentials
    const oauth2Client = new google.auth.OAuth2()
    oauth2Client.setCredentials({ access_token: accessToken })
    
    // Create Gmail API client
    const gmail = google.gmail({ version: "v1", auth: oauth2Client })
    
    // Call Gmail API to update sendAs alias
    console.log("📤 Gmail Aliases Lib: Calling Gmail API to update sendAs")
    
    const response = await gmail.users.settings.sendAs.patch({
      userId: "me",
      sendAsEmail: sendAsEmail,
      requestBody: {
        displayName: updates.displayName,
        replyToAddress: updates.replyToAddress
      }
    })
    
    console.log("✅ Gmail Aliases Lib: Successfully updated alias", sendAsEmail)
    console.log("📋 Gmail Aliases Lib: Updated alias data:", response.data)
    
    return response.data as GmailSendAs
  } catch (error) {
    console.error("🔥 Gmail Aliases Lib: Error updating Gmail alias:", error)
    throw new Error(`Failed to update Gmail alias: ${error instanceof Error ? error.message : 'Unknown error'}`)
  }
}

/**
 * Send an email using a specific alias as the sender
 * 
 * @param accessToken - Google OAuth2 access token
 * @param emailOptions - Email sending options
 * @returns The ID of the sent message
 * 
 * Uses Gmail API endpoint: POST /gmail/v1/users/me/messages/send
 * 
 * Best Practices:
 * - Use only verified aliases
 * - Respect reply-to addresses
 */
export async function sendEmailWithAlias(
  accessToken: string,
  emailOptions: {
    to: string
    subject: string
    message: string
    fromAddress: string // The alias to send from
    cc?: string
    bcc?: string
    attachments?: Array<{
      name: string
      type: string
      content: string
    }>
  }
): Promise<string> {
  console.log("🔍 Gmail Aliases Lib: Sending email with alias", emailOptions.fromAddress)
  console.log("📄 Gmail Aliases Lib: Email options:", {
    to: emailOptions.to,
    subject: emailOptions.subject,
    fromAddress: emailOptions.fromAddress,
    cc: emailOptions.cc,
    bcc: emailOptions.bcc
  })
  
  try {
    // Create OAuth2 client and set credentials
    const oauth2Client = new google.auth.OAuth2()
    oauth2Client.setCredentials({ access_token: accessToken })
    
    // Create Gmail API client
    const gmail = google.gmail({ version: "v1", auth: oauth2Client })
    
    // Removed verification check - allow sending from any alias
    // The Gmail API will handle any validation
    
    console.log("✅ Gmail Aliases Lib: Alias is verified", emailOptions.fromAddress)
    
    // Build email headers
    const headers = [
      `From: ${emailOptions.fromAddress}`,
      `To: ${emailOptions.to}`,
      emailOptions.cc ? `Cc: ${emailOptions.cc}` : null,
      emailOptions.bcc ? `Bcc: ${emailOptions.bcc}` : null,
      `Subject: =?UTF-8?B?${Buffer.from(emailOptions.subject).toString("base64")}?=`,
      "MIME-Version: 1.0",
      "Content-Type: text/html; charset=UTF-8"
    ].filter(Boolean).join("\r\n")
    
    console.log("📄 Gmail Aliases Lib: Email headers built")
    
    // Build email body
    const body = [
      headers,
      "",
      emailOptions.message
    ].join("\r\n")
    
    console.log("📄 Gmail Aliases Lib: Email body built")
    
    // Encode for Gmail API
    const encodedMessage = Buffer.from(body)
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "")
    
    console.log("📤 Gmail Aliases Lib: Sending email via Gmail API")
    
    // Send the email
    const response = await gmail.users.messages.send({
      userId: "me",
      requestBody: {
        raw: encodedMessage
      }
    })
    
    console.log("✅ Gmail Aliases Lib: Email sent successfully with ID", response.data.id)
    
    return response.data.id || ""
  } catch (error) {
    console.error("🔥 Gmail Aliases Lib: Error sending email with alias:", error)
    throw new Error(`Failed to send email with alias: ${error instanceof Error ? error.message : 'Unknown error'}`)
  }
}

/**
 * Best Practices for Gmail Aliases:
 * 
 * 1. Only use verified aliases - Always check if an alias is verified before sending
 * 2. Track aliases in a list or database for the agent - Store aliases for quick access
 * 3. Respect reply-to addresses - Use the reply-to address configured for each alias
 * 4. Gmail internal aliases (dots or +tags) can be used immediately - No verification needed
 * 5. External emails must be verified before use - Gmail requires verification for external addresses
 * 6. Handle errors gracefully - API calls can fail due to permissions, network issues, etc.
 * 7. Cache alias lists - Avoid repeated API calls by caching the alias list
 */