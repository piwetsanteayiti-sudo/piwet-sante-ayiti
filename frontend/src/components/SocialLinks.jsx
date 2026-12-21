import { useTranslation } from 'react-i18next'

const NETWORK_NAMES = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  x: 'X',
  tiktok: 'TikTok',
  linkedin: 'LinkedIn',
}

/** Pastille avec l'initiale du réseau (icônes officielles à fournir par le design). */
function NetworkIcon({ network }) {
  const letter = { facebook: 'f', instagram: 'ig', x: 'X', tiktok: 'tt', linkedin: 'in' }[network]
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="11" fill="currentColor" />
      <text
        x="12"
        y="16"
        textAnchor="middle"
        fontSize={letter.length > 1 ? 9 : 12}
        fontWeight="700"
        fontFamily="system-ui, sans-serif"
        fill="#ffffff"
      >
        {letter}
      </text>
    </svg>
  )
}

/**
 * Liens vers les réseaux sociaux. Seuls les liens visibles et en https,
 * renvoyés par l'API, sont affichés (CLAUDE.md règle 5) : aujourd'hui aucun,
 * les URL étant à fournir (§ 22).
 */
export function SocialLinks({ links, className = '' }) {
  const { t } = useTranslation()
  const safeLinks = (links ?? []).filter(
    (link) => NETWORK_NAMES[link.network] && /^https:\/\/[^\s]+$/.test(link.url),
  )
  if (safeLinks.length === 0) return null

  return (
    <ul className={`social-links ${className}`} aria-label={t('header.social')}>
      {safeLinks.map((link) => (
        <li key={link.network}>
          <a href={link.url} target="_blank" rel="noopener noreferrer">
            <NetworkIcon network={link.network} />
            <span className="visually-hidden">{NETWORK_NAMES[link.network]}</span>
          </a>
        </li>
      ))}
    </ul>
  )
}
