/** { res, usedLng } : texte traduit et langue réellement utilisée (repli inclus). */
export function translateWithDetails(t, key, values = {}) {
  const details = t(key, { ...values, returnDetails: true })
  return { res: details.res, usedLng: details.usedLng }
}
