import { google } from "googleapis"
import { NextResponse } from "next/server"

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)

  const accessToken = searchParams.get("accessToken")
  const messageId = searchParams.get("messageId")
  const attachmentId = searchParams.get("attachmentId")
  const filename = searchParams.get("filename") || "attachment"

  if (!accessToken || !messageId || !attachmentId) {
    return new NextResponse("Missing required parameters", { status: 400 })
  }

  try {
    // Authenticate with Gmail API
    const auth = new google.auth.OAuth2()
    auth.setCredentials({ access_token: accessToken })

    const gmail = google.gmail({ version: "v1", auth })

    // Fetch the attachment
    const attachmentRes = await gmail.users.messages.attachments.get({
      userId: "me",
      messageId,
      id: attachmentId,
    })

    const fileData = attachmentRes.data.data
    if (!fileData) {
      return new NextResponse("No attachment data found", { status: 404 })
    }

    // ✅ Properly decode the base64url data from Gmail
    const base64Data = fileData.replace(/-/g, "+").replace(/_/g, "/")
    const fileBuffer = Buffer.from(base64Data, "base64")

    // Guess content-type by filename extension
    let contentType = "application/octet-stream"
    const lowerFilename = filename.toLowerCase()
    if (lowerFilename.endsWith(".pdf")) contentType = "application/pdf"
    else if (lowerFilename.endsWith(".png")) contentType = "image/png"
    else if (lowerFilename.endsWith(".jpg") || lowerFilename.endsWith(".jpeg")) contentType = "image/jpeg"
    else if (lowerFilename.endsWith(".csv")) contentType = "text/csv"
    else if (lowerFilename.endsWith(".txt")) contentType = "text/plain"

    // ✅ Properly encode the filename for Content-Disposition header
    const encodedFilename = encodeURIComponent(filename)
      .replace(/['()]/g, escape)
      .replace(/\*/g, "%2A")
      .replace(/%(?:7C|60|5E)/g, unescape)

    return new Response(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${encodedFilename}"`,
        "Cache-Control": "no-cache",
      },
    })
  } catch (error) {
    console.error("❌ Failed to download attachment:", error)
    return new NextResponse("Failed to download attachment", { status: 500 })
  }
}
