import { createTransmissionClient } from '@/lib/transmission'

// Relative so the app works under any reverse-proxy prefix (Vite base is './').
export const rpc = createTransmissionClient({ url: '../rpc' })
