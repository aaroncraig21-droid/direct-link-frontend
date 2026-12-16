export function districtOnFile(district?: string | null) {
    const value = district?.trim();
    return value && !value.toLowerCase().startsWith("zip:") ? value : null;
}
