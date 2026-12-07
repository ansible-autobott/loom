export type TorrentId = number

export enum TorrentStatus {
    Stopped = 0,
    CheckWait = 1,
    Check = 2,
    DownloadWait = 3,
    Download = 4,
    SeedWait = 5,
    Seed = 6
}

export type Priority = -1 | 0 | 1

export interface TorrentFile {
    bytes_completed: number
    length: number
    name: string
    begin_piece: number
    end_piece: number
}

export interface FileStat {
    bytes_completed: number
    wanted: boolean
    priority: Priority
}

export interface Peer {
    address: string
    bytes_to_client: number
    bytes_to_peer: number
    client_is_choked: boolean
    client_is_interested: boolean
    client_name: string
    flag_str: string
    is_downloading_from: boolean
    is_encrypted: boolean
    is_incoming: boolean
    is_uploading_to: boolean
    is_utp: boolean
    peer_id: string
    peer_is_choked: boolean
    peer_is_interested: boolean
    port: number
    progress: number
    rate_to_client: number
    rate_to_peer: number
    supports_holepunch: boolean
}

export interface PeersFrom {
    from_cache: number
    from_dht: number
    from_holepunch: number
    from_incoming: number
    from_lpd: number
    from_ltep: number
    from_pex: number
    from_tracker: number
}

export interface Tracker {
    announce: string
    id: number
    scrape: string
    sitename: string
    tier: number
}

export interface TrackerStat {
    announce: string
    announce_state: number
    download_count: number
    downloader_count: number
    has_announced: boolean
    has_scraped: boolean
    host: string
    id: number
    is_backup: boolean
    last_announce_peer_count: number
    last_announce_result: string
    last_announce_start_time: number
    last_announce_succeeded: boolean
    last_announce_time: number
    last_announce_timed_out: boolean
    last_scrape_result: string
    last_scrape_start_time: number
    last_scrape_succeeded: boolean
    last_scrape_time: number
    last_scrape_timed_out: boolean
    leecher_count: number
    next_announce_time: number
    next_scrape_time: number
    scrape: string
    scrape_state: number
    seeder_count: number
    sitename: string
    tier: number
}

export interface WebseedEx {
    url: string
    is_downloading: boolean
    download_bytes_per_second: number
}

// List queries request a subset of fields, so everything but `id` is optional.
export interface Torrent {
    id: number
    activity_date?: number
    added_date?: number
    availability?: number[]
    bandwidth_priority?: Priority
    bytes_completed?: number[]
    comment?: string
    corrupt_ever?: number
    creator?: string
    date_created?: number
    desired_available?: number
    done_date?: number
    download_dir?: string
    downloaded_ever?: number
    download_limit?: number
    download_limited?: boolean
    edit_date?: number
    error?: number
    error_string?: string
    eta?: number
    eta_idle?: number
    file_count?: number
    files?: TorrentFile[]
    file_stats?: FileStat[]
    group?: string
    hash_string?: string
    have_unchecked?: number
    have_valid?: number
    honors_session_limits?: boolean
    is_finished?: boolean
    is_private?: boolean
    is_stalled?: boolean
    labels?: string[]
    left_until_done?: number
    magnet_link?: string
    max_connected_peers?: number
    metadata_percent_complete?: number
    name?: string
    peer_limit?: number
    peers?: Peer[]
    peers_connected?: number
    peers_from?: PeersFrom
    peers_getting_from_us?: number
    peers_sending_to_us?: number
    percent_complete?: number
    percent_done?: number
    pieces?: string
    piece_count?: number
    piece_size?: number
    priorities?: Priority[]
    primary_mime_type?: string
    queue_position?: number
    rate_download?: number
    rate_upload?: number
    recheck_progress?: number
    seconds_downloading?: number
    seconds_seeding?: number
    seed_idle_limit?: number
    seed_idle_mode?: number
    seed_ratio_limit?: number
    seed_ratio_mode?: number
    sequential_download?: boolean
    sequential_download_from_piece?: number
    size_when_done?: number
    start_date?: number
    status?: TorrentStatus
    torrent_file?: string
    total_size?: number
    trackers?: Tracker[]
    tracker_list?: string
    tracker_stats?: TrackerStat[]
    uploaded_ever?: number
    upload_limit?: number
    upload_limited?: boolean
    upload_ratio?: number
    wanted?: boolean[]
    webseeds_ex?: WebseedEx[]
    webseeds_sending_to_us?: number
}

