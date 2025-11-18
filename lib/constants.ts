import type { EmailStatusType } from "./email-status"

// Email status definitions
export const EMAIL_STATUSES: Record<
  EmailStatusType,
  {
    label: string
    color: string
    bgColor: string
    borderColor: string
    icon: string
  }
> = {
  "à traiter": {
    label: "À traiter",
    color: "text-blue-400",
    bgColor: "bg-blue-900/20",
    borderColor: "border-blue-700",
    icon: "bg-blue-500",
  },
  "en attente client": {
    label: "En attente client",
    color: "text-orange-400",
    bgColor: "bg-orange-900/20",
    borderColor: "border-orange-700",
    icon: "bg-orange-500",
  },
  terminé: {
    label: "Terminé",
    color: "text-emerald-400",
    bgColor: "bg-emerald-900/20",
    borderColor: "border-emerald-700",
    icon: "bg-emerald-500",
  },
}

// Category colors mapping
export const CATEGORY_COLORS: Record<string, { color: string; bg: string; border: string }> = {
  Urgent: { color: "text-red-400", bg: "bg-red-900/20", border: "border-red-500" },
  Remboursement: { color: "text-orange-400", bg: "bg-orange-900/20", border: "border-orange-500" },
  Suivi: { color: "text-blue-400", bg: "bg-blue-900/20", border: "border-blue-500" },
  Résiliation: { color: "text-purple-400", bg: "bg-purple-900/20", border: "border-purple-500" },
  Support: { color: "text-emerald-400", bg: "bg-emerald-900/20", border: "border-emerald-500" },
  Facture: { color: "text-cyan-400", bg: "bg-cyan-900/20", border: "border-cyan-500" },
  Newsletter: { color: "text-amber-400", bg: "bg-amber-900/20", border: "border-amber-500" },
  Personnel: { color: "text-indigo-400", bg: "bg-indigo-900/20", border: "border-indigo-500" },
  Autre: { color: "text-gray-400", bg: "bg-gray-900/20", border: "border-gray-500" },
}

// Get category styling or default to "Autre" if not found
export function getCategoryStyle(category: string) {
  const normalizedCategory = category.trim()
  return CATEGORY_COLORS[normalizedCategory] || CATEGORY_COLORS.Autre
}

