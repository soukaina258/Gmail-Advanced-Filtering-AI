import { NextApiRequest, NextApiResponse } from 'next'
import { prisma } from "@/lib/prisma"

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { emailId } = req.query
  
  if (typeof emailId !== 'string') {
    return res.status(400).json({ error: 'Invalid email ID' })
  }

  // PUT request to mark email as handled
  if (req.method === 'PUT') {
    try {
      const { reason } = req.body
      
      const updatedEmail = await prisma.email.update({
        where: { id: emailId },
        data: {
          isHandled: true,
          reason,
          handledAt: new Date(),
        },
      })
      
      return res.status(200).json({
        isHandled: updatedEmail.isHandled,
        reason: updatedEmail.reason,
        handledAt: updatedEmail.handledAt?.toISOString(),
      })
    } catch (error) {
      console.error('Error marking email as handled:', error)
      return res.status(500).json({ error: 'Failed to mark email as handled' })
    }
  }
  
  // Method not allowed
  else {
    res.setHeader('Allow', ['PUT'])
    return res.status(405).json({ error: `Method ${req.method} not allowed` })
  }
}