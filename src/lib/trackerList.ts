// Transmission's tracker_list: one announce URL per line, a blank line between tiers.
export function parseTrackerList(text: string): string[][] {
    const tiers: string[][] = []
    let current: string[] = []
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim()
        if (line) current.push(line)
        else if (current.length) {
            tiers.push(current)
            current = []
        }
    }
    if (current.length) tiers.push(current)
    return tiers
}

export function formatTrackerList(tiers: string[][]): string {
    return tiers.map((t) => t.join('\n')).join('\n\n')
}
