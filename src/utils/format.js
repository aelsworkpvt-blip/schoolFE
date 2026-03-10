import dayjs from "dayjs";

export function formatCurrency(value) {
  const amount = Number(value || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDate(value, output = "DD MMM YYYY") {
  if (!value) {
    return "-";
  }
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(output) : "-";
}

export function toWhatsAppLink(number, text) {
  const normalized = String(number || "").replace(/\D/g, "");
  const message = encodeURIComponent(text || "");
  return `https://wa.me/${normalized}?text=${message}`;
}