export interface SessionUnits {
    speed_units: string[]
    speed_bytes: number
    size_units: string[]
    size_bytes: number
    memory_units: string[]
    memory_bytes: number
}

export interface Session {
    alt_speed_down: number
    alt_speed_enabled: boolean
    alt_speed_time_begin: number
    alt_speed_time_day: number
    alt_speed_time_enabled: boolean
    alt_speed_time_end: number
    alt_speed_up: number
    anti_brute_force_enabled: boolean
    blocklist_enabled: boolean
    blocklist_size: number
    blocklist_url: string
    config_dir: string
    default_trackers: string
    dht_enabled: boolean
    download_dir: string
    download_queue_enabled: boolean
    download_queue_size: number
    encryption: 'required' | 'preferred' | 'allowed'
    idle_seeding_limit: number
    idle_seeding_limit_enabled: boolean
    incomplete_dir: string
    incomplete_dir_enabled: boolean
    lpd_enabled: boolean
    peer_limit_global: number
    peer_limit_per_torrent: number
    peer_port_random_on_start: boolean
    peer_port: number
    pex_enabled: boolean
    port_forwarding_enabled: boolean
    preferred_transports: string[]
    queue_stalled_enabled: boolean
    queue_stalled_minutes: number
    rename_partial_files: boolean
    reqq: number
    rpc_version_semver: string
    script_torrent_added_enabled: boolean
    script_torrent_added_filename: string
    script_torrent_done_enabled: boolean
    script_torrent_done_filename: string
    script_torrent_done_seeding_enabled: boolean
    script_torrent_done_seeding_filename: string
    seed_queue_enabled: boolean
    seed_queue_size: number
    seed_ratio_limit: number
    seed_ratio_limited: boolean
    sequential_download: boolean
    session_id: string
    speed_limit_down: number
    speed_limit_down_enabled: boolean
    speed_limit_up: number
    speed_limit_up_enabled: boolean
    start_added_torrents: boolean
    trash_original_torrent_files: boolean
    units: SessionUnits
    version: string
}

export interface StatsObject {
    uploaded_bytes: number
    downloaded_bytes: number
    files_added: number
    seconds_active: number
    session_count: number
}

export interface SessionStats {
    active_torrent_count: number
    download_speed: number
    paused_torrent_count: number
    torrent_count: number
    upload_speed: number
    cumulative_stats: StatsObject
    current_stats: StatsObject
}

export interface FreeSpace {
    path: string
    size_bytes: number
    total_size: number
}

export interface TorrentRef {
    id: number
    name: string
    hash_string: string
}

// `ids` is a separate argument of setTorrents; deprecated tracker_* keys are left out.
export interface TorrentSetArgs {
    bandwidth_priority?: Priority
    download_limit?: number
    download_limited?: boolean
    files_unwanted?: number[]
    files_wanted?: number[]
    group?: string
    honors_session_limits?: boolean
    labels?: string[]
    location?: string
    peer_limit?: number
    priority_high?: number[]
    priority_low?: number[]
    priority_normal?: number[]
    queue_position?: number
    seed_idle_limit?: number
    seed_idle_mode?: number
    seed_ratio_limit?: number
    seed_ratio_mode?: number
    sequential_download?: boolean
    sequential_download_from_piece?: number
    tracker_list?: string
    upload_limit?: number
    upload_limited?: boolean
}

// Either `filename` or `metainfo` is required by Transmission.
export interface TorrentAddArgs {
    download_dir?: string
    filename?: string
    labels?: string[]
    metainfo?: string
    paused?: boolean
    peer_limit?: number
    bandwidth_priority?: Priority
    files_wanted?: number[]
    files_unwanted?: number[]
    priority_high?: number[]
    priority_low?: number[]
    priority_normal?: number[]
    sequential_download?: boolean
    sequential_download_from_piece?: number
}

export type SessionSetArgs = Partial<
    Omit<
        Session,
        'blocklist_size' | 'config_dir' | 'rpc_version_semver' | 'session_id' | 'units' | 'version'
    >
>
