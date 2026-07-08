# Traintrack

A fitness tracking app with a real login system backed by a SQLite database.

## What's included

- **Express server** (`server.js`) serving the app and handling registration/login
- **SQLite database** (`traintrack.db`, created automatically on first run) storing user accounts
- Passwords are hashed with bcrypt before being stored — never saved in plain text
- Live username-availability checking on the registration form
- Password rules enforced both in the browser and on the server:
  - At least 8 characters
  - At least one uppercase letter, one lowercase letter, and one number
  - At least one of these symbols: `@ # % !`
  - No other characters allowed

## How to run it

You'll need [Node.js](https://nodejs.org) version 22.5 or newer installed (this uses Node's built-in SQLite support, so there's nothing extra to compile or install separately).

1. Open a terminal in this folder.
2. Install dependencies:
   ```
   npm install
   ```
3. Start the server:
   ```
   npm start
   ```
4. Open your browser to:
   ```
   http://localhost:3000
   ```

That's it — register an account, then log in with it. Your account is saved in `traintrack.db` in this folder, so it'll still be there next time you start the server.

## Notes

- This is set up for one person running it locally. If you later want other people to use it over the internet, it'll need to be deployed to a proper host and get a few security additions (HTTPS, login sessions/tokens, rate limiting on login attempts, etc.) — happy to help with that when you're ready.
- Workout and nutrition logs still live only in the browser's memory for the session (not in the database yet). Let me know if you'd like those saved permanently too.
