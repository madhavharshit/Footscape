[![Footscape — Your football, organised. Find a game. Plan a match. Track your season.](public/brand/preview.jpg)](https://footscape-phi.vercel.app/)

<p align="center">
  <a href="https://footscape-phi.vercel.app/"><strong>Open Footscape</strong></a> &nbsp; · &nbsp;
  <a href="https://footscape-phi.vercel.app/about#platform">Try the interactive tour</a> &nbsp; · &nbsp;
  <a href="https://footscape-phi.vercel.app/leaderboards">Leaderboards</a> &nbsp; · &nbsp;
  <a href="https://footscape-phi.vercel.app/install">Get the app</a>
</p>

# Footscape

Footscape brings local football games, team organisation and season stats together. Run your weekly five-a-side with a private group or find an open spot at a nearby pitch.

## A match from start to finish

| Stage | What you can do |
| --- | --- |
| **Bring the squad together** | Create a community and share an invite link or code. Keep your fixture list and standings inside the group. |
| **Set the fixture** | Choose a pitch, kick-off time and player limit. Tap an open position to join a side. Use **Edit lineup** to drag shirts or tap a player and a destination. Hosts can swap across sides, change formations, name captains and lock the lineup. The bench shows the waitlist in order. Use **Share → Latest lineup** to share both teams in feed or story format. |
| **Run the game** | Matches open on **Lineup**. Tap a shirt to see match stats, career totals and recent form. Hosts can change captains and record goals, assists and cards directly from the player sheet. Use **Edit lineup** to move players. **Stats** puts all the scoring controls in one list. Spectators see the player stats and can switch to the match timeline. Each goal, assist or card saves immediately. Hosts can switch players in **Manage Teams** during play. Goals stay with the team that scored them. Select **End Match** to finalize the result. |
| **Look back** | Revisit the timeline and vote for Player of the Match. Choose **Share** below the pitch for the recap link or a downloadable poster. Both poster layouts show the final Player of the Match, with a gold star on the lineup. Community admins can use **Edit match** to correct teams, scores, cards and fixture details while preserving the original full-time and voting deadline. Each correction saves automatically. |

**Follow a match** · Share a fixture once. Anyone with the link can see kickoff details, follow the score and open the final recap without an account. The public view includes short lineup names, stats and match events. Signed-in spectators can vote for Player of the Match from the shared recap without joining the community.

**Playing solo?** Search public matches by venue or city and reserve a place on either side. You can join without a community. Free games confirm immediately, while paid bookings confirm after payment capture.

## Community roles

Open **Community → Members** and select the pencil beside a name. Choose a role and select **Save role**. Select **Member** to revoke management access. A role applies only to the selected community. Guest profiles cannot receive roles.

| Role | Permissions |
| --- | --- |
| Host | All Admin permissions. Only the host can appoint, demote or remove Admins. The host cannot be reassigned or removed from the member list. |
| Admin | All Moderator permissions. Can appoint, demote and remove Moderators, rename the community, call off or delete fixtures, correct past results and confirm awards. |
| Moderator | Can edit regular members’ nicknames, remove regular members, schedule fixtures, manage lineups and run live matches. |
| Member | Can join matches, view standings and vote. |

Removing a member clears their attendance for upcoming community fixtures and keeps past results. A demoted organizer loses management access even for fixtures they created. Community roles never grant platform administration privileges.

## Keep a player’s history together

- Community admins can add a guest under **Community → Invite teammates**. Hosts can use **Manage Teams → Add a guest** to create a player and assign a side in one step. Both options save a reusable community member.
- **Community → Link guest history** lets the guest’s creator or a community admin transfer the record once the player joins with their own account.
- **Profile** lets players edit their display name. To combine two accounts, sign in to the account to keep, select **Merge Accounts**, verify both inboxes, then confirm deletion of the old account. Shared appearances count once. Conflicting teams or duplicate active bookings stop the transfer.

## Two ways to follow a season

**Community standings** show how players in your group compare on goals, assists and appearances. Only completed **season matches** count, grouped by the calendar year of kickoff in India. Existing fixtures count by default. Admins can mark a fixture as a **friendly** when scheduling it or change the category from the recap. Friendlies keep their votes, recap and career stats.

**Season awards** recognise goals (Golden Boot), assists (Playmaker), appearances (Ever-present) and Player of the Match wins (Players’ choice). Each signed-in account can vote once per match and change its pick for 24 hours after the result is recorded. Only players on the teams can be nominated. Players cannot vote for themselves. The host or community admin can confirm any player on either side as the final winner, including after the deadline. Confirmation closes voting and takes priority over ballots. Otherwise, tied leaders share the award and each earns a win when voting closes. Select a season award to open the winner’s profile or choose a player from a tie.

**[Public leaderboards](https://footscape-phi.vercel.app/leaderboards)** use completed public venue matches. Filter by city or open a player’s public profile. Private fixtures stay out of public rankings.

## Explore without an account

[Try the demo](https://footscape-phi.vercel.app/about#platform) with Sunday Kickers. Open the next fixture, choose a team, score a goal for Kabir and check the standings. The tour uses sample data and never creates a real booking.

On mobile, [add Footscape to your home screen](https://footscape-phi.vercel.app/install) for quick access on matchday.

---

## Inside the platform

| Layer | Technology |
| --- | --- |
| Web | React 19, Vite, React Router, Lucide |
| Match updates | Socket.IO for live fixtures and notifications |
| API and storage | Node.js, Express, MongoDB and Mongoose |
| Accounts | Email verification, Google sign-in and JWT sessions |
| Paid matches | Razorpay Checkout with payment capture verification |

### Local development

Use Node.js 22.12+ or a newer supported release, npm and MongoDB. To explore the landing page and demo, only the web client is needed.

```sh
git clone https://github.com/sawaransh/Footscape.git
cd Footscape
npm ci
npm run dev
```

Open the URL printed by Vite. The public showcase is available at `/about`. At `/`, signed-in players go straight to Home.

<details>
<summary><strong>Run the API and configure accounts</strong></summary>

From the repository root, run `npm ci --prefix backend`. Create `backend/.env` with values for your local environment.

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/footscape
JWT_SECRET=replace-with-a-random-secret
CLIENT_URL=http://localhost:5173
PORT=8000
```

Generate a secret with `openssl rand -hex 32`. Start the API in a second terminal with `npm start --prefix backend`. Check [API health](http://localhost:8000/api/health) once MongoDB connects.

- **Email signup and recovery** require a sender. Set `BREVO_API_KEY` and `BREVO_SENDER_EMAIL` for a [verified Brevo sender](https://developers.brevo.com/docs/send-a-transactional-email). For local Gmail SMTP, use `EMAIL_USER` and `EMAIL_APP_PASSWORD` instead. Verification and reset codes expire after ten minutes.
- **Google sign-in** uses `GOOGLE_CLIENT_ID` on the API. Register the frontend origins on the OAuth web client. Google signup accepts Gmail and verified Workspace addresses.
- **Custom API host** requires `VITE_API_URL` ending in `/api` and `VITE_SOCKET_URL` set to the server origin in the root `.env`. The defaults are `http://localhost:8000/api` and `http://localhost:8000`.

</details>

<details>
<summary><strong>Configure venue matches and payments</strong></summary>

Partners, admins and designated organisers can schedule public matches. Set `VENUE_MATCH_ORGANIZER_EMAIL` or a comma-separated `VENUE_MATCH_ORGANIZER_EMAILS` list on the backend. Review the built-in organiser in [venue routes](backend/routes/venueRoutes.js) before deploying a separate instance.

Free matches work without payment credentials. For paid bookings, start in Razorpay test mode.

1. Generate [API keys](https://razorpay.com/docs/api/authentication/) and set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and a separate `RAZORPAY_WEBHOOK_SECRET` on the backend. Currency defaults to INR.
2. Configure a [webhook](https://razorpay.com/docs/webhooks/) at `https://<api-host>/api/venues/razorpay-webhook` with the same webhook secret. Subscribe to `payment.captured` and enable automatic capture.
3. Complete a test checkout and verify that the confirmed player appears on the chosen side. Use live credentials only after verifying the full workflow.

</details>

<details>
<summary><strong>Test and deploy</strong></summary>

Run from the repository root with both sets of dependencies installed.

```sh
npm run lint
node --test test/*.test.js backend/test/*.test.js
npm run build
npm run preview
```

- **API** — [render.yaml](render.yaml) defines the Render web service and health check. Set `CLIENT_URL` to the deployed frontend origin. Keep database, signing, email and payment secrets on the server.
- **Web** — Deploy the Vite build from `dist/` on Vercel. Set both `VITE_API_URL` and `VITE_SOCKET_URL` before building. [vercel.json](vercel.json) handles client-side routes.
- **Link previews** — The Vercel `/share/` rewrite points to the Render API. When self-hosting, update its destination and set `SHARE_SITE_URL` to the public web origin if it differs from the first entry in `CLIENT_URL`. Match links are signed using `SHARE_SECRET` or the existing `JWT_SECRET`. Rotating the signing key invalidates existing match links and previews. Share only with intended recipients. Anyone with the link can fetch the preview and messaging services may cache it.
- **Before launch** — Check signup and recovery, open an invite on another device, confirm live score updates across both screens, and verify that community results stay out of public rankings.

</details>

## Copyright

All rights reserved. You can view and fork the public repository on GitHub under
GitHub's Terms of Service. See the [copyright notice](LICENSE) for permissions
and exceptions that apply to reuse.
