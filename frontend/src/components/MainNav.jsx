import { useEffect, useId, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router'
import { useTranslation } from 'react-i18next'
import { flattenNavigation, navigationHref, normalizePath } from './navigation.js'

/**
 * Rubriques visibles entre 1024 et 1279 px : les suivantes passent dans le
 * menu « Plus » (décision du 22/12/2026, refonte UX/UI étape 2). Au-delà de
 * 1280 px, toutes les rubriques sont visibles et « Plus » est masqué (CSS).
 */
export const VISIBLE_BEFORE_MORE = 5

const MORE_KEY = '__plus'

/** Survol actif seulement en mode ordinateur avec une souris (pas au toucher). */
function hoverEnabled() {
  return typeof window !== 'undefined' && window.matchMedia?.('(min-width: 1024px) and (hover: hover)').matches
}

function isCurrent(locale, route, pathname) {
  const href = navigationHref(locale, route)
  const path = normalizePath(pathname)
  return route === '/' ? path === href : path === href || path.startsWith(`${href}/`)
}

function Label({ item, locale }) {
  return <span lang={item.locale && item.locale !== locale ? item.locale : undefined}>{item.label}</span>
}

function Chevron() {
  return (
    <svg className="nav-chevron" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">
      <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  )
}

function ItemLink({ item, locale }) {
  return (
    <NavLink to={navigationHref(locale, item.route)} end={item.route === '/'}>
      <Label item={item} locale={locale} />
    </NavLink>
  )
}

/**
 * Rubrique à sous-menu (motif « disclosure » : bouton + liste). S'ouvre au
 * clic, au clavier (Entrée, Espace) et, en mode ordinateur, au survol ;
 * Échap la referme et rend le focus au bouton.
 */
function NavGroup({ label, links, locale, open, current, className = '', onHoverEnter, onHoverLeave, onToggle, onClose, toggleRef }) {
  const submenuId = useId()
  const item = useRef(null)

  return (
    <li
      ref={item}
      className={`nav-group ${open ? 'is-open' : ''} ${className}`}
      onPointerEnter={(event) => event.pointerType === 'mouse' && hoverEnabled() && onHoverEnter()}
      onPointerLeave={(event) => event.pointerType === 'mouse' && hoverEnabled() && onHoverLeave()}
      onBlur={(event) => {
        if (open && !item.current?.contains(event.relatedTarget)) onClose()
      }}
    >
      <button
        ref={toggleRef}
        type="button"
        className={`nav-group__toggle${current ? ' is-current' : ''}`}
        aria-expanded={open}
        aria-controls={submenuId}
        onClick={onToggle}
      >
        {label}
        <Chevron />
      </button>
      <ul id={submenuId} className="nav-submenu" hidden={!open}>
        {links.map((link) => (
          <li key={link.route}>
            <ItemLink item={link} locale={locale} />
          </li>
        ))}
      </ul>
    </li>
  )
}

/**
 * Menu principal : bande verte en mode ordinateur (≥ 1024 px, une ligne),
 * accordéon dans le menu mobile. La page courante porte aria-current="page"
 * (NavLink) ; sa rubrique est signalée par le filet rose.
 */
export function MainNav({ items, locale }) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const [openKey, setOpenKey] = useState(null)
  const nav = useRef(null)
  const toggles = useRef(new Map())
  // Sous-menu ouvert par le survol (et non épinglé par un clic).
  const hoverKey = useRef(null)
  // Appui en cours dans le menu : la perte de focus qu'il provoque ne referme
  // pas le sous-menu ouvert. Sinon, au toucher d'une autre rubrique, la liste
  // se replie avant le clic, le bouton visé remonte et le clic le manque
  // (recette ANO-01). Le clic qui suit fait le changement de rubrique.
  // Au toucher, le focus ne bouge qu'après pointerup (événements souris
  // émulés) : l'appui prend fin au clic, ou au plus tard après une seconde.
  const pressing = useRef(false)
  const pressTimer = useRef(null)
  const endPress = () => {
    pressing.current = false
    clearTimeout(pressTimer.current)
  }
  useEffect(() => {
    const onEnd = () => setTimeout(endPress, 0)
    document.addEventListener('click', onEnd, true)
    document.addEventListener('pointercancel', onEnd, true)
    return () => {
      document.removeEventListener('click', onEnd, true)
      document.removeEventListener('pointercancel', onEnd, true)
      clearTimeout(pressTimer.current)
    }
  }, [])

  // Sous-menu refermé à chaque changement de page.
  const [lastPath, setLastPath] = useState(pathname)
  if (pathname !== lastPath) {
    setLastPath(pathname)
    setOpenKey(null)
  }

  // Échap referme le sous-menu ouvert (focus rendu au bouton) ; un clic
  // ailleurs le referme aussi.
  useEffect(() => {
    if (openKey === null) return undefined
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      toggles.current.get(openKey)?.focus()
      hoverKey.current = null
      setOpenKey(null)
    }
    const onPointer = (event) => {
      if (nav.current?.contains(event.target)) return
      hoverKey.current = null
      setOpenKey(null)
    }
    document.addEventListener('keydown', onKey, true)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [openKey])

  const close = (key) => {
    if (hoverKey.current === key) hoverKey.current = null
    setOpenKey((current) => (current === key ? null : current))
  }

  const groupProps = (key) => ({
    open: openKey === key,
    onHoverEnter: () => {
      if (openKey === key) return
      hoverKey.current = key
      setOpenKey(key)
    },
    onHoverLeave: () => {
      if (hoverKey.current === key) close(key)
    },
    // Le clic qui suit l'ouverture au survol épingle le sous-menu au lieu de
    // le refermer ; sinon il l'ouvre ou le referme.
    onToggle: () => {
      if (openKey === key && hoverKey.current === key) {
        hoverKey.current = null
        return
      }
      hoverKey.current = null
      setOpenKey(openKey === key ? null : key)
    },
    onClose: () => {
      if (!pressing.current) close(key)
    },
    toggleRef: (element) => {
      if (element) toggles.current.set(key, element)
      else toggles.current.delete(key)
    },
  })

  const overflow = items.slice(VISIBLE_BEFORE_MORE)
  const moreLinks = flattenNavigation(overflow)

  return (
    <nav
      ref={nav}
      className="main-nav"
      aria-label={t('header.mainNav')}
      onPointerDown={() => {
        pressing.current = true
        clearTimeout(pressTimer.current)
        pressTimer.current = setTimeout(endPress, 1000)
      }}
    >
      <ul>
        {items.map((item, index) => {
          const className = index >= VISIBLE_BEFORE_MORE ? 'nav-overflow' : ''
          const key = item.route ?? `groupe-${index}`
          const links = flattenNavigation(item.children ?? [])
          if (links.length === 0) {
            return item.route ? (
              <li key={key} className={className}>
                <ItemLink item={item} locale={locale} />
              </li>
            ) : null
          }
          // Une rubrique avec page propre la garde en tête de son sous-menu.
          const groupLinks = item.route ? [item, ...links] : links
          return (
            <NavGroup
              key={key}
              label={<Label item={item} locale={locale} />}
              links={groupLinks}
              locale={locale}
              current={groupLinks.some((link) => isCurrent(locale, link.route, pathname))}
              className={className}
              {...groupProps(key)}
            />
          )
        })}
        {moreLinks.length > 0 && (
          <NavGroup
            label={t('header.more')}
            links={moreLinks}
            locale={locale}
            current={moreLinks.some((link) => isCurrent(locale, link.route, pathname))}
            className="nav-more"
            {...groupProps(MORE_KEY)}
          />
        )}
      </ul>
    </nav>
  )
}
