# https://footscape-phi.vercel.app/

## Public venue matches

- Public matches are listed in the Venues tab and do not require a community membership.
- Set `VENUE_MATCH_ORGANIZER_EMAIL` in the backend environment to the account allowed to publish public matches. It defaults to `mittal.sawaransh@gmail.com`.
- Paid bookings use Razorpay Checkout. Add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` to the backend environment before accepting paid bookings. Use Razorpay test credentials while integrating; `RAZORPAY_CURRENCY` defaults to `INR`.
- Matches can be published before payment is configured. Free matches can be booked immediately; paid bookings stay disabled until the Razorpay API keys and webhook secret are configured.
- In the Razorpay Dashboard, add the deployed backend webhook URL `/api/venues/razorpay-webhook` and subscribe to `payment.captured`.
- Configure the keys in both local and deployed backend environments. Never put the Razorpay secrets in the frontend environment.
- Set `VITE_API_URL` in the Vercel project to the deployed backend URL ending in `/api`.

### Checkout setup checklist

1. In Razorpay Test Mode, generate a Key ID and Key Secret under **Account & Settings → API Keys**. Keep the secret on the backend only.
2. Add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and a separate `RAZORPAY_WEBHOOK_SECRET` to `backend/.env` locally and to the deployed backend's environment variables.
3. Make sure the backend is reachable over HTTPS. In **Account & Settings → Webhooks**, add `https://<your-backend-host>/api/venues/razorpay-webhook`, use the same webhook secret, and select `payment.captured`.
4. Deploy the backend web service and copy its assigned public `onrender.com` URL. In Vercel, set `VITE_API_URL` to `<backend-url>/api`. On the backend, set `CLIENT_URL` to the Footscape site origin so browser requests are allowed. The root `render.yaml` blueprint prompts for required secrets without committing them.
5. Enable automatic payment capture in Razorpay. Footscape only confirms a paid place after Razorpay reports the payment as captured.
6. Create a paid test match, complete one test checkout, then confirm the booking appears under the selected side. Test mode simulates payment and does not collect real money.

Razorpay references: [generate API keys](https://razorpay.com/docs/api/authentication/), [Standard Checkout integration and signature verification](https://razorpay.com/docs/server-integration/python/test-app/), [webhooks](https://razorpay.com/docs/webhooks/).

## Signup and password recovery

Signup requires a one-time email code before the account is created. Sign-in also offers **Forgot password?**. Both codes expire after 10 minutes. Changing a password ends the account's existing sessions.

For free Render hosting, connect [Brevo transactional email](https://developers.brevo.com/docs/send-a-transactional-email). Verify a sender in Brevo, enable transactional sending, and generate an API key. Set `BREVO_API_KEY` and `BREVO_SENDER_EMAIL` in the Render backend's environment and redeploy. Keep the API key in the backend environment. Brevo's [free plan](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan) includes up to 300 emails a day. For local development, the existing Gmail SMTP configuration works with `EMAIL_USER` and `EMAIL_APP_PASSWORD` when SMTP is reachable. [Render's free tier blocks common SMTP ports](https://render.com/docs/free#other-limitations).

After setting the sender, smoke-test a new signup and a password reset with an inbox you control.

To enable **Continue with Google**, create a Google OAuth web client with
`https://footscape-phi.vercel.app` as an authorized JavaScript origin. Use an
external audience that allows the intended school accounts. Set the client ID
as `GOOGLE_CLIENT_ID` on Render. The browser loads the public ID from the backend.
Google signup accepts Gmail and verified Google Workspace addresses. Existing
password accounts continue to use their password or email recovery.
