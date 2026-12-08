"use client";

import { InquiryMessagesList } from "@/components/inquiries/inquiry-messages-list";

/** Kept so older imports still open the Messages inquiry list. The route redirects. */
export function SitterInquiryInbox() {
  return <InquiryMessagesList role="sitter" />;
}
