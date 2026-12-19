/* eslint-disable */
const nodemailer = require('nodemailer');
const sgMail = require('@sendgrid/mail');
const pug = require('pug');
const { convert } = require('html-to-text');

const isProduction = () => process.env.NODE_ENV === 'production';
const isSandbox = () => process.env.SENDGRID_SANDBOX_MODE === 'true';

module.exports = class Email {
  constructor(user, url) {
    this.to = user.email;
    this.firstName = user.name.split(' ')[0];
    this.url = url;
    this.fromName = process.env.SENDGRID_FROM_NAME || 'Natours';
    this.fromEmail = process.env.SENDGRID_FROM_EMAIL || process.env.EMAIL_FROM;
    this.from = `${this.fromName} <${this.fromEmail}>`;
  }

  // Development transport (Mailtrap / any SMTP)
  newTransport() {
    return nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port: process.env.EMAIL_PORT,
      auth: {
        user: process.env.EMAIL_USERNAME,
        pass: process.env.EMAIL_PASSWORD
      }
    });
  }

  // Send the actual email
  async send(template, subject) {
    // 1) Render HTML based on a pug template
    const html = pug.renderFile(`${__dirname}/../views/email/${template}.pug`, {
      firstName: this.firstName,
      url: this.url,
      subject,
      unsubscribeUrl: this.unsubscribeUrl || null
    });

    // 2) Define the email options
    const mailOptions = {
      from: this.from,
      to: this.to,
      subject,
      html,
      text: convert(html)
    };

    // 3) Send with the right provider
    if (isProduction()) {
      const apiKey = process.env.SENDGRID_API_KEY;
      if (!apiKey || apiKey.includes('REPLACE')) {
        throw new Error(
          'SENDGRID_API_KEY is not configured - refusing to send in production.'
        );
      }
      sgMail.setApiKey(apiKey);
      await sgMail.send({
        ...mailOptions,
        // Sandbox mode validates and accepts the request without delivering it
        mailSettings: { sandboxMode: { enable: isSandbox() } }
      });
      return;
    }

    await this.newTransport().sendMail(mailOptions);
  }

  async sendWelcome() {
    await this.send('welcome', 'Welcome to the Natours Family!');
  }

  async sendPasswordReset() {
    await this.send(
      'passwordReset',
      'Your password reset token (valid for only 10 minutes)'
    );
  }
};
