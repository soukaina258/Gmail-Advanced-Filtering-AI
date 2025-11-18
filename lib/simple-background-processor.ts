// Simple, robust background email processor
// No complex logic, just direct Gemini categorization in batches of 20

import { prisma } from "@/lib/prisma"
import { geminiClient } from "@/lib/gemini-client"

export class SimpleBackgroundProcessor {
  private batchSize = 20; // Process 20 emails per Gemini batch request

  /**
   * Process all "Autre" emails for a user after adding a new category
   */
  async processAutreEmails(userEmail: string): Promise<{ processed: number; total: number }> {
    console.log(`🚀 SIMPLE: Starting processing for user ${userEmail}`);

    // Get "Autre" category
    const autreCategory = await prisma.category.findFirst({
      where: { userEmail, name: "Autre" }
    });

    if (!autreCategory) {
      console.log(`❌ SIMPLE: No "Autre" category found for user ${userEmail}`);
      return { processed: 0, total: 0 };
    }

    // Get all categories for this user
    const categories = await prisma.category.findMany({
      where: { userEmail },
      select: { name: true, description: true }
    });

    console.log(`📋 SIMPLE: Found ${categories.length} categories for user ${userEmail}`);

    // Get last 7 days of "Autre" emails
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const autreEmails = await prisma.email.findMany({
      where: {
        userEmail,
        categoryId: autreCategory.id,
        trash: false,
        date: { gte: sevenDaysAgo }
      },
      select: {
        id: true,
        subject: true,
        sender: true,
        body: true
      },
      orderBy: { date: 'desc' }
    });

    console.log(`📧 SIMPLE: Found ${autreEmails.length} "Autre" emails to process`);

    if (autreEmails.length === 0) {
      return { processed: 0, total: 0 };
    }

    let totalProcessed = 0;

    // Process emails in batches of 20
    for (let i = 0; i < autreEmails.length; i += this.batchSize) {
      const batch = autreEmails.slice(i, i + this.batchSize);
      console.log(`🔄 SIMPLE: Processing batch ${Math.floor(i / this.batchSize) + 1} with ${batch.length} emails`);

      // Create Gemini requests for this batch
      const geminiRequests = batch.map((email, index) => ({
        id: `batch_${i}_${index}_${email.id}`,
        type: 'email_categorization' as const,
        payload: {
          email: {
            id: email.id,
            subject: email.subject,
            sender: email.sender,
            body: email.body || ''
          },
          userEmail,
          categories
        }
      }));

      try {
        // Send batch to Gemini
        const results = await geminiClient.sendBatchRequests(geminiRequests);
        console.log(`📥 SIMPLE: Received ${results.length} results from Gemini`);

        // Update emails with results
        for (let j = 0; j < results.length; j++) {
          const result = results[j];
          const email = batch[j];

          if (!result.error && result.result) {
            // Find category by name (case-insensitive)
            const category = await prisma.category.findFirst({
              where: {
                name: { equals: result.result, mode: "insensitive" },
                userEmail
              }
            });

            if (category) {
              await prisma.email.update({
                where: { id: email.id },
                data: { categoryId: category.id }
              });
              totalProcessed++;
              console.log(`✅ SIMPLE: Email ${email.id} categorized as "${result.result}"`);
            } else {
              console.log(`⚠️ SIMPLE: Category "${result.result}" not found for email ${email.id}, keeping as "Autre"`);
            }
          } else {
            console.log(`❌ SIMPLE: Error processing email ${email.id}:`, result.error);
          }
        }

        // Small delay between batches to avoid rate limits
        if (i + this.batchSize < autreEmails.length) {
          await new Promise(resolve => setTimeout(resolve, 2000));
        }

      } catch (error) {
        console.error(`❌ SIMPLE: Error processing batch ${Math.floor(i / this.batchSize) + 1}:`, error);
      }
    }

    console.log(`✅ SIMPLE: Completed processing ${totalProcessed}/${autreEmails.length} emails`);
    return { processed: totalProcessed, total: autreEmails.length };
  }

  /**
   * Process first 5 emails immediately for instant feedback
   */
  async processFirst5Emails(userEmail: string): Promise<{ processed: number; total: number }> {
    console.log(`⚡ SIMPLE: Processing first 5 emails immediately for user ${userEmail}`);

    // Get "Autre" category
    const autreCategory = await prisma.category.findFirst({
      where: { userEmail, name: "Autre" }
    });

    if (!autreCategory) {
      return { processed: 0, total: 0 };
    }

    // Get all categories for this user
    const categories = await prisma.category.findMany({
      where: { userEmail },
      select: { name: true, description: true }
    });

    // Get last 7 days of "Autre" emails (first 5)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const first5Emails = await prisma.email.findMany({
      where: {
        userEmail,
        categoryId: autreCategory.id,
        trash: false,
        date: { gte: sevenDaysAgo }
      },
      select: {
        id: true,
        subject: true,
        sender: true,
        body: true
      },
      orderBy: { date: 'desc' },
      take: 5
    });

    if (first5Emails.length === 0) {
      return { processed: 0, total: 0 };
    }

    // Create Gemini requests
    const geminiRequests = first5Emails.map((email, index) => ({
      id: `immediate_${email.id}_${index}`,
      type: 'email_categorization' as const,
      payload: {
        email: {
          id: email.id,
          subject: email.subject,
          sender: email.sender,
          body: email.body || ''
        },
        userEmail,
        categories
      }
    }));

    try {
      // Send to Gemini
      const results = await geminiClient.sendBatchRequests(geminiRequests);
      let processed = 0;

      // Update emails with results
      for (let i = 0; i < results.length; i++) {
        const result = results[i];
        const email = first5Emails[i];

        if (!result.error && result.result) {
          // Find category by name (case-insensitive)
          const category = await prisma.category.findFirst({
            where: {
              name: { equals: result.result, mode: "insensitive" },
              userEmail
            }
          });

          if (category) {
            await prisma.email.update({
              where: { id: email.id },
              data: { categoryId: category.id }
            });
            processed++;
            console.log(`✅ IMMEDIATE: Email ${email.id} categorized as "${result.result}"`);
          }
        }
      }

      console.log(`⚡ SIMPLE: Processed ${processed}/${first5Emails.length} emails immediately`);
      return { processed, total: first5Emails.length };

    } catch (error) {
      console.error(`❌ SIMPLE: Error in immediate processing:`, error);
      return { processed: 0, total: first5Emails.length };
    }
  }
}

// Export helper functions
export async function processAutreEmailsInBackground(userEmail: string) {
  const processor = new SimpleBackgroundProcessor();
  return await processor.processAutreEmails(userEmail);
}

export async function processFirst5EmailsImmediately(userEmail: string) {
  const processor = new SimpleBackgroundProcessor();
  return await processor.processFirst5Emails(userEmail);
}