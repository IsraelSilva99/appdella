import { Resend } from 'resend';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' }); // Force reload env

const resend = new Resend(process.env.RESEND_API_KEY);
const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev';

export const sendWelcomeEmail = async (email: string, name: string) => {
  try {
    console.log(`📤 Enviando email de boas-vindas para: ${email} (De: ${FROM_EMAIL})`);
    await resend.emails.send({
      from: FROM_EMAIL,
      to: email,
      subject: `Bem-vindo à AppDella! 🍰`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 12px;">
          <h2 style="color: #f472b6;">Olá, ${name}!</h2>
          <p>Estamos muito felizes em ter você na <strong>AppDella</strong>. Sua confeitaria agora tem uma casa digital premium.</p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
          <p style="font-size: 14px; color: #666;">Equipe AppDella</p>
        </div>
      `,
    });
    console.log(`✅ Email de boas-vindas enviado para ${email}`);
  } catch (error) {
    console.error('❌ Erro ao enviar email de boas-vindas:', error);
  }
};

export const sendPasswordResetEmail = async (email: string, token: string, appUrl?: string) => {
  const baseUrl = appUrl || process.env.APP_URL || 'http://localhost:3000';
  const resetLink = `${baseUrl}/reset-password?token=${token}`;

  try {
    console.log(`📤 Enviando email de recuperação para: ${email} (URL: ${baseUrl})`);
    await resend.emails.send({
      from: FROM_EMAIL,
      to: email,
      subject: 'Recuperação de Senha - AppDella',
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 12px;">
          <h2 style="color: #f472b6;">Recuperação de Senha</h2>
          <p>Você solicitou a redefinição de sua senha na AppDella.</p>
          <p>Clique no botão abaixo para criar uma nova senha. Este link expira em 10 minutos.</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${resetLink}" style="background-color: #f472b6; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold;">Redefinir Senha</a>
          </div>
          <p style="font-size: 14px; color: #666;">Se você não solicitou isso, pode ignorar este email.</p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
          <p style="font-size: 14px; color: #666;">Equipe AppDella</p>
        </div>
      `,
    });
    console.log(`✅ Email de recuperação enviado para ${email}`);
  } catch (error) {
    console.error('❌ Erro ao enviar email de recuperação:', error);
  }
};

export const sendVerificationCodeEmail = async (email: string, name: string, code: string) => {
  try {
    console.log(`📤 Enviando código de verificação para: ${email}`);
    await resend.emails.send({
      from: FROM_EMAIL,
      to: email,
      subject: `Seu código de verificação: ${code} - AppDella`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 12px;">
          <h2 style="color: #f472b6;">Confirme seu Email</h2>
          <p>Olá, ${name}! Use o código abaixo para ativar sua conta na AppDella:</p>
          <div style="text-align: center; margin: 30px 0; padding: 20px; background-color: #f8fafc; border-radius: 12px;">
            <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #1e293b;">${code}</span>
          </div>
          <p style="font-size: 14px; color: #666;">Este código expira em 10 minutos.</p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
          <p style="font-size: 14px; color: #666;">Equipe AppDella</p>
        </div>
      `,
    });
    console.log(`✅ Código de verificação enviado para ${email}`);
  } catch (error) {
    console.error('❌ Erro ao enviar código de verificação:', error);
  }
};
