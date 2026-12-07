const UNITS = ['B', 'kB', 'MB', 'GB', 'TB']

// 1000-based. kB/MB: one decimal below 100, none above. GB/TB: always two.
function scale(value: number, startUnit: number): string {
    let unit = startUnit
    let v = value / 1000 ** startUnit
    while (v >= 1000 && unit < UNITS.length - 1) {
        v /= 1000
        unit++
    }
    if (unit === 0) return `${Math.round(v)} ${UNITS[0]}`
    if (v === 0) return `0 ${UNITS[unit]}`
    if (unit >= 3) return `${v.toFixed(2)} ${UNITS[unit]}`
    return `${v < 100 ? v.toFixed(1) : Math.round(v)} ${UNITS[unit]}`
}

export function formatBytes(bytes: number): string {
    return scale(bytes, 0)
}

export function formatSpeed(bytesPerSecond: number): string {
    return `${scale(bytesPerSecond, 1)}/s`
}

export function formatEta(seconds: number): string {
    if (seconds === -2) return '∞'
    if (seconds < 0) return ''
    const s = Math.floor(seconds)
    if (s < 60) return `${s}s`
    if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`
    if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
    return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`
}

export function formatDate(unixSeconds: number, h24: boolean): string {
    if (unixSeconds <= 0) return ''
    return new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
        hour12: !h24
    }).format(new Date(unixSeconds * 1000))
}

export function formatRatio(ratio: number): string {
    if (ratio === -2) return '∞'
    if (ratio < 0) return '—'
    return ratio.toFixed(2)
}

export function formatPercent(fraction: number): string {
    if (fraction >= 1) return '100%'
    const s = (fraction * 100).toFixed(1)
    // Rounding must not claim 100% for an unfinished torrent.
    return s === '100.0' ? '99.9%' : `${s}%`
}
