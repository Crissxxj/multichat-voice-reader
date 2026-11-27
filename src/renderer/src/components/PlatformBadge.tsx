import type { Platform } from '@shared/types'

export const platformLabels: Record<Platform, string> = {
  kick: 'Kick',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  twitch: 'Twitch'
}

interface PlatformBadgeProps {
  platform: Platform
  showLabel?: boolean
  compact?: boolean
}

export function PlatformBadge({
  platform,
  showLabel = true,
  compact = false
}: PlatformBadgeProps): React.JSX.Element {
  const label = platformLabels[platform]
  return (
    <span
      aria-label={label}
      className={`platform-badge platform-badge-${platform}${compact ? ' platform-badge-compact' : ''}`}
      role="img"
      title={label}
    >
      {platform === 'kick' ? (
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path d="M3 2h6v7l6-7h7l-8 9 8 11h-7l-6-8v8H3Z" fill="currentColor" />
        </svg>
      ) : null}
      {platform === 'tiktok' ? (
        <svg aria-hidden="true" className="tiktok-mark" viewBox="0 0 24 24">
          <path className="tiktok-shadow tiktok-shadow-cyan" d="M14 2h4c.3 2.5 1.8 4.1 4 4.5V11c-1.6 0-3-.5-4-1.4v5.1a6 6 0 1 1-5.2-5.9v4.2a2.2 2.2 0 1 0 1.2 2Z" />
          <path className="tiktok-shadow tiktok-shadow-pink" d="M14 2h4c.3 2.5 1.8 4.1 4 4.5V11c-1.6 0-3-.5-4-1.4v5.1a6 6 0 1 1-5.2-5.9v4.2a2.2 2.2 0 1 0 1.2 2Z" />
          <path className="tiktok-note" d="M14 2h4c.3 2.5 1.8 4.1 4 4.5V11c-1.6 0-3-.5-4-1.4v5.1a6 6 0 1 1-5.2-5.9v4.2a2.2 2.2 0 1 0 1.2 2Z" />
        </svg>
      ) : null}
      {platform !== 'kick' && platform !== 'tiktok' ? (
        <span aria-hidden="true" className="platform-badge-initial">{label.slice(0, 1)}</span>
      ) : null}
      {showLabel ? <span className="platform-badge-label">{label}</span> : null}
    </span>
  )
}
