export function encodeQuery(values: Readonly<Record<string, string>>): string {
  const encode = (value: string) => encodeURIComponent(value)
    .replace(/%20/g, "+")
    .replace(/[!'()~]/g, (char) => "%" + char.charCodeAt(0).toString(16).toUpperCase());
  return Object.entries(values).map(([key, value]) => `${encode(key)}=${encode(value)}`).join("&");
}
