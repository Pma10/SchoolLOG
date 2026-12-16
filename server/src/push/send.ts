import webpush from "web-push";

export type PushSub = { endpoint: string; keys: { p256dh: string; auth: string } };
export type Payload = { title: string; body: string; url: string };
export type SendResult = "ok" | "gone";
export type Sender = (sub: PushSub, payload: Payload) => Promise<SendResult>;

export function makeSender(vapid: { subject: string; publicKey: string; privateKey: string }): Sender {
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  return async (sub, payload) => {
    try {
      await webpush.sendNotification(sub, JSON.stringify(payload));
      return "ok";
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) return "gone";
      throw e;
    }
  };
}
