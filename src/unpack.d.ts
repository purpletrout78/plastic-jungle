export interface Piece { /** Size that 32767 stands for. */ s: number; p: Int16Array; q: Int8Array; c: Uint8Array; ix: Uint16Array }
export function unpack(bytes: Uint8Array): { toc: Record<string, { n: number; t: number; s: number; at: number }>; read(name: string): Piece };
