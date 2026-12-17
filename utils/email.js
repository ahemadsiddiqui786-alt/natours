/* eslint-disable */
const nodemailer = require('nodemailer');

// new Email(user, url).sendWelcome();

module.exports = class Email {
    constructor(user, url) {
        this.to = user.email;
        this.firstName = user.name.split(' ')[0];
        this.url = url;
        this.form = 'Ahmad Siddiqui <${process.env.EMAIL_FROM}>';
    }

    createTransport() {
        if(process.env.NODE_ENV === 'production') {
            // Sendgrid
            return 1;
        }

        return nodemailer.createTransport({
          host: process.env.EMAIL_HOST,
          port: process.env.EMAIL_PORT,
          auth: {
            user: process.env.EMAIL_USERNAME,
            pass: process.env.EMAIL_PASSWORD
          }
        });        
    }

    send(template, subject) {
      // Send the actual email
    }

    sendWelcome() {
      this.send()
    }
};

const sendEmail = async options => {
    // 2) Define the email options
    const mailOptions = {
        from: 'Ahmad Siddiqui <hello@ahmad.io>',
        to: options.email,
        subject: options.subject,
        text: options.message,
        // html:
    }

    // 3) Actually send the email
    await transporter.sendMail(mailOptions);

};
