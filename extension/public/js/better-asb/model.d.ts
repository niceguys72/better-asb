export const fieldChoices: [string, string][];
export function previewField(template: string): string;
export function reconcileFields<T extends Record<string, { value: string; overwriteMode: string }>>(
    existing: T,
    names: string[]
): { fields: T & Record<string, { value: string; overwriteMode: string }>; missing: string[] };
export function settingsFromExport<T>(data: T): T extends { options: infer O } ? O : T;
