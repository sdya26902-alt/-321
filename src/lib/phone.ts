/** Normalize an Iraqi phone number to plain digits: 07XXXXXXXXX */
export function normalizePhone(input: string): string {
  let digits = input.replace(/[^\d]/g, "");
  if (digits.startsWith("964")) {
    digits = digits.replace(/^964/, "0");
  }
  if (digits.startsWith("00964")) {
    digits = digits.replace(/^00964/, "0");
  }
  return digits;
}

/** Valid Iraqi mobile: 11 digits starting with 07. */
export function isValidIraqiPhone(input: string): boolean {
  return /^07\d{9}$/.test(normalizePhone(input));
}

/** Pretty display: 0770 123 4567 */
export function formatPhone(phone: string): string {
  const d = normalizePhone(phone);
  if (d.length !== 11) return phone;
  return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
}
