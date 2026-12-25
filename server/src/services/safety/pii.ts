/**
 * @file Masks personal data before any text is sent to the LLM.
 *
 * Connected to: called by `understanding/HybridInterpreter`. Messages that look
 * like addresses never reach the LLM at all (the parser handles them), so this
 * is the second layer.
 */

/** Replaces phone numbers, pincodes, house numbers and known names with placeholders. */
export function maskPii(text: string, names: string[] = []): string {
  let masked = text
    .replace(/(\+?91[\s-]?)?\d{5}[\s-]?\d{5}/g, "<PHONE>")
    .replace(/[\w.+-]+@[\w-]+\.\w+/g, "<EMAIL>")
    .replace(/\b\d{5,7}\b/g, "<PINCODE>")
    .replace(/\b(flat|house|plot|door|h\.?\s?no\.?|block|sector|lane|street)\s*#?\s*[\w\/-]*\d[\w\/-]*/gi, "<ADDRESS>");
  for (const name of names.flatMap((full) => full.split(" ")).filter((part) => part.length > 2)) {
    masked = masked.replace(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "<NAME>");
  }
  return masked;
}