// AI reply templates by category
export const AI_REPLY_TEMPLATES: Record<string, string[]> = {
  General: [
    "Merci pour votre message. Je vais examiner votre demande et vous répondre dans les plus brefs délais.",
    "J'ai bien reçu votre email et je vous remercie pour votre patience. Je traite actuellement votre demande.",
    "Bonjour, merci de m'avoir contacté. Je vais prendre en compte votre demande et revenir vers vous rapidement.",
  ],
  Remboursement: [
    "J'ai bien reçu votre demande de remboursement. Je vais vérifier les détails et procéder au remboursement dans un délai de 5 à 7 jours ouvrés.",
    "Concernant votre demande de remboursement, pourriez-vous me communiquer votre numéro de commande et la date d'achat afin que je puisse traiter votre demande plus rapidement?",
    "Votre demande de remboursement a été prise en compte. Le montant sera crédité sur votre compte bancaire d'origine dans les prochains jours.",
  ],
  Suivi: [
    "J'ai vérifié le statut de votre commande. Votre colis est actuellement en transit et devrait être livré d'ici [DATE].",
    "Concernant le suivi de votre commande, je peux confirmer que celle-ci a été expédiée. Vous recevrez un email avec le numéro de suivi dans les prochaines heures.",
    "Suite à votre demande de suivi, je vous informe que votre commande est en cours de préparation et sera expédiée demain.",
  ],
  Résiliation: [
    "J'ai bien reçu votre demande de résiliation. Celle-ci sera effective à la fin de votre période d'engagement, soit le [DATE].",
    "Votre demande de résiliation a été prise en compte. Un email de confirmation vous sera envoyé dans les 48 heures.",
    "Pour procéder à la résiliation de votre contrat, pourriez-vous me confirmer votre numéro client ainsi que la date de début de votre abonnement?",
  ],
  Support: [
    "Merci d'avoir contacté notre service support. Pour résoudre votre problème, pourriez-vous me fournir plus de détails sur l'erreur rencontrée?",
    "J'ai bien noté votre problème technique. Notre équipe travaille actuellement sur une solution et reviendra vers vous dès que possible.",
    "Suite à votre demande d'assistance, je vous propose de programmer un appel avec l'un de nos techniciens. Quelles seraient vos disponibilités?",
  ],
  Facture: [
    "Votre facture a bien été émise et vous sera envoyée par email dans les prochaines 24 heures.",
    "J'ai vérifié votre compte et je confirme que votre paiement a bien été reçu. Votre facture est disponible dans votre espace client.",
    "Concernant votre demande de facture, pourriez-vous me préciser la période concernée afin que je puisse vous envoyer le document correct?",
  ],
  Urgent: [
    "J'ai pris connaissance de l'urgence de votre situation. Je traite votre demande en priorité et vous recontacte dans l'heure.",
    "Votre demande urgente a été transmise à notre service spécialisé qui prendra contact avec vous dans les plus brefs délais.",
    "Compte tenu de l'urgence de votre situation, je vous propose un rendez-vous téléphonique immédiat. Êtes-vous disponible maintenant?",
  ],
  Newsletter: [
    "Votre désinscription à notre newsletter a bien été prise en compte. Vous ne recevrez plus de communications de notre part.",
    "J'ai bien noté votre demande concernant notre newsletter. Vos préférences ont été mises à jour selon vos instructions.",
    "Merci pour votre intérêt pour notre newsletter. Je confirme que votre adresse email a été ajoutée à notre liste de diffusion.",
  ],
  Personnel: [
    "Merci pour votre message personnel. J'ai bien pris note de votre demande et je vous réponds dès que possible.",
    "J'ai bien reçu votre message et je vous en remercie. Je vais transmettre ces informations à la personne concernée.",
    "Votre invitation a bien été reçue. Je vous confirme ma participation à l'événement mentionné.",
  ],
}

// Get templates for a category, fallback to General if none exist
export function getTemplatesForCategory(category: string): string[] {
  const normalizedCategory = category.trim()
  return AI_REPLY_TEMPLATES[normalizedCategory] || AI_REPLY_TEMPLATES.General
}

// Time formatting utilities
export function formatTimeAgo(dateString: string): string {
  const date = new Date(dateString)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()

  // Convert to minutes, hours, days
  const diffMinutes = Math.floor(diffMs / (1000 * 60))
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))

  if (diffMinutes < 60) {
    return `${diffMinutes}min ago`
  } else if (diffHours < 24) {
    return `${diffHours}h ago`
  } else {
    return `${diffDays}d ago`
  }
}

export function getWaitingTime(dateString: string): string {
  const date = new Date(dateString)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()

  // Convert to minutes, hours, days
  const diffMinutes = Math.floor(diffMs / (1000 * 60))
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))

  if (diffMinutes < 60) {
    return `Waiting ${diffMinutes}min`
  } else if (diffHours < 24) {
    return `Waiting ${diffHours}h`
  } else {
    return `Waiting ${diffDays}d`
  }
}

export function getUrgencyColor(dateString: string): string {
  const date = new Date(dateString)
  const now = new Date()
  const diffHours = (now.getTime() - date.getTime()) / (1000 * 60 * 60)

  // Color scale from green to yellow to red based on age
  if (diffHours < 4) {
    return "bg-green-500" // Fresh emails (< 4 hours)
  } else if (diffHours < 24) {
    return "bg-yellow-500" // Medium age (4-24 hours)
  } else {
    return "bg-red-500" // Old emails (> 24 hours)
  }
}
