export const WHATSAPP_CONFIG = Symbol('WHATSAPP_CONFIG');

export interface WhatsAppConfig {
  /** Token you choose in the Meta app dashboard; Meta sends it back when verifying the webhook. */
  verifyToken?: string;
  /** Meta app secret, used to check the X-Hub-Signature-256 header of webhook deliveries. */
  appSecret?: string;
  accessToken?: string;
  phoneNumberId?: string;
  graphVersion: string;
}

export function loadWhatsAppConfig(env: Record<string, string | undefined>): WhatsAppConfig {
  return {
    verifyToken: env.WHATSAPP_VERIFY_TOKEN || undefined,
    appSecret: env.WHATSAPP_APP_SECRET || undefined,
    accessToken: env.WHATSAPP_ACCESS_TOKEN || undefined,
    phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID || undefined,
    graphVersion: env.WHATSAPP_GRAPH_VERSION || 'v27.0',
  };
}
