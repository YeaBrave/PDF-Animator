export type LiteratureFrameAspectRatio = '16:9' | '9:16' | '4:3' | '3:4';
export function resolveLiteratureFrame(input?: {frameAspectRatio?: unknown}): {aspectRatio: LiteratureFrameAspectRatio; width: number; height: number};
export type LiteratureOutputQuality = '1080' | '4k';
export function resolveLiteratureOutput(input?: {frameAspectRatio?: unknown; outputQuality?: unknown}): {aspectRatio: LiteratureFrameAspectRatio; width: number; height: number; quality: LiteratureOutputQuality};
