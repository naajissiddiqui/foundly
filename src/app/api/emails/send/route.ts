import { handleTestEmailSend } from "@/lib/email-send-handler";

export async function POST(request: Request) {
  return handleTestEmailSend(request);
}
