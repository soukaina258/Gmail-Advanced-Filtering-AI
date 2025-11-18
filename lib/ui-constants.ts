import type { EmailCategory } from "./types"

// Category colors mapping
export const CATEGORY_COLORS: Record<string, { color: string; bg: string; border: string }> = {
  Urgent: { color: "text-red-700", bg: "bg-red-50", border: "border-red-500" },
  Remboursement: { color: "text-orange-700", bg: "bg-orange-50", border: "border-orange-500" },
  Suivi: { color: "text-blue-700", bg: "bg-blue-50", border: "border-blue-500" },
  Résiliation: { color: "text-purple-700", bg: "bg-purple-50", border: "border-purple-500" },
  Support: { color: "text-emerald-700", bg: "bg-emerald-50", border: "border-emerald-500" },
  Facture: { color: "text-cyan-700", bg: "bg-cyan-50", border: "border-cyan-500" },
  Newsletter: { color: "text-amber-700", bg: "bg-amber-50", border: "border-amber-500" },
  Personnel: { color: "text-indigo-700", bg: "bg-indigo-50", border: "border-indigo-500" },
  Autre: { color: "text-gray-700", bg: "bg-gray-50", border: "border-gray-500" },
}

// Get category styling or default to "Autre" if not found
export function getCategoryStyle(category: EmailCategory | string) {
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
  Urgence: [
    "J'ai pris connaissance de l'urgence de votre situation. Je traite votre demande en priorité et vous recontacte dans l'heure.",
    "Votre demande urgente a été transmise à notre service spécialisé qui prendra contact avec vous dans les plus brefs délais.",
    "Compte tenu de l'urgence de votre situation, je vous propose un rendez-vous téléphonique immédiat. Êtes-vous disponible maintenant?",
  ],
}

// Get templates for a category, fallback to General if none exist
export function getTemplatesForCategory(category: string): string[] {
  const normalizedCategory = category.trim()
  return AI_REPLY_TEMPLATES[normalizedCategory] || AI_REPLY_TEMPLATES.General
}
