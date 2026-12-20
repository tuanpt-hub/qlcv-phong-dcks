/**
 * Neutralizes spreadsheet formula injection (CSV/XLSX injection) on cell strings
 * starting with '=', '+', '-', '@', tab, or carriage return.
 */
export function sanitizeExcelCell<T>(value: T): T | string {
  if (typeof value !== 'string') return value;
  if (value.length > 0 && /^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

/**
 * Verifies ZIP / OOXML magic bytes (PK\x03\x04) for uploaded .xlsx files.
 */
export function hasXlsxMagicBytes(buffer: Buffer | undefined | null): boolean {
  if (!buffer || buffer.length < 4) return false;
  return (
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  );
}
