import { NextRequest } from 'next/server'
import { dbPresenceStore } from '@/lib/presence-store-db'

// POST /api/presence/batch - Check presence for multiple emails at once
export async function POST(req: NextRequest) {
  try {
    const { emailIds } = await req.json()

    if (!Array.isArray(emailIds)) {
      return new Response(JSON.stringify({ error: 'emailIds must be an array' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      })
    }

    // Limit to reasonable batch size
    if (emailIds.length > 50) {
      return new Response(JSON.stringify({ error: 'Too many emails in batch (max 50)' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      })
    }

    // Removed verbose logging

    // Check presence for all emails in parallel
    const presencePromises = emailIds.map(async (emailId: string) => {
      try {
        const viewers = await dbPresenceStore.getViewers(emailId)
        return {
          emailId,
          hasViewers: viewers.length > 0,
          viewerCount: viewers.length
        }
      } catch (error) {
        console.error(`❌ Error checking presence for email ${emailId}:`, error)
        return {
          emailId,
          hasViewers: false,
          viewerCount: 0
        }
      }
    })

    const results = await Promise.allSettled(presencePromises)
    
    const presenceData: Record<string, { hasViewers: boolean; viewerCount: number }> = {}
    
    results.forEach((result) => {
      if (result.status === 'fulfilled') {
        const { emailId, hasViewers, viewerCount } = result.value
        presenceData[emailId] = { hasViewers, viewerCount }
      }
    })

    const shouldCleanup = Math.random() < 0.02
    if (shouldCleanup) {
      await dbPresenceStore.cleanup()
    }

    return new Response(JSON.stringify({
      presenceData,
      totalChecked: emailIds.length
    }), {
      headers: { 'Content-Type': 'application/json' }
    })
  } catch (error) {
    console.error('❌ Error in batch presence check:', error)
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    })
  }
}