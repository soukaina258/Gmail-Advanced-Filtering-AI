#!/usr/bin/env node

/**
 * Script to fix Gmail message IDs in the database
 * This script identifies emails where gmailMessageId is set to the database ID
 * instead of the actual Gmail message ID and corrects them.
 */

const { PrismaClient } = require('@prisma/client')

const prisma = new PrismaClient()

async function fixGmailMessageIds() {
  try {
    console.log('🔧 Fixing Gmail Message IDs in Database')
    console.log('======================================')

    // Find emails where gmailMessageId looks like a database ID
    const problematicEmails = await prisma.email.findMany({
      where: {
        gmailMessageId: {
          not: null
        },
        OR: [
          { gmailMessageId: { contains: '-' } }, // Database IDs often contain hyphens
          { gmailMessageId: { startsWith: 'cm' } }, // CUID format
          { gmailMessageId: { startsWith: 'cl' } }, // Another CUID format
        ]
      },
      select: {
        id: true,
        gmailMessageId: true,
        subject: true,
        sender: true,
        userEmail: true
      },
      take: 50 // Process in batches
    })

    console.log(`🔍 Found ${problematicEmails.length} emails with potentially incorrect Gmail message IDs`)

    if (problematicEmails.length === 0) {
      console.log('✅ No problematic Gmail message IDs found!')
      return
    }

    console.log('\n📋 Problematic emails:')
    problematicEmails.forEach((email, index) => {
      console.log(`${index + 1}. ${email.id} -> gmailMessageId: "${email.gmailMessageId}"`)
      console.log(`   Subject: ${email.subject}`)
      console.log(`   Sender: ${email.sender}`)
    })

    // For emails where gmailMessageId equals the database ID, set gmailMessageId to the ID
    // This assumes that the email ID is actually the Gmail message ID
    const emailsToFix = problematicEmails.filter(email => 
      email.gmailMessageId === email.id || 
      email.gmailMessageId?.includes('-') ||
      email.gmailMessageId?.startsWith('cm') ||
      email.gmailMessageId?.startsWith('cl')
    )

    if (emailsToFix.length > 0) {
      console.log(`\n🔧 Fixing ${emailsToFix.length} emails...`)
      
      // Option 1: Set gmailMessageId to the email ID (assuming email ID is the Gmail message ID)
      for (const email of emailsToFix) {
        try {
          await prisma.email.update({
            where: { id: email.id },
            data: { 
              gmailMessageId: email.id // Use the email ID as Gmail message ID
            }
          })
          console.log(`✅ Fixed ${email.id}: gmailMessageId set to ${email.id}`)
        } catch (error) {
          console.error(`❌ Failed to fix ${email.id}:`, error.message)
        }
      }
    }

    // Alternative option: Set gmailMessageId to null for problematic emails
    // This would prevent Gmail sync for these emails but avoid errors
    console.log(`\n💡 Alternative: Set gmailMessageId to null for problematic emails?`)
    console.log(`   This would disable Gmail sync for these emails but prevent errors.`)
    console.log(`   Run with --set-null flag to do this instead.`)

  } catch (error) {
    console.error('❌ Error fixing Gmail message IDs:', error)
  } finally {
    await prisma.$disconnect()
  }
}

async function setProblematicIdsToNull() {
  try {
    console.log('🔧 Setting problematic Gmail message IDs to null')
    console.log('===============================================')

    const result = await prisma.email.updateMany({
      where: {
        gmailMessageId: {
          not: null
        },
        OR: [
          { gmailMessageId: { contains: '-' } },
          { gmailMessageId: { startsWith: 'cm' } },
          { gmailMessageId: { startsWith: 'cl' } },
        ]
      },
      data: {
        gmailMessageId: null
      }
    })

    console.log(`✅ Set ${result.count} Gmail message IDs to null`)
    console.log('   These emails will not sync with Gmail but will work in the app.')

  } catch (error) {
    console.error('❌ Error setting Gmail message IDs to null:', error)
  } finally {
    await prisma.$disconnect()
  }
}

async function main() {
  const setNull = process.argv.includes('--set-null')
  
  if (setNull) {
    await setProblematicIdsToNull()
  } else {
    await fixGmailMessageIds()
  }
}

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason)
  process.exit(1)
})

main().catch(console.error)
