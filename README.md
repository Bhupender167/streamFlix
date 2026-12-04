<<<<<<< HEAD
# StreamFlix — Netflix-Style Streaming Platform

Full-stack Netflix-style streaming web application built with **React**, **Node.js (Express)**, **MongoDB (Mongoose)**, and **TMDB API**.

## Features
- **Authentication & Multi-Profile Support**: Register, Sign In, JWT + HTTP-only cookies, Netflix-style profile switcher (`Who's watching?`), Kids profiles, and immediate session revocation if blocked by an Admin.
- **TMDB Catalog & Modern Netflix UI**: Hero billboard with YouTube trailer preview, Top 10 Today with rank numbers, Continue Watching row, My List, genre rows, Movies / TV Series / New & Popular browse pages with genre & sort filters, and live multi-search.
- **Comprehensive Info Panel**: Click any movie or series to open its full Info Panel with backdrop hero, match score, maturity rating, runtime/seasons, cast & crew, trailers, season/episode picker for TV series, and "More Like This" recommendations.
- **Video Player**: Dedicated cinema player supporting movies, TV series episodes, custom subtitle JSON injection (`?sub.info=...`), Next/Previous episode controls, in-player season/episode drawer, and automatic MongoDB Watch History tracking.
- **Watch History & My List**: Dedicated Watch History page with resume progress bars, per-item removal, and Clear History.
- **Admin Dashboard**: Role-protected admin panel with 14-day streaming analytics chart, genre breakdown, top watched titles, live watch log, user search/filtering, user watch history inspection, and instant **Block / Unblock** user enforcement.

## First-Run Admin Setup
- On a fresh database with no admin account, the first user to sign up via `/login` (**Sign up now**) is automatically assigned the `admin` role. Subsequent signups are standard `user` accounts.

## Running Locally
1. Ensure MongoDB is running on `mongodb://127.0.0.1:27017/streamflix` (or set `MONGODB_URI` in `server/.env`).
2. Start backend:
   ```bash
   cd server && npm run dev
   ```
3. Start frontend:
   ```bash
   cd client && npm run dev
   ```
4. Open `http://localhost:5173`
=======

>>>>>>> c27e97313ebac7ad99d5ffca122f62a457bb6b3a
