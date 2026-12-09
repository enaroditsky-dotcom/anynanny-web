import type { InquiryStatus } from "@/lib/inquiries/messages";

export type SitterPhoneLockContext = {
  inquiryStatus?: InquiryStatus | null;
  hasPendingBooking?: boolean;
};

const AFTER_APPROVAL =
  "מספר הטלפון נמסר אחרי אישור פניית היכרות או אחרי אישור בקשת משמרת.";

/** Guidance for a still-masked number. Does not promise immediate disclosure. */
export function sitterPhoneLockGuidance(context: SitterPhoneLockContext = {}): string {
  const status = context.inquiryStatus ?? null;
  const pending = context.hasPendingBooking === true;
  if (status === "open" && pending) {
    return "פניית היכרות ובקשת משמרת כבר נשלחו. מספר הטלפון נמסר אחרי אישור הפנייה או אישור הבקשה.";
  }
  if (status === "open") {
    return "פניית היכרות כבר נשלחה וממתינה לתשובה. מספר הטלפון נמסר אחרי אישור הפנייה או אחרי אישור בקשת משמרת.";
  }
  if (status === "acknowledged") {
    return "פניית היכרות מאושרת כבר קיימת. מספר הטלפון אינו מוצג כרגע.";
  }
  if (pending) {
    return "בקשת משמרת כבר נשלחה. מספר הטלפון נמסר אחרי אישור הבקשה.";
  }
  if (status === "declined" || status === "cancelled" || status === "expired") {
    return "הפנייה הקודמת אינה פותחת את מספר הטלפון. המספר נמסר אחרי אישור פניית היכרות חדשה או אחרי אישור בקשת משמרת.";
  }
  return AFTER_APPROVAL;
}
