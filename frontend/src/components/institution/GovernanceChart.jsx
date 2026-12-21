import { contentLang } from './content-lang.js'
import './institution.css'

/**
 * Schéma hiérarchique de la gouvernance (§ 6.1) : listes imbriquées, lisibles
 * sans CSS et par les lecteurs d'écran ; la mise en forme dessine l'organigramme.
 */
export function GovernanceChart({ nodes, pageLocale, labelledBy }) {
  return (
    <ul className="governance-chart" aria-labelledby={labelledBy}>
      {nodes.map((node) => (
        <GovernanceNode key={node.code} node={node} pageLocale={pageLocale} />
      ))}
    </ul>
  )
}

function GovernanceNode({ node, pageLocale }) {
  return (
    <li className="governance-node">
      <div className="governance-node__box" lang={contentLang(node, pageLocale)}>
        <strong>{node.name}</strong>
        {node.role && <span>{node.role}</span>}
      </div>
      {node.children.length > 0 && (
        <ul className="governance-chart__children">
          {node.children.map((child) => (
            <GovernanceNode key={child.code} node={child} pageLocale={pageLocale} />
          ))}
        </ul>
      )}
    </li>
  )
}
