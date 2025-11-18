#!/usr/bin/env node

/**
 * Debug script to check email IDs and Gmail message IDs in the database
 * Usage: node scripts/debug-email-ids.js [emailId]
 */

const { PrismaClient } = require('@prisma/client')

const prisma = new PrismaClient()

async function debugEmailIds(specificEmailId = null) {
  try {
    console.log('🔍 Debugging Email IDs and Gmail Message IDs')
    console.log('==============================================')

    let whereClause = {}
    if (specificEmailId) {
      whereClause = { id: specificEmailId }
      console.log(`🎯 Checking specific email: ${specificEmailId}`)
    } else {
      console.log('📋 Checking recent emails...')
    }

    const emails = await prisma.email.findMany({
      where: whereClause,
      select: {
        id: true,
        gmailMessageId: true,
        subject: true,
        sender: true,
        userEmail: true,
        read: true,
        createdAt: true
      },
      orderBy: { createdAt: 'desc' },
      take: specificEmailId ? 1 : 10
    })

    if (emails.length === 0) {
      console.log('❌ No emails found')
      return
    }

    console.log(`\n📧 Found ${emails.length} email(s):`)
    console.log('=====================================')

    emails.forEach((email, index) => {
      console.log(`\n${index + 1}. Email ID: ${email.id}`)
      console.log(`   Gmail Message ID: ${email.gmailMessageId || 'NULL'}`)
      console.log(`   Subject: ${email.subject}`)
      console.log(`   Sender: ${email.sender}`)
      console.log(`   User Email: ${email.userEmail}`)
      console.log(`   Read: ${email.read}`)
      console.log(`   Created: ${email.createdAt}`)
      
      // Check if Gmail message ID looks valid
      if (email.gmailMessageId) {
        const isValidFormat = email.gmailMessageId.length > 10 && /^[a-zA-Z0-9]+$/.test(email.gmailMessageId)
        console.log(`   Gmail ID Valid: ${isValidFormat ? '✅' : '❌'} (length: ${email.gmailMessageId.length})`)
        
        if (!isValidFormat) {
          console.log(`   ⚠️  Gmail ID appears invalid: "${email.gmailMessageId}"`)
        }
      } else {
        console.log(`   ⚠️  No Gmail message ID stored`)
      }
    })

    // Check for emails with missing or invalid Gmail message IDs
    const emailsWithoutGmailId = await prisma.email.count({
      where: {
        gmailMessageId: null
      }
    })

    const emailsWithShortGmailId = await prisma.email.count({
      where: {
        gmailMessageId: {
          not: null
        },
        AND: {
          OR: [
            { gmailMessageId: { contains: '-' } }, // Database IDs often contain hyphens
            { gmailMessageId: { startsWith: 'cm' } }, // CUID format
          ]
        }
      }
    })

    console.log(`\n📊 Database Statistics:`)
    console.log(`========================`)
    console.log(`📧 Total emails: ${await prisma.email.count()}`)
    console.log(`❌ Emails without Gmail ID: ${emailsWithoutGmailId}`)
    console.log(`⚠️  Emails with suspicious Gmail ID: ${emailsWithShortGmailId}`)

    if (emailsWithoutGmailId > 0 || emailsWithShortGmailId > 0) {
      console.log(`\n💡 Recommendation:`)
      console.log(`   Some emails may not have valid Gmail message IDs.`)
      console.log(`   This can happen if emails were created manually or through`)
      console.log(`   a different process that didn't set the Gmail message ID properly.`)
      console.log(`   \n   To fix this, you may need to:`)
      console.log(`   1. Re-fetch these emails from Gmail API`)
      console.log(`   2. Update the gmailMessageId field with the correct values`)
      console.log(`   3. Or skip Gmail sync for emails without valid Gmail IDs`)
    }

  } catch (error) {
    console.error('❌ Error debugging email IDs:', error)
  } finally {
    await prisma.$disconnect()
  }
}

async function main() {
  const emailId = process.argv[2]
  await debugEmailIds(emailId)
}

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason)
  process.exit(1)
})

main().catch(console.error)
