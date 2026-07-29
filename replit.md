# Exercise Tracker

A freeCodeCamp REST API project — an exercise tracking service built with Node.js, Express, and PostgreSQL.

## Stack

- **Runtime**: Node.js
- **Framework**: Express
- **Database**: Replit PostgreSQL (via `pg`)

## Running the app

```
node index.js
```

The app listens on port 5000 (or `$PORT` if set). The workflow "Start application" is configured to run it automatically.

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/users` | Create a new user. Body: `username` |
| `GET` | `/api/users` | List all users |
| `POST` | `/api/users/:_id/exercises` | Add an exercise. Body: `description`, `duration` (mins), `date` (yyyy-mm-dd, optional) |
| `GET` | `/api/users/:_id/logs` | Get a user's exercise log. Query: `from`, `to` (yyyy-mm-dd), `limit` (number) |

## Database Schema

- **users** — `_id` (serial PK), `username` (unique), `created_at`
- **exercises** — `id` (serial PK), `user_id` (FK → users), `description`, `duration`, `date`, `created_at`

## User Preferences

- Keep the project's original structure (single `index.js` entry point)
