// Sends booking letters with Cloudflare Email Service. Off until a binding named EMAIL and a sender address are configured:
//   "send_email":[{"name":"EMAIL"}], "vars":{"ROTA_MAIL_FROM":"rezervasyon@acente.com"}
export const mailer=env=>env.EMAIL&&env.ROTA_MAIL_FROM?({to,subject,text,name,replyTo})=>env.EMAIL.send({to,from:{email:env.ROTA_MAIL_FROM,name},subject,text,...(replyTo?{replyTo}:{})}):null;
